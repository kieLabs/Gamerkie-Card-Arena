"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Layers, Shuffle, CheckCircle2, Flag, Sparkles } from "lucide-react";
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
  { id: "points", label: "Points Rummy" },
  { id: "pool", label: "101 Pool" },
  { id: "deals", label: "2 Deals" },
];

function autoGroupHand(cards) {
  const sorted = sortHandBySuit(cards);
  const bySuit = { spades: [], hearts: [], clubs: [], diamonds: [] };
  sorted.forEach((c) => bySuit[c.suit].push(c));
  const groups = Object.values(bySuit).filter((g) => g.length > 0);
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
  const [userGroups, setUserGroups] = useState([]);
  const [oppHands, setOppHands] = useState([]);

  const [selectedIds, setSelectedIds] = useState([]);
  const [turnIndex, setTurnIndex] = useState(0); // 0 = user, 1..3 = opponents
  const [userPhase, setUserPhase] = useState("DRAW"); // DRAW | DISCARD
  const [turnCount, setTurnCount] = useState(0);
  const [statusText, setStatusText] = useState("Matching table...");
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
      setUserGroups(autoGroupHand(uHand));
      setOppHands(oHands);
      setSelectedIds([]);
      setTurnIndex(0);
      setUserPhase("DRAW");
      setTurnCount(0);
      setResult(null);
      setStatusText("Your turn: Draw from Closed Deck or Open Pile");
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
      return { analyzed: [], pureSeqCount: 0, seqCount: 0, deadwood: 0, canDeclare: false };
    }
    return evaluateRummyGroups(userGroups, wildCard.rank);
  }, [userGroups, wildCard]);

  // Helper to recycle discard pile if stock runs dry
  const getSafeStock = (currStock, currDiscard) => {
    if (currStock.length > 0) return { nextStock: currStock, nextDiscard: currDiscard };
    if (currDiscard.length <= 1) return { nextStock: [], nextDiscard: currDiscard };
    const top = currDiscard[currDiscard.length - 1];
    const recycled = shuffleDeck(currDiscard.slice(0, -1));
    return { nextStock: recycled, nextDiscard: [top] };
  };

  // Toggle card selection
  const toggleSelect = (cardId) => {
    soundFX.cardSnap();
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  // Group selected cards together
  const handleGroupSelected = () => {
    if (selectedIds.length < 2) return;
    soundFX.cardDeal();
    const picked = [];
    const remainingGroups = userGroups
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
    setUserGroups([...remainingGroups, picked]);
    setSelectedIds([]);
  };

  // Auto-sort entire hand neatly
  const handleAutoSort = () => {
    soundFX.cardDeal();
    setUserGroups(autoGroupHand(flatUserCards));
    setSelectedIds([]);
  };

  // User draws a card
  const handleUserDraw = (source) => {
    if (turnIndex !== 0 || userPhase !== "DRAW" || result) return;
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
    setUserPhase("DISCARD");
    setStatusText("Select 1 card and tap Discard (or Finish & Declare)");
  };

  // User discards selected card
  const handleUserDiscard = () => {
    if (turnIndex !== 0 || userPhase !== "DISCARD" || selectedIds.length !== 1 || result) return;
    const targetId = selectedIds[0];
    let discardedCard = null;
    const updatedGroups = userGroups
      .map((grp) =>
        grp.filter((c) => {
          if (c.id === targetId) {
            discardedCard = c;
            return false;
          }
          return true;
        })
      )
      .filter((g) => g.length > 0);

    if (!discardedCard) return;
    soundFX.cardSnap();
    setUserGroups(updatedGroups);
    setDiscardPile((prev) => [...prev, discardedCard]);
    setSelectedIds([]);
    setTurnCount((c) => c + 1);
    setTurnIndex(1);
    setUserPhase("DRAW");
  };

  // User declares Rummy
  const handleDeclare = () => {
    if (result) return;
    let finalGroups = userGroups;

    // Allow declaring with 14 cards by auto-finishing the 1 selected card
    if (userPhase === "DISCARD" && flatUserCards.length === 14) {
      if (selectedIds.length !== 1) {
        setStatusText("Select 1 card to finish before declaring.");
        return;
      }
      const finishId = selectedIds[0];
      finalGroups = userGroups
        .map((g) => g.filter((c) => c.id !== finishId))
        .filter((g) => g.length > 0);
    }

    const check = evaluateRummyGroups(finalGroups, wildCard.rank);
    if (check.canDeclare) {
      soundFX.winFanfare();
      const prize = game.prizeCoins;
      recordMatch({ won: true, coinDelta: prize });
      setResult({
        won: true,
        title: "Valid Rummy Declaration!",
        subtitle: `Zero deadwood! You won the ${format.toUpperCase()} table.`,
        coinDelta: prize,
        scoreboard: [
          { name: playerName, score: "0 pts (Winner)", isUser: true },
          ...opponents.map((o, i) => ({
            name: o.name,
            score: `${24 + ((i + 1) * 14)} pts`,
          })),
        ],
      });
    } else {
      soundFX.loseTone();
      setStatusText(
        `Invalid Declaration (${check.deadwood} pts). Need 1 Pure Sequence + 2nd Sequence & 0 Deadwood.`
      );
    }
  };

  // User drops hand
  const handleDrop = () => {
    if (result) return;
    soundFX.loseTone();
    const penalty = turnCount === 0 ? 20 : 40;
    recordMatch({ won: false, coinDelta: 0 });
    setResult({
      won: false,
      title: "Hand Dropped",
      subtitle: `You exited the deal with a ${penalty}-point drop.`,
      coinDelta: -game.entryCoins,
      scoreboard: [
        { name: opponents[0]?.name || "Table Winner", score: "0 pts" },
        { name: playerName, score: `${penalty} pts (Dropped)`, isUser: true },
      ],
    });
  };

  // Opponents smooth turn loop
  useEffect(() => {
    if (matching || result || turnIndex === 0 || opponents.length === 0) return;

    const currOpp = opponents[turnIndex - 1];
    setStatusText(`${currOpp.name} is playing...`);

    const timer = setTimeout(() => {
      const oppIdx = turnIndex - 1;
      const hand = [...(oppHands[oppIdx] || [])];
      const { nextStock, nextDiscard } = getSafeStock(stock, discardPile);

      let drawn = null;
      let updatedStock = [...nextStock];
      let updatedDiscard = [...nextDiscard];

      // Pick open discard occasionally if it matches an existing rank/suit
      const topDiscard = updatedDiscard[updatedDiscard.length - 1];
      const usefulDiscard =
        topDiscard &&
        (topDiscard.rank === wildCard?.rank ||
          hand.some(
            (c) =>
              c.suit === topDiscard.suit && Math.abs(c.value - topDiscard.value) === 1
          ));

      if (usefulDiscard && Math.random() > 0.45) {
        drawn = updatedDiscard.pop();
      } else if (updatedStock.length > 0) {
        drawn = updatedStock.pop();
      }

      if (drawn) hand.push(drawn);

      // Discard highest non-wild card
      let discardIdx = 0;
      let maxPts = -1;
      hand.forEach((c, idx) => {
        if (c.rank === wildCard?.rank) return;
        const pts = RUMMY_POINTS[c.rank] || 0;
        if (pts > maxPts) {
          maxPts = pts;
          discardIdx = idx;
        }
      });

      const [thrown] = hand.splice(discardIdx, 1);
      if (thrown) updatedDiscard.push(thrown);

      soundFX.cardSnap();
      setStock(updatedStock);
      setDiscardPile(updatedDiscard);
      setOppHands((prev) => prev.map((h, i) => (i === oppIdx ? hand : h)));

      // Realistic opponent declaration chance after extended rounds
      if (turnCount >= 9 && Math.random() < 0.14) {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
        setResult({
          won: false,
          title: `${currOpp.name} Declared Rummy!`,
          subtitle: `You finished with ${evalResult.deadwood} deadwood points.`,
          coinDelta: -game.entryCoins,
          scoreboard: [
            { name: currOpp.name, score: "0 pts (Winner)" },
            { name: playerName, score: `${evalResult.deadwood} pts`, isUser: true },
          ],
        });
        return;
      }

      const nextTurn = (turnIndex + 1) % (opponents.length + 1);
      setTurnIndex(nextTurn);
      if (nextTurn === 0) {
        setUserPhase("DRAW");
        setStatusText("Your turn: Draw from Closed Deck or Open Pile");
        soundFX.turnAlert();
      }
    }, 950);

    return () => clearTimeout(timer);
  }, [
    matching,
    result,
    turnIndex,
    opponents,
    oppHands,
    stock,
    discardPile,
    wildCard,
    turnCount,
    evalResult.deadwood,
    game.entryCoins,
    playerName,
    recordMatch,
  ]);

  const topDiscard = discardPile[discardPile.length - 1] || null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={FORMATS.find((f) => f.id === format)?.label}
      result={result}
      onPlayAgain={() => setMatching(true)}
      headerExtra={
        <div className="hidden md:flex items-center gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFormat(f.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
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

      {/* Main Felt Arena */}
      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-3 sm:p-5 gap-4">
        {/* Opponents Row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {opponents.map((opp, i) => {
            const active = turnIndex === i + 1;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/45 border px-2.5 py-2 flex items-center gap-2 transition ${
                  active
                    ? "border-amber-400 animate-turn-ring"
                    : "border-white/10"
                }`}
              >
                <div
                  className={`h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-full bg-gradient-to-br ${opp.avatarColor} flex items-center justify-center text-xs font-black text-white`}
                >
                  {opp.initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {opp.shortName}
                  </p>
                  <p className="text-[10px] text-emerald-300">
                    {opp.city} • {oppHands[i]?.length || 13} cards
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Deck, Wild Joker & Discard Pile */}
        <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-8 py-2">
          {/* Wild Joker Display */}
          {wildCard && (
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Wild Joker
              </span>
              <PlayingCard card={wildCard} isWild size="sm" />
            </div>
          )}

          {/* Closed Stock Deck */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-bold uppercase text-slate-200">
              Closed ({stock.length})
            </span>
            <div
              className={
                turnIndex === 0 && userPhase === "DRAW"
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
            <span className="text-[10px] font-bold uppercase text-slate-200">
              Open Pile
            </span>
            <div
              className={
                turnIndex === 0 && userPhase === "DRAW"
                  ? "ring-2 ring-emerald-400 rounded-lg"
                  : ""
              }
            >
              {topDiscard ? (
                <PlayingCard
                  card={topDiscard}
                  isWild={wildCard && topDiscard.rank === wildCard.rank}
                  playable={turnIndex === 0 && userPhase === "DRAW"}
                  size="md"
                  animate="animate-play"
                  onClick={() => handleUserDraw("discard")}
                />
              ) : (
                <div className="w-14 h-20 rounded-lg border-2 border-dashed border-white/25" />
              )}
            </div>
          </div>
        </div>

        {/* Meld Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/40 border border-white/10 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`font-bold ${
                evalResult.pureSeqCount >= 1
                  ? "text-emerald-400"
                  : "text-amber-300"
              }`}
            >
              Pure Seq: {evalResult.pureSeqCount}/1
            </span>
            <span
              className={`font-bold ${
                evalResult.seqCount >= 2 ? "text-emerald-400" : "text-slate-300"
              }`}
            >
              Total Seq: {evalResult.seqCount}/2
            </span>
            <span className="font-bold text-rose-300">
              Points: {evalResult.deadwood}
            </span>
          </div>
          {wildCard && (
            <span className="text-[11px] text-amber-200 font-semibold">
              All {wildCard.rank}s ({SUIT_SYMBOLS[wildCard.suit]}) are Wild
            </span>
          )}
        </div>

        {/* User Hand Grouped */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-end justify-center gap-4 min-h-[112px]">
            {evalResult.analyzed.map((grp, gIdx) => (
              <div key={gIdx} className="flex flex-col items-center gap-1">
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] font-black tracking-wide ${
                    grp.type === "PURE"
                      ? "bg-emerald-500 text-slate-950"
                      : grp.type === "SEQ" || grp.type === "SET"
                      ? "bg-sky-400 text-slate-950"
                      : "bg-black/60 text-slate-300 border border-white/15"
                  }`}
                >
                  {grp.type === "PURE"
                    ? "PURE SEQ ✓"
                    : grp.type === "SEQ"
                    ? "SEQUENCE ✓"
                    : grp.type === "SET"
                    ? "SET ✓"
                    : "UNGROUPED"}
                </span>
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

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              onClick={handleAutoSort}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2 text-xs font-bold text-white"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Sort
            </button>

            <button
              onClick={handleGroupSelected}
              disabled={selectedIds.length < 2}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 disabled:opacity-40 hover:bg-sky-500 px-3.5 py-2 text-xs font-bold text-white"
            >
              <Layers className="h-3.5 w-3.5" />
              Group ({selectedIds.length})
            </button>

            <button
              onClick={handleUserDiscard}
              disabled={
                turnIndex !== 0 ||
                userPhase !== "DISCARD" ||
                selectedIds.length !== 1
              }
              className="inline-flex items-center gap-1.5 rounded-xl gk-btn-gold disabled:opacity-40 px-4 py-2 text-xs font-black"
            >
              Discard Selected
            </button>

            <button
              onClick={handleDeclare}
              disabled={
                !(
                  evalResult.canDeclare ||
                  (userPhase === "DISCARD" && selectedIds.length === 1)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 disabled:opacity-40 hover:bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950"
            >
              <CheckCircle2 className="h-4 w-4" />
              Declare
            </button>

            <button
              onClick={handleDrop}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900/70 hover:bg-rose-700 border border-rose-500/40 px-3.5 py-2 text-xs font-bold text-rose-100"
            >
              <Flag className="h-3.5 w-3.5" />
              Drop
            </button>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
