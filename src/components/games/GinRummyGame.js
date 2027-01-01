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
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck, sortHandBySuit } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const GIN_MODES = [
  {
    id: "quick1",
    name: "Quick 1 Hand",
    tag: "1v1 • Fast",
    desc: "Single-hand Gin Rummy duel with authentic Lay-Offs & Undercuts.",
    entryCoins: 200,
    prizeCoins: 380,
    opponents: 1,
    targetScore: 1,
    singleHand: true,
  },
  {
    id: "classic50",
    name: "Classic 50 Pts",
    tag: "Target 50",
    desc: "Multi-hand match! First player to reach 50 points wins the pot.",
    entryCoins: 300,
    prizeCoins: 580,
    opponents: 1,
    targetScore: 50,
    singleHand: false,
  },
  {
    id: "pro100",
    name: "Pro 100 Pts",
    tag: "Target 100",
    desc: "Full championship Gin Rummy to 100 points with +25 Gin & Undercut.",
    entryCoins: 500,
    prizeCoins: 960,
    opponents: 1,
    targetScore: 100,
    singleHand: false,
  },
];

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
    return { melds: [], meldedIds: new Set(), deadwood: 0, deadwoodCards: [] };
  }

  const candidateMelds = [];
  const byRank = {};
  cards.forEach((c) => {
    byRank[c.rank] = byRank[c.rank] || [];
    byRank[c.rank].push(c);
  });
  Object.values(byRank).forEach((grp) => {
    if (grp.length === 3) candidateMelds.push({ type: "set", cards: grp });
    if (grp.length === 4) {
      candidateMelds.push({ type: "set", cards: grp });
      for (let i = 0; i < 4; i++) {
        candidateMelds.push({
          type: "set",
          cards: grp.filter((_, idx) => idx !== i),
        });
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
          if (run.length >= 3) candidateMelds.push({ type: "run", cards: [...run] });
        } else {
          break;
        }
      }
    }
  });

  const totalPts = cards.reduce((sum, c) => sum + GIN_VAL[c.rank], 0);
  let bestSaved = 0;
  let bestIds = new Set();
  let bestMelds = [];

  function search(idx, usedSet, chosenMelds, savedPts) {
    if (savedPts > bestSaved) {
      bestSaved = savedPts;
      bestIds = new Set(usedSet);
      bestMelds = chosenMelds.map((m) => ({ type: m.type, cards: [...m.cards] }));
    }
    for (let i = idx; i < candidateMelds.length; i++) {
      const meld = candidateMelds[i];
      if (meld.cards.some((c) => usedSet.has(c.id))) continue;
      let pts = 0;
      meld.cards.forEach((c) => {
        usedSet.add(c.id);
        pts += GIN_VAL[c.rank];
      });
      chosenMelds.push(meld);
      search(i + 1, usedSet, chosenMelds, savedPts + pts);
      chosenMelds.pop();
      meld.cards.forEach((c) => usedSet.delete(c.id));
    }
  }

  search(0, new Set(), [], 0);
  return {
    melds: bestMelds,
    meldedIds: bestIds,
    deadwood: totalPts - bestSaved,
    deadwoodCards: cards.filter((c) => !bestIds.has(c.id)),
  };
}

function computeLayOffs(knockerMelds, defenderDeadwoodCards) {
  const workingMelds = knockerMelds.map((m) => ({
    type: m.type,
    cards: [...m.cards],
  }));
  let remaining = [...defenderDeadwoodCards];
  const laidOff = [];

  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < remaining.length; i++) {
      const card = remaining[i];
      let matchedMeld = null;

      for (const meld of workingMelds) {
        if (meld.type === "set" && meld.cards.length === 3) {
          if (
            meld.cards[0].rank === card.rank &&
            !meld.cards.some((c) => c.suit === card.suit)
          ) {
            matchedMeld = meld;
            break;
          }
        } else if (meld.type === "run") {
          if (meld.cards[0].suit === card.suit) {
            const orders = meld.cards.map((c) => GIN_RANK_ORDER[c.rank]);
            const minO = Math.min(...orders);
            const maxO = Math.max(...orders);
            const cardO = GIN_RANK_ORDER[card.rank];
            if (cardO === minO - 1 || cardO === maxO + 1) {
              matchedMeld = meld;
              break;
            }
          }
        }
      }

      if (matchedMeld) {
        matchedMeld.cards.push(card);
        laidOff.push(card);
        remaining.splice(i, 1);
        changed = true;
        break;
      }
    }
  }

  const remainingPts = remaining.reduce((sum, c) => sum + GIN_VAL[c.rank], 0);
  return {
    laidOffIds: new Set(laidOff.map((c) => c.id)),
    laidOffCount: laidOff.length,
    remainingDeadwood: remainingPts,
  };
}

function formatGinGroupsForModal(evalObj) {
  const groups = evalObj.melds.map((m) => ({
    type: m.type === "run" ? "PURE" : "SET",
    cards: m.cards,
  }));
  if (evalObj.deadwoodCards.length > 0) {
    groups.push({ type: "INVALID", cards: evalObj.deadwoodCards });
  }
  return groups;
}

export default function GinRummyGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(GIN_MODES[0]);
  const [opponent, setOpponent] = useState(null);
  const [handNumber, setHandNumber] = useState(1);
  const [matchScores, setMatchScores] = useState({ user: 0, opp: 0 });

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
  const [statusText, setStatusText] = useState("Select a Gin Rummy mode...");
  const [result, setResult] = useState(null);

  const sortCards = useCallback((cards, mode) => {
    if (mode === "rank") {
      return [...cards].sort(
        (a, b) => GIN_RANK_ORDER[a.rank] - GIN_RANK_ORDER[b.rank]
      );
    }
    return sortHandBySuit(cards);
  }, []);

  const dealHand = useCallback((hNum, starter = "USER") => {
    const deck = shuffleDeck(createDeck(Date.now() + hNum * 13));
    setStock(deck.slice(21));
    setDiscardPile([deck[20]]);
    setUserHand(sortHandBySuit(deck.slice(0, 10)));
    setOppHand(sortHandBySuit(deck.slice(10, 20)));
    setSelectedId(null);
    setHandNumber(hNum);
    setTurn(starter);
    setPhase("DRAW");
    setTurnTimer(TURN_SECONDS);
    setShowdownData(null);
    setStatusText(
      starter === "USER"
        ? `Hand #${hNum}: Draw from Stock or Discard Pile`
        : `Hand #${hNum}: Opponent draws first...`
    );
    soundFX.cardDeal();
  }, []);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      setActiveMode(mode);
      setOpponent(opponents[0]);
      setMatchScores({ user: 0, opp: 0 });
      setResult(null);
      setSetupOpen(false);
      dealHand(1, "USER");
    },
    [deductCoins, dealHand]
  );

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    const freshOpps = pickLiveOpponents(1);
    handleStartMatch({ mode: activeMode, opponents: freshOpps });
  }, [activeMode, handleStartMatch]);

  const handleSearchTable = useCallback(() => {
    setResult(null);
    setSetupOpen(true);
  }, []);

  const userAnalysis = useMemo(() => analyzeGinHand(userHand), [userHand]);
  const oppAnalysis = useMemo(() => analyzeGinHand(oppHand), [oppHand]);

  const finishWholeMatch = useCallback(
    (sd) => {
      if (result || !sd) return;
      const finalScores = sd.nextScores;
      const userWon = finalScores.user >= finalScores.opp;
      if (userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }

      const showdownHands = [
        {
          id: "user",
          name: playerName,
          isUser: true,
          wonDeal: userWon,
          statusTag: userWon ? "WINNER" : `LOST (DW ${sd.finalUDw})`,
          pointsLabel: `${finalScores.user} pts (DW: ${sd.finalUDw})`,
          groups: formatGinGroupsForModal(userAnalysis),
        },
        {
          id: opponent?.id || "opp",
          name: opponent?.name || "Challenger",
          isUser: false,
          wonDeal: !userWon,
          statusTag: !userWon ? "WINNER" : `LOST (DW ${sd.finalODw})`,
          pointsLabel: `${finalScores.opp} pts (DW: ${sd.finalODw})`,
          groups: formatGinGroupsForModal(oppAnalysis),
        },
      ].sort((a, b) => (a.wonDeal ? -1 : b.wonDeal ? 1 : 0));

      setResult({
        won: userWon,
        title: userWon ? "Gin Rummy Champion!" : `${opponent?.shortName} Won`,
        subtitle: `${sd.headline} — ${sd.detail}`,
        coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
        showdownHands,
      });
    },
    [result, activeMode, opponent, playerName, userAnalysis, oppAnalysis, recordMatch]
  );

  const triggerShowdown = useCallback(
    (knocker, uCards, oCards) => {
      const uEval = analyzeGinHand(uCards);
      const oEval = analyzeGinHand(oCards);

      let uPointsGain = 0;
      let oPointsGain = 0;
      let headline = "";
      let detail = "";
      let laidOffIds = new Set();
      let finalUDw = uEval.deadwood;
      let finalODw = oEval.deadwood;

      if (knocker === "USER") {
        if (uEval.deadwood === 0) {
          uPointsGain = 25 + oEval.deadwood;
          headline = `GIN! +${uPointsGain} pts`;
          detail = `0 deadwood (+25 Gin Bonus) vs ${opponent?.shortName}'s ${oEval.deadwood} pts.`;
        } else {
          const lay = computeLayOffs(uEval.melds, oEval.deadwoodCards);
          laidOffIds = lay.laidOffIds;
          finalODw = lay.remainingDeadwood;
          const layNote =
            lay.laidOffCount > 0 ? ` (${lay.laidOffCount} laid off)` : "";

          if (uEval.deadwood < finalODw) {
            uPointsGain = finalODw - uEval.deadwood;
            headline = `Knock Won! +${uPointsGain} pts`;
            detail = `Your ${uEval.deadwood} beat ${opponent?.shortName}'s ${finalODw}${layNote}.`;
          } else {
            oPointsGain = 25 + (uEval.deadwood - finalODw);
            headline = `Undercut! Opp +${oPointsGain} pts`;
            detail = `${opponent?.shortName} dropped to ${finalODw}${layNote} vs your ${uEval.deadwood}!`;
          }
        }
      } else if (knocker === "OPP") {
        if (oEval.deadwood === 0) {
          oPointsGain = 25 + uEval.deadwood;
          headline = `${opponent?.shortName} Called GIN! (+${oPointsGain})`;
          detail = `0 deadwood vs your ${uEval.deadwood} pts.`;
        } else {
          const lay = computeLayOffs(oEval.melds, uEval.deadwoodCards);
          laidOffIds = lay.laidOffIds;
          finalUDw = lay.remainingDeadwood;
          const layNote =
            lay.laidOffCount > 0 ? ` (${lay.laidOffCount} laid off!)` : "";

          if (oEval.deadwood < finalUDw) {
            oPointsGain = finalUDw - oEval.deadwood;
            headline = `${opponent?.shortName} Knocked (+${oPointsGain})`;
            detail = `${oEval.deadwood} vs your ${finalUDw}${layNote}.`;
          } else {
            uPointsGain = 25 + (oEval.deadwood - finalUDw);
            headline = `UNDERCUT! You +${uPointsGain} pts`;
            detail = `Your ${finalUDw}${layNote} beat ${opponent?.shortName}'s Knock (${oEval.deadwood})!`;
          }
        }
      } else {
        headline = "Stock Exhausted — Hand Draw";
        detail = `You ${uEval.deadwood} DW vs Opp ${oEval.deadwood} DW.`;
        if (activeMode.singleHand) {
          if (uEval.deadwood <= oEval.deadwood) uPointsGain = 10;
          else oPointsGain = 10;
        }
      }

      const nextScores = {
        user: matchScores.user + uPointsGain,
        opp: matchScores.opp + oPointsGain,
      };
      setMatchScores(nextScores);

      const matchDone =
        activeMode.singleHand ||
        nextScores.user >= activeMode.targetScore ||
        nextScores.opp >= activeMode.targetScore;

      if (uPointsGain > oPointsGain) soundFX.winFanfare();
      else soundFX.chipClick();

      setShowdownData({
        headline,
        detail,
        laidOffIds,
        finalUDw,
        finalODw,
        nextScores,
        matchDone,
        winnerSide: uPointsGain >= oPointsGain ? "USER" : "OPP",
      });
      setStatusText(`Showdown: ${headline}`);
    },
    [opponent, matchScores, activeMode]
  );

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
    [
      turn,
      phase,
      showdownData,
      result,
      stock,
      discardPile,
      userHand,
      oppHand,
      sortCards,
      sortMode,
      triggerShowdown,
    ]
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
          setStatusText(`Deadwood is ${check.deadwood} (must be ≤ 10 to Knock).`);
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

  const isUserClock = !setupOpen && !result && !showdownData && turn === "USER";
  useEffect(() => {
    if (!isUserClock) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClock]);

  useEffect(() => {
    if (!isUserClock || turnTimer > 0) return;
    if (phase === "DRAW") handleUserDraw("stock");
    else if (userHand.length > 0)
      handleUserDiscard(false, userHand[userHand.length - 1].id);
  }, [isUserClock, turnTimer, phase, userHand, handleUserDraw, handleUserDiscard]);

  useEffect(() => {
    if (setupOpen || result || showdownData || turn !== "OPP" || !opponent) return;

    const timer = setTimeout(() => {
      if (stock.length <= 2) {
        triggerShowdown("DRAW", userHand, oppHand);
        return;
      }
      const topD = discardPile[discardPile.length - 1];
      const currEval = analyzeGinHand(oppHand);
      let nextStock = [...stock];
      let nextDiscard = [...discardPile];
      let working = [...oppHand];

      let tookDiscard = false;
      if (topD) {
        const test = [...oppHand, topD];
        let bestAfter = 999;
        test.forEach((drop) => {
          if (drop.id === topD.id) return;
          const ev = analyzeGinHand(test.filter((c) => c.id !== drop.id));
          if (ev.deadwood < bestAfter) bestAfter = ev.deadwood;
        });
        if (bestAfter <= currEval.deadwood - 3) {
          working.push(nextDiscard.pop());
          tookDiscard = true;
        }
      }
      if (!tookDiscard) working.push(nextStock.pop());

      let bestDrop = working[0];
      let lowestDw = 999;
      working.forEach((c) => {
        const ev = analyzeGinHand(working.filter((x) => x.id !== c.id));
        if (ev.deadwood < lowestDw) {
          lowestDw = ev.deadwood;
          bestDrop = c;
        }
      });

      const finalOpp = sortHandBySuit(working.filter((c) => c.id !== bestDrop.id));
      nextDiscard.push(bestDrop);

      soundFX.cardSnap();
      setStock(nextStock);
      setDiscardPile(nextDiscard);
      setOppHand(finalOpp);

      if (lowestDw <= 8) {
        triggerShowdown("OPP", userHand, finalOpp);
        return;
      }

      setTurn("USER");
      setPhase("DRAW");
      setTurnTimer(TURN_SECONDS);
      setStatusText("Your Turn: Draw from Stock or Discard Pile");
      soundFX.turnAlert();
    }, 850);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    showdownData,
    turn,
    opponent,
    stock,
    discardPile,
    oppHand,
    userHand,
    triggerShowdown,
  ]);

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
      roundLabel={
        activeMode.singleHand
          ? `DW: ${projectedDeadwood}`
          : `You ${matchScores.user} - ${matchScores.opp} Opp`
      }
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={GIN_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <OvalTable
        feltTheme="green"
        topSeat={
          opponent ? (
            <PlayerSeatBadge
              player={opponent}
              active={!isShowdown && turn === "OPP"}
              winner={isShowdown && showdownData.winnerSide === "OPP"}
              subtitle={
                activeMode.singleHand
                  ? isShowdown
                    ? `DW: ${showdownData.finalODw} pts`
                    : `${oppHand.length} cards`
                  : `Score: ${matchScores.opp}/${activeMode.targetScore}`
              }
              badgeText={
                isShowdown ? `DW: ${showdownData.finalODw}` : `${opponent.city}`
              }
              badgeTone={isShowdown ? "amber" : "sky"}
              cardsSlot={
                <div className="flex items-center -space-x-2.5 pt-0.5">
                  {oppHand.map((c) => {
                    const isMeld = isShowdown && oppAnalysis.meldedIds.has(c.id);
                    const isLaid = isShowdown && showdownData.laidOffIds?.has(c.id);
                    return (
                      <PlayingCard
                        key={c.id}
                        card={c}
                        faceDown={!isShowdown}
                        size="xs"
                        highlight={isMeld || isLaid}
                        animate={isShowdown ? "animate-deal" : ""}
                      />
                    );
                  })}
                </div>
              }
            />
          ) : null
        }
        center={
          showdownData ? (
            <div className="rounded-2xl bg-black/88 border-2 border-amber-400 px-4 py-2 text-center space-y-1.5 animate-deal max-w-sm">
              <p className="text-xs sm:text-sm font-black text-amber-300">
                {showdownData.headline}
              </p>
              <p className="text-[10px] sm:text-xs text-slate-200">
                {showdownData.detail}
              </p>
              {!activeMode.singleHand && (
                <p className="text-[10px] font-bold text-emerald-300">
                  Match: You {showdownData.nextScores.user} —{" "}
                  {showdownData.nextScores.opp} {opponent?.shortName}
                </p>
              )}
              {showdownData.matchDone ? (
                <button
                  onClick={() => finishWholeMatch(showdownData)}
                  className="inline-flex items-center gap-1 rounded-xl gk-btn-gold px-4 py-1 text-xs font-black"
                >
                  Showdown Result <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  onClick={() =>
                    dealHand(
                      handNumber + 1,
                      showdownData.winnerSide === "USER" ? "USER" : "OPP"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl gk-btn-primary px-4 py-1 text-xs font-black text-white"
                >
                  Next Hand (#{handNumber + 1}){" "}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-6">
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-bold text-slate-200">
                  Stock ({stock.length})
                </span>
                <div
                  className={
                    turn === "USER" && phase === "DRAW"
                      ? "ring-2 ring-amber-400 rounded-md animate-pulse"
                      : ""
                  }
                >
                  <PlayingCard
                    faceDown
                    size="sm"
                    onClick={() => handleUserDraw("stock")}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-bold text-slate-200">
                  Discard
                </span>
                <div
                  className={
                    turn === "USER" && phase === "DRAW"
                      ? "ring-2 ring-emerald-400 rounded-md"
                      : ""
                  }
                >
                  {topDiscard ? (
                    <PlayingCard
                      card={topDiscard}
                      size="sm"
                      playable={turn === "USER" && phase === "DRAW"}
                      animate="animate-play"
                      onClick={() => handleUserDraw("discard")}
                    />
                  ) : (
                    <div className="gk-card-sm rounded-md border border-dashed border-white/25" />
                  )}
                </div>
              </div>
            </div>
          )
        }
        bottomDock={
          <div className="rounded-2xl bg-black/70 border border-white/15 px-2 py-1.5 flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] sm:text-xs px-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">{playerName}</span>
                {!activeMode.singleHand && (
                  <span className="text-sky-300 font-bold">
                    {matchScores.user}/{activeMode.targetScore}
                  </span>
                )}
                <span className="inline-flex items-center gap-0.5 text-emerald-300 font-bold">
                  <Sparkles className="h-3 w-3" /> Meld: {userAnalysis.meldedIds.size}
                </span>
                <span className="text-amber-300 font-black">
                  DW: {isShowdown ? showdownData.finalUDw : projectedDeadwood}
                </span>
                {isUserClock && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-[1px] text-[9px] font-mono font-black ${
                      turnTimer <= 6
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-amber-400/20 text-amber-300"
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" /> {turnTimer}s
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    const nextMode = sortMode === "suit" ? "rank" : "suit";
                    setSortMode(nextMode);
                    setUserHand((prev) => sortCards(prev, nextMode));
                    soundFX.cardDeal();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-[10px] font-bold text-white"
                >
                  <Shuffle className="h-3 w-3" />{" "}
                  {sortMode === "suit" ? "Suit" : "Rank"}
                </button>
                <button
                  onClick={() => handleUserDiscard(false)}
                  disabled={
                    isShowdown ||
                    turn !== "USER" ||
                    phase !== "DISCARD" ||
                    !selectedId
                  }
                  className="rounded-lg gk-btn-gold disabled:opacity-30 px-2.5 py-1 text-[10px] font-black"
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
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 px-2.5 py-1 text-[10px] font-black text-slate-950"
                >
                  {projectedDeadwood === 0 ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> GIN!
                    </>
                  ) : (
                    <>
                      <HandMetal className="h-3 w-3" /> Knock ({projectedDeadwood})
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="gk-hand-row">
              {userHand.map((card) => {
                const isMelded = userAnalysis.meldedIds.has(card.id);
                const isLaidOff =
                  isShowdown && showdownData.laidOffIds?.has(card.id);
                return (
                  <div key={card.id} className="relative shrink-0">
                    {(isMelded || isLaidOff) && (
                      <span
                        className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 rounded px-1 text-[7px] font-black ${
                          isLaidOff
                            ? "bg-sky-400 text-slate-950"
                            : "bg-emerald-500 text-slate-950"
                        }`}
                      >
                        {isLaidOff ? "LAY" : "MELD"}
                      </span>
                    )}
                    <PlayingCard
                      card={card}
                      size="md"
                      selected={selectedId === card.id}
                      highlight={isMelded || isLaidOff}
                      playable={!isShowdown}
                      onClick={() => {
                        if (isShowdown) return;
                        soundFX.cardSnap();
                        setSelectedId((prev) =>
                          prev === card.id ? null : card.id
                        );
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        }
      />
    </GameShell>
  );
}
