"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  FolderPlus,
  Layers,
  Send,
  Shuffle,
  Sparkles,
  XCircle,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  sortHandBySuit,
  evaluateRummyGroups,
  RUMMY_POINTS,
  SUIT_SYMBOLS,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const FORMATS = [
  { id: "points", label: "Points" },
  { id: "pool", label: "101 Pool" },
  { id: "deals", label: "2 Deals" },
];

const TURN_SECONDS = 30;

function smartAutoGroup(cards, wildRank) {
  const sorted = sortHandBySuit(cards);
  const bySuit = { spades: [], hearts: [], clubs: [], diamonds: [] };
  const jokers = [];

  sorted.forEach((c) => {
    if (wildRank && c.rank === wildRank) jokers.push(c);
    else bySuit[c.suit].push(c);
  });

  const groups = Object.values(bySuit).filter((g) => g.length > 0);
  if (jokers.length > 0) groups.push(jokers);
  return groups.length > 0 ? groups : [sorted];
}

export default function RummyGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [format, setFormat] = useState("points");
  const [matching, setMatching] = useState(true);
  const [opponents, setOpponents] = useState([]);

  const [stock, setStock] = useState([]);
  const [discardPile, setDiscardPile] = useState([]);
  const [wildCard, setWildCard] = useState(null);
  const [finishCard, setFinishCard] = useState(null);

  const [userGroups, setUserGroups] = useState([]);
  const [oppHands, setOppHands] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);

  // turnIndex: 0 = user, 1..3 = opponents
  const [turnIndex, setTurnIndex] = useState(0);
  // phase: DRAW | DISCARD | USER_FINISH_REVIEW | OPP_DECLARED_REVIEW
  const [phase, setPhase] = useState("DRAW");
  const [declaringOpp, setDeclaringOpp] = useState(null);
  const [turnCount, setTurnCount] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [statusText, setStatusText] = useState("Matching Rummy table...");
  const [result, setResult] = useState(null);

  const startDeal = useCallback(
    (matchedOpps) => {
      deductCoins(game.entryCoins);
      const doubleDeck = shuffleDeck([...createDeck(0), ...createDeck(1)]);

      const uHand = doubleDeck.splice(0, 13);
      const oHands = matchedOpps.map(() => doubleDeck.splice(0, 13));
      const wild = doubleDeck.pop();
      const firstOpen = doubleDeck.pop();

      setStock(doubleDeck);
      setDiscardPile([firstOpen]);
      setWildCard(wild);
      setFinishCard(null);
      setUserGroups(smartAutoGroup(uHand, wild.rank));
      setOppHands(oHands);
      setSelectedIds([]);
      setTurnIndex(0);
      setPhase("DRAW");
      setDeclaringOpp(null);
      setTurnCount(0);
      setTurnTimer(TURN_SECONDS);
      setResult(null);
      setStatusText("Your Turn: Draw a card from Closed Deck or Open Pile");
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins]
  );

  const handleMatched = useCallback(
    (matchedOpps) => {
      setOpponents(matchedOpps);
      setMatching(false);
      startDeal(matchedOpps);
    },
    [startDeal]
  );

  const flatUserCards = useMemo(() => userGroups.flat(), [userGroups]);

  const evalResult = useMemo(() => {
    if (!wildCard || userGroups.length === 0) {
      return {
        analyzed: [],
        pureSeqCount: 0,
        seqCount: 0,
        deadwood: 0,
        canDeclare: false,
      };
    }
    return evaluateRummyGroups(userGroups, wildCard.rank);
  }, [userGroups, wildCard]);

  const getSafeStock = (currStock, currDiscard) => {
    if (currStock.length > 0) return { nextStock: currStock, nextDiscard: currDiscard };
    if (currDiscard.length <= 1) return { nextStock: [], nextDiscard: currDiscard };
    const top = currDiscard[currDiscard.length - 1];
    const recycled = shuffleDeck(currDiscard.slice(0, -1));
    return { nextStock: recycled, nextDiscard: [top] };
  };

  // ==========================================
  // CARD ARRANGE & GROUPING CONTROLS
  // ==========================================
  const toggleSelect = (cardId) => {
    soundFX.cardSnap();
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  // Move single selected card Left (-1) or Right (+1) inside or across groups
  const handleMoveCard = (dir) => {
    if (selectedIds.length !== 1) return;
    const targetId = selectedIds[0];
    let gIdx = -1;
    let cIdx = -1;

    userGroups.forEach((grp, gi) => {
      const ci = grp.findIndex((c) => c.id === targetId);
      if (ci !== -1) {
        gIdx = gi;
        cIdx = ci;
      }
    });
    if (gIdx === -1) return;

    const nextGroups = userGroups.map((g) => [...g]);
    const grp = nextGroups[gIdx];
    const newCIdx = cIdx + dir;

    if (newCIdx >= 0 && newCIdx < grp.length) {
      [grp[cIdx], grp[newCIdx]] = [grp[newCIdx], grp[cIdx]];
    } else if (dir === -1 && gIdx > 0) {
      const [card] = grp.splice(cIdx, 1);
      nextGroups[gIdx - 1].push(card);
    } else if (dir === 1 && gIdx < nextGroups.length - 1) {
      const [card] = grp.splice(cIdx, 1);
      nextGroups[gIdx + 1].unshift(card);
    } else {
      return;
    }

    soundFX.cardSnap();
    setUserGroups(nextGroups.filter((g) => g.length > 0));
  };

  // Create a new group from selected cards
  const handleCreateGroup = () => {
    if (selectedIds.length < 1) return;
    soundFX.cardDeal();
    const picked = [];
    const remaining = userGroups
      .map((grp) => {
        const stay = [];
        grp.forEach((c) => {
          if (selectedIds.includes(c.id)) picked.push(c);
          else stay.push(c);
        });
        return stay;
      })
      .filter((g) => g.length > 0);

    picked.sort((a, b) => a.value - b.value);
    setUserGroups([...remaining, picked]);
    setSelectedIds([]);
  };

  // Add selected card(s) directly into an existing group
  const handleAddToGroup = (targetGroupIdx) => {
    if (selectedIds.length === 0) return;
    soundFX.cardSnap();
    const picked = [];
    const stripped = userGroups.map((grp) => {
      const stay = [];
      grp.forEach((c) => {
        if (selectedIds.includes(c.id)) picked.push(c);
        else stay.push(c);
      });
      return stay;
    });

    stripped[targetGroupIdx] = [...stripped[targetGroupIdx], ...picked].sort(
      (a, b) => a.value - b.value
    );
    setUserGroups(stripped.filter((g) => g.length > 0));
    setSelectedIds([]);
  };

  const handleAutoSort = () => {
    soundFX.cardDeal();
    setUserGroups(smartAutoGroup(flatUserCards, wildCard?.rank));
    setSelectedIds([]);
  };

  // ==========================================
  // DRAW / DISCARD / FINISH / SUBMIT FLOW
  // ==========================================
  const handleUserDraw = (source) => {
    if (turnIndex !== 0 || phase !== "DRAW" || result) return;
    const { nextStock, nextDiscard } = getSafeStock(stock, discardPile);
    let drawn = null;

    if (source === "stock" && nextStock.length > 0) {
      const sCopy = [...nextStock];
      drawn = sCopy.pop();
      setStock(sCopy);
      setDiscardPile(nextDiscard);
    } else if (source === "discard" && nextDiscard.length > 0) {
      const dCopy = [...nextDiscard];
      drawn = dCopy.pop();
      setDiscardPile(dCopy);
      setStock(nextStock);
    }

    if (!drawn) return;
    soundFX.cardSnap();
    setUserGroups((prev) => {
      const copy = prev.map((g) => [...g]);
      if (copy.length === 0) return [[drawn]];
      copy[copy.length - 1].push(drawn);
      return copy;
    });
    setPhase("DISCARD");
    setTurnTimer(TURN_SECONDS);
    setStatusText("Arrange your cards, select 1 card and tap Discard or Finish & Declare");
  };

  const handleUserDiscard = useCallback(
    (explicitId = null) => {
      if (turnIndex !== 0 || phase !== "DISCARD" || result) return;
      const targetId = explicitId || (selectedIds.length === 1 ? selectedIds[0] : null);
      if (!targetId) return;

      let discarded = null;
      const updated = userGroups
        .map((grp) =>
          grp.filter((c) => {
            if (c.id === targetId) {
              discarded = c;
              return false;
            }
            return true;
          })
        )
        .filter((g) => g.length > 0);

      if (!discarded) return;
      soundFX.cardSnap();
      setUserGroups(updated);
      setDiscardPile((prev) => [...prev, discarded]);
      setSelectedIds([]);
      setTurnCount((c) => c + 1);
      setTurnIndex(1);
      setPhase("DRAW");
      setTurnTimer(TURN_SECONDS);
    },
    [turnIndex, phase, result, selectedIds, userGroups]
  );

  // Move selected 14th card to Finish Slot -> Enter Arrange & Submit Review
  const handleStartFinish = () => {
    if (turnIndex !== 0 || phase !== "DISCARD" || selectedIds.length !== 1 || result) return;
    const targetId = selectedIds[0];
    let picked = null;
    const updated = userGroups
      .map((grp) =>
        grp.filter((c) => {
          if (c.id === targetId) {
            picked = c;
            return false;
          }
          return true;
        })
      )
      .filter((g) => g.length > 0);

    if (!picked) return;
    soundFX.chipClick();
    setFinishCard(picked);
    setUserGroups(updated);
    setSelectedIds([]);
    setPhase("USER_FINISH_REVIEW");
    setTurnTimer(TURN_SECONDS);
    setStatusText("Verify your 13 arranged cards & tap SUBMIT DECLARATION!");
  };

  // Cancel Finish -> Return card from Finish Slot back into hand
  const handleCancelFinish = () => {
    if (phase !== "USER_FINISH_REVIEW" || !finishCard) return;
    soundFX.cardSnap();
    setUserGroups((prev) => {
      const copy = prev.map((g) => [...g]);
      if (copy.length === 0) return [[finishCard]];
      copy[copy.length - 1].push(finishCard);
      return copy;
    });
    setFinishCard(null);
    setPhase("DISCARD");
    setStatusText("Finish cancelled. Select 1 card to Discard or Finish.");
  };

  // Final Submit Declaration (for both User Finish & Opponent Declared Review)
  const handleSubmitDeclaration = useCallback(() => {
    if (result) return;

    if (phase === "USER_FINISH_REVIEW") {
      if (evalResult.canDeclare) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: game.prizeCoins });
        setResult({
          won: true,
          title: "Valid Rummy Declaration!",
          subtitle: `Perfect 0 deadwood in ${FORMATS.find((f) => f.id === format)?.label} Rummy!`,
          coinDelta: game.prizeCoins,
          scoreboard: [
            { name: `${playerName} (Declared)`, score: "0 pts (Winner)", isUser: true },
            ...opponents.map((o, i) => ({
              name: o.name,
              score: `${22 + (i + 1) * 15} pts`,
            })),
          ],
        });
      } else {
        // Invalid declaration penalty (80 pts in Indian Rummy)
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
        setResult({
          won: false,
          title: "Invalid Declaration (80 pts Penalty)",
          subtitle: `Your melds had ${evalResult.deadwood} unmatched points (Need 1 Pure Seq + 2nd Seq & 0 Deadwood).`,
          coinDelta: -game.entryCoins,
          scoreboard: [
            { name: opponents[0]?.name || "Table Winner", score: "0 pts (Winner)" },
            { name: playerName, score: "80 pts (Invalid)", isUser: true },
          ],
        });
      }
      return;
    }

    if (phase === "OPP_DECLARED_REVIEW") {
      soundFX.loseTone();
      recordMatch({ won: false, coinDelta: 0 });
      setResult({
        won: false,
        title: `${declaringOpp?.name || "Opponent"} Declared Rummy!`,
        subtitle: `You arranged & submitted your hand for ${evalResult.deadwood} points.`,
        coinDelta: -game.entryCoins,
        scoreboard: [
          { name: `${declaringOpp?.name} (Declared)`, score: "0 pts (Winner)" },
          { name: playerName, score: `${evalResult.deadwood} pts`, isUser: true },
          ...opponents
            .filter((o) => o.id !== declaringOpp?.id)
            .map((o, i) => ({
              name: o.name,
              score: `${34 + i * 18} pts`,
            })),
        ].sort((a, b) => parseInt(a.score, 10) - parseInt(b.score, 10)),
      });
    }
  }, [
    result,
    phase,
    evalResult,
    format,
    game.entryCoins,
    game.prizeCoins,
    opponents,
    declaringOpp,
    playerName,
    recordMatch,
  ]);

  const handleDrop = () => {
    if (result) return;
    soundFX.loseTone();
    const dropPts = turnCount === 0 ? 20 : 40;
    recordMatch({ won: false, coinDelta: 0 });
    setResult({
      won: false,
      title: turnCount === 0 ? "First Drop (20 pts)" : "Middle Drop (40 pts)",
      subtitle: "You safely dropped the hand before showdown.",
      coinDelta: -game.entryCoins,
      scoreboard: [
        { name: opponents[0]?.name || "Table Winner", score: "0 pts" },
        { name: playerName, score: `${dropPts} pts (Dropped)`, isUser: true },
      ],
    });
  };

  // Turn Countdown Timer (Prevents hanging; auto-submits during review)
  useEffect(() => {
    if (matching || result) return;
    const isUserClock =
      turnIndex === 0 || phase === "USER_FINISH_REVIEW" || phase === "OPP_DECLARED_REVIEW";
    if (!isUserClock) return;

    const interval = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) {
          if (phase === "OPP_DECLARED_REVIEW" || phase === "USER_FINISH_REVIEW") {
            handleSubmitDeclaration();
          } else if (phase === "DISCARD" && flatUserCards.length > 13) {
            handleUserDiscard(flatUserCards[flatUserCards.length - 1].id);
          }
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [
    matching,
    result,
    turnIndex,
    phase,
    flatUserCards,
    handleSubmitDeclaration,
    handleUserDiscard,
  ]);

  // Opponents turn loop
  useEffect(() => {
    if (
      matching ||
      result ||
      turnIndex === 0 ||
      phase === "USER_FINISH_REVIEW" ||
      phase === "OPP_DECLARED_REVIEW" ||
      opponents.length === 0
    ) {
      return;
    }

    const currOpp = opponents[turnIndex - 1];
    setStatusText(`${currOpp.name} is playing...`);

    const timer = setTimeout(() => {
      const oppIdx = turnIndex - 1;
      const hand = [...(oppHands[oppIdx] || [])];
      const { nextStock, nextDiscard } = getSafeStock(stock, discardPile);

      let updatedStock = [...nextStock];
      let updatedDiscard = [...nextDiscard];
      let drawn = null;

      const topD = updatedDiscard[updatedDiscard.length - 1];
      const wantsDiscard =
        topD &&
        (topD.rank === wildCard?.rank ||
          hand.some(
            (c) => c.suit === topD.suit && Math.abs(c.value - topD.value) === 1
          ));

      if (wantsDiscard && Math.random() > 0.45) {
        drawn = updatedDiscard.pop();
      } else if (updatedStock.length > 0) {
        drawn = updatedStock.pop();
      }

      if (drawn) hand.push(drawn);

      let dropIdx = 0;
      let highestPts = -1;
      hand.forEach((c, i) => {
        if (c.rank === wildCard?.rank) return;
        const pts = RUMMY_POINTS[c.rank] || 0;
        if (pts > highestPts) {
          highestPts = pts;
          dropIdx = i;
        }
      });

      const [thrown] = hand.splice(dropIdx, 1);
      if (thrown) updatedDiscard.push(thrown);

      soundFX.cardSnap();
      setStock(updatedStock);
      setDiscardPile(updatedDiscard);
      setOppHands((prev) => prev.map((h, i) => (i === oppIdx ? hand : h)));

      // Realistic opponent declaration -> Gives User Arrange & Submit review phase!
      if (turnCount >= 10 && Math.random() < 0.13) {
        soundFX.turnAlert();
        setDeclaringOpp(currOpp);
        setFinishCard(thrown || null);
        setPhase("OPP_DECLARED_REVIEW");
        setTurnTimer(TURN_SECONDS);
        setStatusText(
          `${currOpp.name} DECLARED! Arrange your 13 cards to minimize points & Submit!`
        );
        return;
      }

      const nextTurn = (turnIndex + 1) % (opponents.length + 1);
      setTurnIndex(nextTurn);
      if (nextTurn === 0) {
        setPhase("DRAW");
        setTurnTimer(TURN_SECONDS);
        setStatusText("Your Turn: Draw from Closed Deck or Open Pile");
        soundFX.turnAlert();
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [
    matching,
    result,
    turnIndex,
    phase,
    opponents,
    oppHands,
    stock,
    discardPile,
    wildCard,
    turnCount,
  ]);

  const topDiscard = discardPile[discardPile.length - 1] || null;
  const isReviewMode = phase === "USER_FINISH_REVIEW" || phase === "OPP_DECLARED_REVIEW";

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${FORMATS.find((f) => f.id === format)?.label} • ${evalResult.deadwood} pts`}
      result={result}
      onPlayAgain={() => setMatching(true)}
      headerExtra={
        <div className="hidden lg:flex items-center gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFormat(f.id)}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                format === f.id
                  ? "bg-rose-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      }
    >
      {matching && (
        <MatchmakingModal
          game={game}
          opponentCount={3}
          playerName={playerName}
          onMatched={handleMatched}
          onCancel={() => window.history.back()}
        />
      )}

      {/* Pro Arena Felt Table */}
      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-4 gap-3">
        {/* Opponents Row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {opponents.map((opp, i) => {
            const active = !isReviewMode && turnIndex === i + 1;
            const isDeclarer = declaringOpp?.id === opp.id;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/50 border px-2.5 py-1.5 flex items-center gap-2 transition ${
                  isDeclarer
                    ? "border-emerald-400 ring-2 ring-emerald-400"
                    : active
                    ? "border-amber-400 animate-turn-ring"
                    : "border-white/10"
                }`}
              >
                <div
                  className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${opp.avatarColor} flex items-center justify-center text-[11px] font-black text-white`}
                >
                  {opp.initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{opp.shortName}</p>
                  <p className="text-[10px] text-emerald-300">
                    {isDeclarer ? "DECLARED ✓" : `${oppHands[i]?.length || 13} cards`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Deck, Wild Joker, Open Pile & Finish Slot */}
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-7 py-1">
          {/* Wild Joker */}
          {wildCard && (
            <div className="flex flex-col items-center gap-1">
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Joker ({wildCard.rank})
              </span>
              <PlayingCard card={wildCard} isWild size="sm" />
            </div>
          )}

          {/* Closed Deck */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-[9px] font-bold uppercase text-slate-200">
              Closed ({stock.length})
            </span>
            <div
              className={
                turnIndex === 0 && phase === "DRAW"
                  ? "ring-2 ring-amber-400 rounded-lg animate-pulse"
                  : ""
              }
            >
              <PlayingCard
                faceDown
                size="md"
                onClick={() => handleUserDraw("stock")}
              />
            </div>
          </div>

          {/* Open Discard Pile */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-[9px] font-bold uppercase text-slate-200">
              Open Pile
            </span>
            <div
              className={
                turnIndex === 0 && phase === "DRAW"
                  ? "ring-2 ring-emerald-400 rounded-lg"
                  : ""
              }
            >
              {topDiscard ? (
                <PlayingCard
                  card={topDiscard}
                  isWild={wildCard && topDiscard.rank === wildCard.rank}
                  playable={turnIndex === 0 && phase === "DRAW"}
                  size="md"
                  animate="animate-play"
                  onClick={() => handleUserDraw("discard")}
                />
              ) : (
                <div className="w-14 h-20 rounded-lg border-2 border-dashed border-white/25" />
              )}
            </div>
          </div>

          {/* Finish Slot */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-[9px] font-black uppercase text-rose-300">
              Finish Slot
            </span>
            {finishCard ? (
              <PlayingCard
                card={finishCard}
                isWild={wildCard && finishCard.rank === wildCard.rank}
                size="md"
                className="ring-2 ring-rose-500"
              />
            ) : (
              <button
                type="button"
                onClick={handleStartFinish}
                disabled={turnIndex !== 0 || phase !== "DISCARD" || selectedIds.length !== 1}
                className="w-14 h-20 sm:w-[68px] sm:h-24 rounded-lg border-2 border-dashed border-amber-400/50 bg-black/30 flex flex-col items-center justify-center text-[10px] font-black text-amber-300 hover:bg-amber-400/10 disabled:opacity-45 transition"
              >
                <span>FINISH</span>
                <span className="text-[8px] font-normal text-slate-300">Slot</span>
              </button>
            )}
          </div>
        </div>

        {/* Review / Submit Declaration Banner */}
        {isReviewMode && (
          <div className="rounded-2xl bg-gradient-to-r from-amber-500/25 via-rose-600/25 to-amber-500/25 border-2 border-amber-400 p-3 flex flex-wrap items-center justify-between gap-3 animate-deal">
            <div className="text-xs sm:text-sm">
              <p className="font-black text-amber-300">
                {phase === "USER_FINISH_REVIEW"
                  ? "Arrange Your 13 Cards & Confirm Declaration"
                  : `${declaringOpp?.shortName} Declared! Arrange Melds & Submit Hand`}
              </p>
              <p className="text-[11px] text-slate-200 mt-0.5">
                {evalResult.canDeclare
                  ? "All melds valid (0 pts)! Ready to win!"
                  : `Current Deadwood: ${evalResult.deadwood} pts • Pure Seq: ${evalResult.pureSeqCount}/1 • Seq: ${evalResult.seqCount}/2`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {phase === "USER_FINISH_REVIEW" && (
                <button
                  onClick={handleCancelFinish}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3 py-2 text-xs font-bold text-white"
                >
                  <XCircle className="h-4 w-4 text-rose-400" />
                  Cancel Finish
                </button>
              )}
              <button
                onClick={handleSubmitDeclaration}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 shadow-lg"
              >
                <Send className="h-4 w-4" />
                {phase === "USER_FINISH_REVIEW"
                  ? evalResult.canDeclare
                    ? "Submit & Win!"
                    : "Submit Anyway"
                  : `Submit (${evalResult.deadwood} pts)`}
              </button>
            </div>
          </div>
        )}

        {/* Meld Status & Live Timer Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/45 border border-white/10 px-3 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`font-black ${
                evalResult.pureSeqCount >= 1 ? "text-emerald-400" : "text-amber-300"
              }`}
            >
              1st Life (Pure): {evalResult.pureSeqCount >= 1 ? "✓" : "0/1"}
            </span>
            <span
              className={`font-black ${
                evalResult.seqCount >= 2 ? "text-emerald-400" : "text-slate-300"
              }`}
            >
              2nd Life (Seq): {evalResult.seqCount >= 2 ? "✓" : `${evalResult.seqCount}/2`}
            </span>
            <span className="font-black text-rose-300">
              Score: {evalResult.deadwood} pts
            </span>
          </div>
          <div className="flex items-center gap-3">
            {wildCard && (
              <span className="hidden sm:inline text-amber-200 font-semibold">
                Wild: {wildCard.rank} ({SUIT_SYMBOLS[wildCard.suit]})
              </span>
            )}
            {(turnIndex === 0 || isReviewMode) && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono font-black ${
                  turnTimer <= 8
                    ? "bg-rose-600 text-white animate-pulse"
                    : "bg-amber-400/20 text-amber-300"
                }`}
              >
                <Clock className="h-3 w-3" /> {turnTimer}s
              </span>
            )}
          </div>
        </div>

        {/* Arranged User Hand Groups */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-end justify-center gap-3 sm:gap-4 min-h-[110px] pt-2">
            {evalResult.analyzed.map((grp, gIdx) => (
              <div
                key={gIdx}
                className="flex flex-col items-center gap-1 rounded-xl bg-black/20 px-1.5 py-1 border border-white/10"
              >
                {/* Group Validation Tag + Quick Add Button */}
                <div className="flex items-center gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-black tracking-wide ${
                      grp.type === "PURE"
                        ? "bg-emerald-500 text-slate-950"
                        : grp.type === "SEQ"
                        ? "bg-sky-400 text-slate-950"
                        : grp.type === "SET"
                        ? "bg-violet-400 text-slate-950"
                        : "bg-black/70 text-rose-300 border border-rose-500/40"
                    }`}
                  >
                    {grp.type === "PURE"
                      ? "PURE SEQ ✓"
                      : grp.type === "SEQ"
                      ? "IMPURE SEQ ✓"
                      : grp.type === "SET"
                      ? "SET ✓"
                      : "INVALID"}
                  </span>

                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleAddToGroup(gIdx)}
                      className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 hover:bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950"
                      title="Move selected cards into this group"
                    >
                      <FolderPlus className="h-2.5 w-2.5" />
                      Add
                    </button>
                  )}
                </div>

                {/* Cards inside group */}
                <div className="flex items-center -space-x-4 sm:-space-x-5">
                  {grp.cards.map((card) => (
                    <PlayingCard
                      key={card.id}
                      card={card}
                      size="md"
                      isWild={wildCard && card.rank === wildCard.rank}
                      selected={selectedIds.includes(card.id)}
                      playable
                      onClick={() => toggleSelect(card.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Pro Arrange + Action Toolbar */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-1">
            {/* Arrange Buttons (Always Active!) */}
            <button
              onClick={() => handleMoveCard(-1)}
              disabled={selectedIds.length !== 1}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 border border-white/15 px-2.5 py-2 text-xs font-bold text-white"
              title="Move Selected Card Left"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Left</span>
            </button>

            <button
              onClick={() => handleMoveCard(1)}
              disabled={selectedIds.length !== 1}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 border border-white/15 px-2.5 py-2 text-xs font-bold text-white"
              title="Move Selected Card Right"
            >
              <span className="hidden sm:inline">Right</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={handleCreateGroup}
              disabled={selectedIds.length < 1}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-35 px-3 py-2 text-xs font-bold text-white"
            >
              <Layers className="h-3.5 w-3.5" />
              New Group ({selectedIds.length})
            </button>

            <button
              onClick={handleAutoSort}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-2 text-xs font-bold text-white"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Sort
            </button>

            {/* Play Actions */}
            {!isReviewMode && (
              <>
                <button
                  onClick={() => handleUserDiscard()}
                  disabled={
                    turnIndex !== 0 || phase !== "DISCARD" || selectedIds.length !== 1
                  }
                  className="rounded-xl gk-btn-gold disabled:opacity-35 px-4 py-2 text-xs font-black"
                >
                  Discard
                </button>

                <button
                  onClick={handleStartFinish}
                  disabled={
                    turnIndex !== 0 || phase !== "DISCARD" || selectedIds.length !== 1
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 px-4 py-2 text-xs font-black text-slate-950"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Finish & Declare
                </button>

                <button
                  onClick={handleDrop}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-900/80 hover:bg-rose-700 border border-rose-500/40 px-3 py-2 text-xs font-bold text-rose-100"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Drop ({turnCount === 0 ? "20" : "40"})
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </GameShell>
  );
}
