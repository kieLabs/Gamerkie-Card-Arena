"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  HandMetal,
  Shuffle,
  Sparkles,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck, sortHandBySuit } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const GIN_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 10, Q: 10, K: 10,
};

const GIN_RANK_ORDER = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const TURN_SECONDS = 25;

function analyzeGinHand(cards) {
  if (!cards || cards.length === 0) {
    return { meldedIds: new Set(), deadwood: 0, deadwoodCards: [] };
  }

  const candidateMelds = [];
  const byRank = {};
  cards.forEach((c) => {
    byRank[c.rank] = byRank[c.rank] || [];
    byRank[c.rank].push(c);
  });
  Object.values(byRank).forEach((grp) => {
    if (grp.length === 3) candidateMelds.push(grp);
    if (grp.length === 4) {
      candidateMelds.push(grp);
      for (let i = 0; i < 4; i++) {
        candidateMelds.push(grp.filter((_, idx) => idx !== i));
      }
    }
  });

  const bySuit = { spades: [], hearts: [], diamonds: [], clubs: [] };
  cards.forEach((c) => bySuit[c.suit].push(c));
  Object.values(bySuit).forEach((suitCards) => {
    const sorted = [...suitCards].sort(
      (a, b) => GIN_RANK_ORDER[a.rank] - GIN_RANK_ORDER[b.rank]
    );
    for (let i = 0; i < sorted.length; i++) {
      const run = [sorted[i]];
      for (let j = i + 1; j < sorted.length; j++) {
        if (
          GIN_RANK_ORDER[sorted[j].rank] ===
          GIN_RANK_ORDER[run[run.length - 1].rank] + 1
        ) {
          run.push(sorted[j]);
          if (run.length >= 3) candidateMelds.push([...run]);
        } else {
          break;
        }
      }
    }
  });

  const totalPts = cards.reduce((sum, c) => sum + GIN_VAL[c.rank], 0);
  let bestSaved = 0;
  let bestIds = new Set();

  function search(idx, usedSet, savedPts) {
    if (savedPts > bestSaved) {
      bestSaved = savedPts;
      bestIds = new Set(usedSet);
    }
    for (let i = idx; i < candidateMelds.length; i++) {
      const meld = candidateMelds[i];
      if (meld.some((c) => usedSet.has(c.id))) continue;
      let pts = 0;
      meld.forEach((c) => {
        usedSet.add(c.id);
        pts += GIN_VAL[c.rank];
      });
      search(i + 1, usedSet, savedPts + pts);
      meld.forEach((c) => usedSet.delete(c.id));
    }
  }

  search(0, new Set(), 0);
  return {
    meldedIds: bestIds,
    deadwood: totalPts - bestSaved,
    deadwoodCards: cards.filter((c) => !bestIds.has(c.id)),
  };
}

export default function GinRummyGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [opponent, setOpponent] = useState(null);
  const [stock, setStock] = useState([]);
  const [discardPile, setDiscardPile] = useState([]);
  const [userHand, setUserHand] = useState([]);
  const [oppHand, setOppHand] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [sortMode, setSortMode] = useState("suit");
  const [turn, setTurn] = useState("USER");
  const [phase, setPhase] = useState("DRAW");
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [showdownData, setShowdownData] = useState(null);
  const [statusText, setStatusText] = useState("Matching 1v1 Gin Rummy...");
  const [result, setResult] = useState(null);

  const sortCards = useCallback((cards, mode) => {
    if (mode === "rank") {
      return [...cards].sort(
        (a, b) => GIN_RANK_ORDER[a.rank] - GIN_RANK_ORDER[b.rank]
      );
    }
    return sortHandBySuit(cards);
  }, []);

  const startDeal = useCallback(
    (opp) => {
      deductCoins(game.entryCoins);
      const deck = shuffleDeck(createDeck(Date.now()));
      setOpponent(opp);
      setStock(deck.slice(21));
      setDiscardPile([deck[20]]);
      setUserHand(sortHandBySuit(deck.slice(0, 10)));
      setOppHand(sortHandBySuit(deck.slice(10, 20)));
      setSelectedId(null);
      setTurn("USER");
      setPhase("DRAW");
      setTurnTimer(TURN_SECONDS);
      setShowdownData(null);
      setResult(null);
      setStatusText("Your Turn: Draw from Stock or Discard Pile");
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins]
  );

  const handleMatched = useCallback(
    (opps) => {
      setMatching(false);
      startDeal(opps[0]);
    },
    [startDeal]
  );

  const userAnalysis = useMemo(() => analyzeGinHand(userHand), [userHand]);
  const oppAnalysis = useMemo(() => analyzeGinHand(oppHand), [oppHand]);

  const openFinalResult = useCallback(
    (sd) => {
      if (!sd || result) return;
      if (sd.userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: game.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }
      setResult({
        won: sd.userWon,
        title: sd.headline,
        subtitle: sd.detail,
        coinDelta: sd.userWon ? game.prizeCoins : -game.entryCoins,
        scoreboard: [
          { name: playerName, score: `${sd.uDw} deadwood`, isUser: true },
          { name: opponent?.name || "Challenger", score: `${sd.oDw} deadwood` },
        ].sort((a, b) => parseInt(a.score, 10) - parseInt(b.score, 10)),
      });
    },
    [result, opponent, game.entryCoins, game.prizeCoins, playerName, recordMatch]
  );

  // Trigger Live Table Showdown First (reveals opponent's melds & deadwood!)
  const triggerShowdown = useCallback(
    (knocker, uCards, oCards) => {
      const uEval = analyzeGinHand(uCards);
      const oEval = analyzeGinHand(oCards);

      let userWon = false;
      let headline = "";
      let detail = "";

      if (knocker === "USER") {
        if (uEval.deadwood === 0) {
          userWon = true;
          headline = "GIN! Perfect Zero Deadwood!";
          detail = `0 pts (+25 Gin Bonus) vs ${opponent?.shortName}'s ${oEval.deadwood} pts.`;
        } else if (uEval.deadwood < oEval.deadwood) {
          userWon = true;
          headline = "Knock Successful!";
          detail = `Your ${uEval.deadwood} pts beat ${opponent?.shortName}'s ${oEval.deadwood} pts.`;
        } else {
          userWon = false;
          headline = "Undercut!";
          detail = `${opponent?.shortName} held ${oEval.deadwood} pts against your ${uEval.deadwood} pts (+25 Undercut).`;
        }
      } else if (knocker === "OPP") {
        if (oEval.deadwood === 0) {
          userWon = false;
          headline = `${opponent?.shortName} Called GIN!`;
          detail = `0 deadwood vs your ${uEval.deadwood} pts.`;
        } else if (oEval.deadwood < uEval.deadwood) {
          userWon = false;
          headline = `${opponent?.shortName} Knocked & Won`;
          detail = `${oEval.deadwood} pts vs your ${uEval.deadwood} pts.`;
        } else {
          userWon = true;
          headline = "You Scored an Undercut!";
          detail = `Your ${uEval.deadwood} pts beat ${opponent?.shortName}'s Knock (${oEval.deadwood} pts)!`;
        }
      } else {
        userWon = uEval.deadwood <= oEval.deadwood;
        headline = userWon ? "Stock Exhausted — You Win!" : "Stock Exhausted";
        detail = `Lowest deadwood wins: You (${uEval.deadwood}) vs ${opponent?.shortName} (${oEval.deadwood}).`;
      }

      if (userWon) soundFX.winFanfare();
      else soundFX.chipClick();

      setShowdownData({
        userWon,
        headline,
        detail,
        uDw: uEval.deadwood,
        oDw: oEval.deadwood,
      });
      setStatusText(`Showdown! ${headline} — Inspect both hands below.`);
    },
    [opponent]
  );

  // Auto-open Result modal after 4s of Showdown reveal
  useEffect(() => {
    if (!showdownData || result) return;
    const t = setTimeout(() => openFinalResult(showdownData), 4000);
    return () => clearTimeout(t);
  }, [showdownData, result, openFinalResult]);

  const handleUserDraw = useCallback(
    (source) => {
      if (turn !== "USER" || phase !== "DRAW" || showdownData || result) return;
      let card = null;
      if (source === "stock") {
        if (stock.length <= 2) {
          triggerShowdown("DRAW", userHand, oppHand);
          return;
        }
        const nextStock = [...stock];
        card = nextStock.pop();
        setStock(nextStock);
      } else {
        if (!discardPile.length) return;
        const nextDiscard = [...discardPile];
        card = nextDiscard.pop();
        setDiscardPile(nextDiscard);
      }
      if (!card) return;
      soundFX.cardSnap();
      setUserHand((prev) => sortCards([...prev, card], sortMode));
      setPhase("DISCARD");
      setTurnTimer(TURN_SECONDS);
      setStatusText("Select 1 card to Discard — or Knock/GIN when Deadwood ≤ 10!");
    },
    [turn, phase, showdownData, result, stock, discardPile, userHand, oppHand, sortCards, sortMode, triggerShowdown]
  );

  const handleUserDiscard = useCallback(
    (isKnock = false, explicitId = null) => {
      if (turn !== "USER" || phase !== "DISCARD" || showdownData || result) return;
      const targetId = explicitId || selectedId;
      const card = userHand.find((c) => c.id === targetId);
      if (!card) return;
      const nextHand = userHand.filter((c) => c.id !== targetId);

      if (isKnock) {
        const check = analyzeGinHand(nextHand);
        if (check.deadwood > 10) {
          setStatusText(`Deadwood is ${check.deadwood}. Must be 10 or less to Knock.`);
          return;
        }
        setUserHand(nextHand);
        setDiscardPile((prev) => [...prev, card]);
        setSelectedId(null);
        triggerShowdown("USER", nextHand, oppHand);
        return;
      }

      soundFX.cardSnap();
      setUserHand(nextHand);
      setDiscardPile((prev) => [...prev, card]);
      setSelectedId(null);
      setTurn("OPP");
      setPhase("DRAW");
      setStatusText(`${opponent?.shortName} is playing...`);
    },
    [turn, phase, showdownData, result, selectedId, userHand, oppHand, opponent, triggerShowdown]
  );

  // User turn timer
  useEffect(() => {
    if (matching || result || showdownData || turn !== "USER") return;
    const t = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) {
          if (phase === "DRAW") handleUserDraw("stock");
          else if (userHand.length > 0) handleUserDiscard(false, userHand[userHand.length - 1].id);
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [matching, result, showdownData, turn, phase, userHand, handleUserDraw, handleUserDiscard]);

  // Opponent Turn Logic
  useEffect(() => {
    if (matching || result || showdownData || turn !== "OPP" || !opponent) return;

    const timer = setTimeout(() => {
      if (stock.length <= 2) {
        triggerShowdown("DRAW", userHand, oppHand);
        return;
      }

      const topDiscard = discardPile[discardPile.length - 1];
      const currEval = analyzeGinHand(oppHand);
      let nextStock = [...stock];
      let nextDiscard = [...discardPile];
      let workingHand = [...oppHand];

      let tookDiscard = false;
      if (topDiscard) {
        const testHand = [...oppHand, topDiscard];
        let bestAfter = 999;
        testHand.forEach((drop) => {
          if (drop.id === topDiscard.id) return;
          const ev = analyzeGinHand(testHand.filter((c) => c.id !== drop.id));
          if (ev.deadwood < bestAfter) bestAfter = ev.deadwood;
        });
        if (bestAfter <= currEval.deadwood - 3) {
          workingHand.push(nextDiscard.pop());
          tookDiscard = true;
        }
      }

      if (!tookDiscard) workingHand.push(nextStock.pop());

      let bestDrop = workingHand[0];
      let lowestDw = 999;
      workingHand.forEach((c) => {
        const ev = analyzeGinHand(workingHand.filter((x) => x.id !== c.id));
        if (ev.deadwood < lowestDw) {
          lowestDw = ev.deadwood;
          bestDrop = c;
        }
      });

      const finalOppHand = sortHandBySuit(workingHand.filter((c) => c.id !== bestDrop.id));
      nextDiscard.push(bestDrop);

      soundFX.cardSnap();
      setStock(nextStock);
      setDiscardPile(nextDiscard);
      setOppHand(finalOppHand);

      if (lowestDw <= 8) {
        triggerShowdown("OPP", userHand, finalOppHand);
        return;
      }

      setTurn("USER");
      setPhase("DRAW");
      setTurnTimer(TURN_SECONDS);
      setStatusText("Your Turn: Draw from Stock or Discard Pile");
      soundFX.turnAlert();
    }, 900);

    return () => clearTimeout(timer);
  }, [matching, result, showdownData, turn, opponent, stock, discardPile, oppHand, userHand, triggerShowdown]);

  const projectedDeadwood = useMemo(() => {
    if (phase !== "DISCARD" || !selectedId) return userAnalysis.deadwood;
    return analyzeGinHand(userHand.filter((c) => c.id !== selectedId)).deadwood;
  }, [phase, selectedId, userHand, userAnalysis.deadwood]);

  const topDiscard = discardPile[discardPile.length - 1] || null;
  const isShowdown = !!showdownData;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Deadwood: ${projectedDeadwood} pts`}
      result={result}
      onPlayAgain={() => setMatching(true)}
    >
      {matching && (
        <MatchmakingModal
          game={game}
          opponentCount={1}
          playerName={playerName}
          onMatched={handleMatched}
          onCancel={() => window.history.back()}
        />
      )}

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-4 gap-3">
        {/* Opponent Area (Reveals Melds & Deadwood at Showdown!) */}
        {opponent && (
          <div className="flex flex-col items-center gap-2">
            <div
              className={`rounded-2xl bg-black/50 border px-4 py-1.5 flex items-center gap-3 ${
                !isShowdown && turn === "OPP"
                  ? "border-amber-400 animate-turn-ring"
                  : "border-white/15"
              }`}
            >
              <div
                className={`h-8 w-8 rounded-full bg-gradient-to-br ${opponent.avatarColor} flex items-center justify-center text-xs font-black text-white`}
              >
                {opponent.initials}
              </div>
              <div>
                <p className="text-xs font-bold text-white">{opponent.name}</p>
                <p className="text-[10px] text-emerald-300">
                  {isShowdown
                    ? `Revealed • Deadwood: ${oppAnalysis.deadwood} pts`
                    : `${opponent.city} • 10 cards`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center -space-x-4 sm:-space-x-5 pt-2">
              {oppHand.map((c) => {
                const oppMelded = isShowdown && oppAnalysis.meldedIds.has(c.id);
                return (
                  <div key={c.id} className="relative">
                    {oppMelded && (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 rounded bg-emerald-500 px-1 text-[8px] font-black text-slate-950">
                        MELD
                      </span>
                    )}
                    <PlayingCard
                      card={c}
                      faceDown={!isShowdown}
                      size="sm"
                      animate={isShowdown ? "animate-deal" : ""}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Center Stock, Discard OR Showdown Banner */}
        <div className="flex flex-col items-center justify-center gap-3 py-1">
          {showdownData ? (
            <div className="rounded-2xl bg-black/85 border-2 border-amber-400 px-5 py-3 text-center space-y-2 animate-deal">
              <p className="text-sm sm:text-base font-black text-amber-300">
                {showdownData.headline}
              </p>
              <p className="text-xs text-slate-200">{showdownData.detail}</p>
              <button
                onClick={() => openFinalResult(showdownData)}
                className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-1.5 text-xs font-black text-white"
              >
                Continue to Result <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-8">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold uppercase text-slate-200">
                  Stock ({stock.length})
                </span>
                <div
                  className={
                    turn === "USER" && phase === "DRAW"
                      ? "ring-2 ring-amber-400 rounded-lg animate-pulse"
                      : ""
                  }
                >
                  <PlayingCard faceDown size="md" onClick={() => handleUserDraw("stock")} />
                </div>
              </div>

              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold uppercase text-slate-200">
                  Discard Pile
                </span>
                <div
                  className={
                    turn === "USER" && phase === "DRAW"
                      ? "ring-2 ring-emerald-400 rounded-lg"
                      : ""
                  }
                >
                  {topDiscard ? (
                    <PlayingCard
                      card={topDiscard}
                      size="md"
                      playable={turn === "USER" && phase === "DRAW"}
                      animate="animate-play"
                      onClick={() => handleUserDraw("discard")}
                    />
                  ) : (
                    <div className="w-14 h-20 rounded-lg border-2 border-dashed border-white/25" />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Hand + Action Controls */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between rounded-xl bg-black/50 border border-white/10 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">{playerName}</span>
              {!isShowdown && turn === "USER" && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-black ${
                    turnTimer <= 6
                      ? "bg-rose-600 text-white animate-pulse"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  <Clock className="h-3 w-3" /> {turnTimer}s
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                <Sparkles className="h-3.5 w-3.5" />
                Melded: {userAnalysis.meldedIds.size}
              </span>
              <span className="text-amber-300 font-black">
                Deadwood: {projectedDeadwood}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-3 sm:-space-x-4 pt-2 pb-1 min-h-[100px]">
            {userHand.map((card) => {
              const isMelded = userAnalysis.meldedIds.has(card.id);
              return (
                <div key={card.id} className="relative">
                  {isMelded && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 rounded bg-emerald-500 px-1 text-[8px] font-black text-slate-950">
                      MELD
                    </span>
                  )}
                  <PlayingCard
                    card={card}
                    size="md"
                    selected={selectedId === card.id}
                    playable={!isShowdown}
                    onClick={() => {
                      if (isShowdown) return;
                      soundFX.cardSnap();
                      setSelectedId((prev) => (prev === card.id ? null : card.id));
                    }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => {
                const nextMode = sortMode === "suit" ? "rank" : "suit";
                setSortMode(nextMode);
                setUserHand((prev) => sortCards(prev, nextMode));
                soundFX.cardDeal();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2 text-xs font-bold text-white"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Sort: {sortMode === "suit" ? "Suit" : "Rank"}
            </button>

            <button
              onClick={() => handleUserDiscard(false)}
              disabled={isShowdown || turn !== "USER" || phase !== "DISCARD" || !selectedId}
              className="rounded-xl gk-btn-gold disabled:opacity-35 px-4 py-2 text-xs font-black"
            >
              Discard
            </button>

            <button
              onClick={() => handleUserDiscard(true)}
              disabled={
                isShowdown ||
                turn !== "USER" ||
                phase !== "DISCARD" ||
                !selectedId ||
                projectedDeadwood > 10
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 px-4 py-2 text-xs font-black text-slate-950"
            >
              {projectedDeadwood === 0 ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Call GIN!
                </>
              ) : (
                <>
                  <HandMetal className="h-4 w-4" /> Knock ({projectedDeadwood})
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
