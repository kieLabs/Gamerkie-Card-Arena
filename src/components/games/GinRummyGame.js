"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles, Shuffle, HandMetal, CheckCircle2 } from "lucide-react";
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

// Optimal Gin Rummy Meld & Deadwood Calculator (Sets + Same-Suit Runs)
function analyzeGinHand(cards) {
  if (!cards || cards.length === 0) {
    return { meldedIds: new Set(), deadwood: 0, deadwoodCards: [] };
  }

  const candidateMelds = [];

  // 1. Collect all valid Sets (3 or 4 of a kind)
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

  // 2. Collect all valid Runs (3+ consecutive same suit)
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

  // 3. Backtrack to minimize deadwood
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

  const deadwoodCards = cards.filter((c) => !bestIds.has(c.id));
  return {
    meldedIds: bestIds,
    deadwood: totalPts - bestSaved,
    deadwoodCards,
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
  const [sortMode, setSortMode] = useState("suit"); // suit | rank
  const [turn, setTurn] = useState("USER"); // USER | OPP
  const [phase, setPhase] = useState("DRAW"); // DRAW | DISCARD
  const [showdown, setShowdown] = useState(false);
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
      const u = sortHandBySuit(deck.splice(0, 10));
      const o = sortHandBySuit(deck.splice(0, 10));
      const open = deck.pop();

      setOpponent(opp);
      setStock(deck);
      setDiscardPile([open]);
      setUserHand(u);
      setOppHand(o);
      setSelectedId(null);
      setTurn("USER");
      setPhase("DRAW");
      setShowdown(false);
      setResult(null);
      setStatusText("Your turn: Draw from Stock or Discard Pile");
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

  const finishMatch = useCallback(
    (knocker, uCards, oCards) => {
      setShowdown(true);
      const uEval = analyzeGinHand(uCards);
      const oEval = analyzeGinHand(oCards);

      let userWon = false;
      let headline = "";
      let detail = "";

      if (knocker === "USER") {
        if (uEval.deadwood === 0) {
          userWon = true;
          headline = "GIN! Perfect Hand!";
          detail = `0 deadwood (+25 Gin Bonus) vs ${opponent?.shortName}'s ${oEval.deadwood} pts.`;
        } else if (uEval.deadwood < oEval.deadwood) {
          userWon = true;
          headline = "Successful Knock!";
          detail = `Your ${uEval.deadwood} deadwood beat ${opponent?.shortName}'s ${oEval.deadwood} pts.`;
        } else {
          userWon = false;
          headline = "Undercut!";
          detail = `${opponent?.shortName} held ${oEval.deadwood} pts against your ${uEval.deadwood} pts (+25 Undercut).`;
        }
      } else if (knocker === "OPP") {
        if (oEval.deadwood === 0) {
          userWon = false;
          headline = `${opponent?.shortName} Scored GIN!`;
          detail = `0 deadwood vs your ${uEval.deadwood} pts.`;
        } else if (oEval.deadwood < uEval.deadwood) {
          userWon = false;
          headline = `${opponent?.shortName} Knocked & Won`;
          detail = `${oEval.deadwood} pts vs your ${uEval.deadwood} pts.`;
        } else {
          userWon = true;
          headline = "You Scored an Undercut!";
          detail = `Your ${uEval.deadwood} pts beat ${opponent?.shortName}'s Knock of ${oEval.deadwood} pts!`;
        }
      } else {
        userWon = uEval.deadwood <= oEval.deadwood;
        headline = userWon ? "Deck Exhausted — You Win!" : "Deck Exhausted";
        detail = `Lowest deadwood wins: You (${uEval.deadwood}) vs ${opponent?.shortName} (${oEval.deadwood}).`;
      }

      if (userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: game.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }

      setResult({
        won: userWon,
        title: headline,
        subtitle: detail,
        coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
        scoreboard: [
          { name: playerName, score: `${uEval.deadwood} deadwood`, isUser: true },
          { name: opponent?.name || "Challenger", score: `${oEval.deadwood} deadwood` },
        ].sort((a, b) => parseInt(a.score, 10) - parseInt(b.score, 10)),
      });
    },
    [opponent, game.entryCoins, game.prizeCoins, playerName, recordMatch]
  );

  const handleUserDraw = (source) => {
    if (turn !== "USER" || phase !== "DRAW" || result) return;
    let card = null;
    if (source === "stock") {
      if (stock.length <= 2) {
        finishMatch("DRAW", userHand, oppHand);
        return;
      }
      const nextStock = [...stock];
      card = nextStock.pop();
      setStock(nextStock);
    } else {
      if (discardPile.length === 0) return;
      const nextDiscard = [...discardPile];
      card = nextDiscard.pop();
      setDiscardPile(nextDiscard);
    }
    if (!card) return;
    soundFX.cardSnap();
    setUserHand((prev) => sortCards([...prev, card], sortMode));
    setPhase("DISCARD");
    setStatusText("Select 1 card to Discard (or Knock / Gin if ≤ 10 pts)");
  };

  const handleUserDiscard = (isKnock = false) => {
    if (turn !== "USER" || phase !== "DISCARD" || !selectedId || result) return;
    const card = userHand.find((c) => c.id === selectedId);
    if (!card) return;
    const nextHand = userHand.filter((c) => c.id !== selectedId);

    if (isKnock) {
      const check = analyzeGinHand(nextHand);
      if (check.deadwood > 10) {
        setStatusText(`Deadwood is ${check.deadwood}. Need 10 or less to Knock.`);
        return;
      }
      setUserHand(nextHand);
      setDiscardPile((prev) => [...prev, card]);
      setSelectedId(null);
      finishMatch("USER", nextHand, oppHand);
      return;
    }

    soundFX.cardSnap();
    setUserHand(nextHand);
    setDiscardPile((prev) => [...prev, card]);
    setSelectedId(null);
    setTurn("OPP");
    setPhase("DRAW");
    setStatusText(`${opponent?.shortName} is playing...`);
  };

  const toggleSort = () => {
    const nextMode = sortMode === "suit" ? "rank" : "suit";
    setSortMode(nextMode);
    setUserHand((prev) => sortCards(prev, nextMode));
    soundFX.cardDeal();
  };

  // Opponent Turn Logic
  useEffect(() => {
    if (matching || result || turn !== "OPP" || !opponent) return;

    const timer = setTimeout(() => {
      if (stock.length <= 2) {
        finishMatch("DRAW", userHand, oppHand);
        return;
      }

      const topDiscard = discardPile[discardPile.length - 1];
      const currEval = analyzeGinHand(oppHand);
      let nextStock = [...stock];
      let nextDiscard = [...discardPile];
      let workingHand = [...oppHand];

      // Check if taking discard improves deadwood significantly
      let pickedDiscard = false;
      if (topDiscard) {
        const testHand = [...oppHand, topDiscard];
        let bestAfterTake = 999;
        testHand.forEach((drop) => {
          if (drop.id === topDiscard.id) return;
          const ev = analyzeGinHand(testHand.filter((c) => c.id !== drop.id));
          if (ev.deadwood < bestAfterTake) bestAfterTake = ev.deadwood;
        });
        if (bestAfterTake <= currEval.deadwood - 3) {
          workingHand.push(nextDiscard.pop());
          pickedDiscard = true;
        }
      }

      if (!pickedDiscard) {
        workingHand.push(nextStock.pop());
      }

      // Discard the card that leaves the lowest deadwood
      let bestDrop = workingHand[0];
      let lowestDw = 999;
      workingHand.forEach((c) => {
        const rem = workingHand.filter((x) => x.id !== c.id);
        const ev = analyzeGinHand(rem);
        if (ev.deadwood < lowestDw) {
          lowestDw = ev.deadwood;
          bestDrop = c;
        }
      });

      const finalOppHand = workingHand.filter((c) => c.id !== bestDrop.id);
      nextDiscard.push(bestDrop);

      soundFX.cardSnap();
      setStock(nextStock);
      setDiscardPile(nextDiscard);
      setOppHand(finalOppHand);

      if (lowestDw <= 8) {
        finishMatch("OPP", userHand, finalOppHand);
        return;
      }

      setTurn("USER");
      setPhase("DRAW");
      setStatusText("Your turn: Draw from Stock or Discard Pile");
      soundFX.turnAlert();
    }, 950);

    return () => clearTimeout(timer);
  }, [matching, result, turn, opponent, stock, discardPile, oppHand, userHand, finishMatch]);

  // Check if currently selected discard allows Knock/Gin
  const projectedDeadwood = useMemo(() => {
    if (phase !== "DISCARD" || !selectedId) return userAnalysis.deadwood;
    return analyzeGinHand(userHand.filter((c) => c.id !== selectedId)).deadwood;
  }, [phase, selectedId, userHand, userAnalysis.deadwood]);

  const topDiscard = discardPile[discardPile.length - 1] || null;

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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-3 sm:p-5 gap-4">
        {/* Opponent Area */}
        {opponent && (
          <div className="flex flex-col items-center gap-2">
            <div
              className={`rounded-2xl bg-black/45 border px-4 py-2 flex items-center gap-3 ${
                turn === "OPP" ? "border-amber-400 animate-turn-ring" : "border-white/10"
              }`}
            >
              <div
                className={`h-9 w-9 rounded-full bg-gradient-to-br ${opponent.avatarColor} flex items-center justify-center text-xs font-black text-white`}
              >
                {opponent.initials}
              </div>
              <div>
                <p className="text-xs font-bold text-white">{opponent.name}</p>
                <p className="text-[10px] text-emerald-300">
                  {opponent.city} • {showdown ? `${oppAnalysis.deadwood} deadwood` : "10 cards"}
                </p>
              </div>
            </div>
            <div className="flex items-center -space-x-5">
              {oppHand.map((c) => (
                <PlayingCard key={c.id} card={c} faceDown={!showdown} size="sm" />
              ))}
            </div>
          </div>
        )}

        {/* Center Stock & Discard */}
        <div className="flex items-center justify-center gap-8 py-3">
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase text-slate-200">
              Stock ({stock.length})
            </span>
            <div className={turn === "USER" && phase === "DRAW" ? "ring-2 ring-amber-400 rounded-lg animate-pulse" : ""}>
              <PlayingCard faceDown size="md" onClick={() => handleUserDraw("stock")} />
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase text-slate-200">
              Discard Pile
            </span>
            <div className={turn === "USER" && phase === "DRAW" ? "ring-2 ring-emerald-400 rounded-lg" : ""}>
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

        {/* User Hand + Controls */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between rounded-xl bg-black/45 border border-white/10 px-3.5 py-2 text-xs">
            <span className="font-bold text-white">{playerName} (You)</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                <Sparkles className="h-3.5 w-3.5" />
                Melded: {userAnalysis.meldedIds.size} cards
              </span>
              <span className="text-amber-300 font-black">
                Deadwood: {projectedDeadwood}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-3 sm:-space-x-4 pt-2 pb-1 min-h-[104px]">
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
                    playable
                    onClick={() => {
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
              onClick={toggleSort}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2 text-xs font-bold text-white"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Sort: {sortMode === "suit" ? "Suit" : "Rank"}
            </button>

            <button
              onClick={() => handleUserDiscard(false)}
              disabled={turn !== "USER" || phase !== "DISCARD" || !selectedId}
              className="rounded-xl gk-btn-gold disabled:opacity-40 px-5 py-2 text-xs font-black"
            >
              Discard Card
            </button>

            <button
              onClick={() => handleUserDiscard(true)}
              disabled={
                turn !== "USER" ||
                phase !== "DISCARD" ||
                !selectedId ||
                projectedDeadwood > 10
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-5 py-2 text-xs font-black text-slate-950"
            >
              {projectedDeadwood === 0 ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Call GIN!
                </>
              ) : (
                <>
                  <HandMetal className="h-4 w-4" />
                  Knock ({projectedDeadwood})
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
