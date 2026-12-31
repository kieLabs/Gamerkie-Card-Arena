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
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import {
  createDeckWithJokers,
  shuffleDeck,
  sortHandBySuit,
  evaluateRummyGroups,
  RUMMY_POINTS,
  SUIT_SYMBOLS,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const RUMMY_MODES = [
  {
    id: "points",
    name: "Points Rummy",
    tag: "1 Deal • Fast",
    desc: "Fast single-deal 13-card Rummy with Wild & Printed Jokers.",
    entryCoins: 250,
    prizeCoins: 850,
    opponents: 3,
  },
  {
    id: "pool101",
    name: "101 Pool",
    tag: "Elimination",
    desc: "Multi-deal survival! Stay under 101 points while rivals get eliminated.",
    entryCoins: 400,
    prizeCoins: 1450,
    opponents: 3,
  },
  {
    id: "deals2",
    name: "2 Deals Rummy",
    tag: "Best of 2",
    desc: "Play 2 full deals back-to-back. Lowest combined score wins the pot.",
    entryCoins: 300,
    prizeCoins: 1050,
    opponents: 3,
  },
];

const TURN_SECONDS = 30;

function isAnyJoker(card, wildRank) {
  return !!card?.isPrintedJoker || card?.suit === "joker" || (wildRank && card?.rank === wildRank);
}

function smartAutoGroup(cards, wildRank) {
  const sorted = sortHandBySuit(cards);
  const bySuit = { spades: [], hearts: [], clubs: [], diamonds: [] };
  const jokers = [];

  sorted.forEach((c) => {
    if (isAnyJoker(c, wildRank)) jokers.push(c);
    else if (bySuit[c.suit]) bySuit[c.suit].push(c);
  });

  const groups = Object.values(bySuit).filter((g) => g.length > 0);
  if (jokers.length > 0) groups.push(jokers);
  return groups.length > 0 ? groups : [sorted];
}

// Evaluates opponent hand realistically into sequences & sets
function evaluateOpponentHand(hand, wildRank) {
  const groups = smartAutoGroup(hand, wildRank);
  const res = evaluateRummyGroups(groups, wildRank);
  return res;
}

export default function RummyGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(RUMMY_MODES[0]);
  const [players, setPlayers] = useState([]); // [{ id, name, shortName, initials, avatarColor, isUser, totalPts, eliminated }]
  const [dealNumber, setDealNumber] = useState(1);

  const [stock, setStock] = useState([]);
  const [discardPile, setDiscardPile] = useState([]);
  const [wildCard, setWildCard] = useState(null);
  const [finishCard, setFinishCard] = useState(null);

  const [userGroups, setUserGroups] = useState([]);
  const [oppHands, setOppHands] = useState({}); // { [playerId]: Card[] }
  const [selectedIds, setSelectedIds] = useState([]);

  const [turnIdx, setTurnIdx] = useState(0); // Index inside `players`
  // phase: DRAW | DISCARD | USER_FINISH_REVIEW | OPP_DECLARED_REVIEW | DEAL_SUMMARY
  const [phase, setPhase] = useState("DRAW");
  const [declaringPlayer, setDeclaringPlayer] = useState(null);
  const [dealSummaryRows, setDealSummaryRows] = useState([]);
  const [turnCount, setTurnCount] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [statusText, setStatusText] = useState("Select a Rummy mode to start...");
  const [result, setResult] = useState(null);

  const startDeal = useCallback((tablePlayers, dNum, modeObj) => {
    const doubleDeck = shuffleDeck([
      ...createDeckWithJokers(0),
      ...createDeckWithJokers(1),
    ]);

    // Pick a non-printed-joker card as the Cut Wild Joker
    let wildIdx = doubleDeck.findIndex((c) => !c.isPrintedJoker);
    if (wildIdx < 0) wildIdx = 0;
    const [wild] = doubleDeck.splice(wildIdx, 1);

    const uHand = doubleDeck.splice(0, 13);
    const nextOppHands = {};
    tablePlayers.forEach((p) => {
      if (!p.isUser && !p.eliminated) {
        nextOppHands[p.id] = doubleDeck.splice(0, 13);
      }
    });
    const firstOpen = doubleDeck.pop();

    setStock(doubleDeck);
    setDiscardPile([firstOpen]);
    setWildCard(wild);
    setFinishCard(null);
    setUserGroups(smartAutoGroup(uHand, wild.rank));
    setOppHands(nextOppHands);
    setSelectedIds([]);
    setDealNumber(dNum);
    setTurnIdx(0);
    setPhase("DRAW");
    setDeclaringPlayer(null);
    setDealSummaryRows([]);
    setTurnCount(0);
    setTurnTimer(TURN_SECONDS);
    setStatusText(
      `Deal #${dNum} (${modeObj.name}): Draw from Closed Deck or Open Pile`
    );
    soundFX.cardDeal();
  }, []);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      const tablePlayers = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
          totalPts: 0,
          eliminated: false,
        },
        ...opponents.map((o) => ({
          ...o,
          isUser: false,
          totalPts: 0,
          eliminated: false,
        })),
      ];
      setActiveMode(mode);
      setPlayers(tablePlayers);
      setResult(null);
      setSetupOpen(false);
      startDeal(tablePlayers, 1, mode);
    },
    [deductCoins, playerName, startDeal]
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

  const getNextActivePlayerIdx = useCallback(
    (fromIdx, list = players) => {
      if (!list.length) return 0;
      let idx = (fromIdx + 1) % list.length;
      for (let step = 0; step < list.length; step++) {
        if (!list[idx].eliminated) return idx;
        idx = (idx + 1) % list.length;
      }
      return 0;
    },
    [players]
  );

  const getSafeStock = (currStock, currDiscard) => {
    if (currStock.length > 0) return { nextStock: currStock, nextDiscard: currDiscard };
    if (currDiscard.length <= 1) return { nextStock: [], nextDiscard: currDiscard };
    const top = currDiscard[currDiscard.length - 1];
    const recycled = shuffleDeck(currDiscard.slice(0, -1));
    return { nextStock: recycled, nextDiscard: [top] };
  };

  // ==========================================
  // SETTLE DEAL (Handles Points, 101 Pool & 2 Deals!)
  // ==========================================
  const concludeDeal = useCallback(
    (winnerId, userDealPts, headlineReason) => {
      const dealScores = {};
      const updatedPlayers = players.map((p) => {
        if (p.eliminated) {
          dealScores[p.id] = 0;
          return p;
        }
        let dPts = 0;
        if (p.id === winnerId) {
          dPts = 0;
        } else if (p.isUser) {
          dPts = userDealPts;
        } else {
          const ev = evaluateOpponentHand(oppHands[p.id] || [], wildCard?.rank);
          dPts = Math.max(8, Math.min(80, ev.deadwood || 28));
        }
        dealScores[p.id] = dPts;
        const nextTotal = p.totalPts + dPts;
        const isOut = activeMode.id === "pool101" && nextTotal >= 101;
        return {
          ...p,
          totalPts: nextTotal,
          eliminated: p.eliminated || isOut,
        };
      });

      setPlayers(updatedPlayers);

      const summary = updatedPlayers.map((p) => ({
        id: p.id,
        name: p.name,
        isUser: p.isUser,
        dealPts: dealScores[p.id],
        totalPts: p.totalPts,
        eliminated: p.eliminated,
        wonDeal: p.id === winnerId,
      }));
      setDealSummaryRows(summary);

      const userObj = updatedPlayers[0];
      const survivingOpps = updatedPlayers.slice(1).filter((p) => !p.eliminated);

      // Check Match End Conditions per Mode
      let matchOver = false;
      let userWonMatch = false;
      let matchTitle = headlineReason;
      let matchSubtitle = "";

      if (activeMode.id === "points") {
        matchOver = true;
        userWonMatch = winnerId === "user";
        matchTitle = userWonMatch ? "Valid Rummy Declaration!" : headlineReason;
        matchSubtitle = userWonMatch
          ? "Zero deadwood! You won the Points Rummy table."
          : `You finished with ${userDealPts} points.`;
      } else if (activeMode.id === "pool101") {
        if (userObj.eliminated) {
          matchOver = true;
          userWonMatch = false;
          matchTitle = "Eliminated from 101 Pool";
          matchSubtitle = `Your cumulative score reached ${userObj.totalPts} pts (Limit: 101).`;
        } else if (survivingOpps.length === 0) {
          matchOver = true;
          userWonMatch = true;
          matchTitle = "101 Pool Champion!";
          matchSubtitle = `All rivals crossed 101 pts! Your total: ${userObj.totalPts} pts.`;
        }
      } else if (activeMode.id === "deals2") {
        if (dealNumber >= 2) {
          matchOver = true;
          const sorted = [...updatedPlayers].sort((a, b) => a.totalPts - b.totalPts);
          userWonMatch = sorted[0].isUser;
          matchTitle = userWonMatch
            ? "2-Deals Rummy Champion!"
            : `${sorted[0].name} Won 2-Deals`;
          matchSubtitle = `Lowest 2-Deal Total: ${sorted[0].totalPts} pts (Yours: ${userObj.totalPts} pts).`;
        }
      }

      if (matchOver) {
        if (userWonMatch) {
          soundFX.winFanfare();
          recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
        } else {
          soundFX.loseTone();
          recordMatch({ won: false, coinDelta: 0 });
        }

        const scoreboard = [...updatedPlayers]
          .sort((a, b) => a.totalPts - b.totalPts)
          .map((p) => ({
            name: `${p.name}${p.eliminated ? " (Out)" : ""}`,
            score:
              activeMode.id === "points"
                ? `${dealScores[p.id]} pts`
                : `${p.totalPts} pts`,
            isUser: p.isUser,
          }));

        setResult({
          won: userWonMatch,
          title: matchTitle,
          subtitle: matchSubtitle,
          coinDelta: userWonMatch ? activeMode.prizeCoins : -activeMode.entryCoins,
          scoreboard,
        });
      } else {
        if (winnerId === "user") soundFX.winFanfare();
        else soundFX.chipClick();
        setPhase("DEAL_SUMMARY");
        setStatusText(
          `Deal #${dealNumber} Complete! ${headlineReason} — Tap Next Deal to continue.`
        );
      }
    },
    [players, oppHands, wildCard, activeMode, dealNumber, recordMatch]
  );

  // ==========================================
  // CARD ARRANGE & GROUPING CONTROLS
  // ==========================================
  const toggleSelect = (cardId) => {
    soundFX.cardSnap();
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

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
  // DRAW / DISCARD / FINISH / SUBMIT
  // ==========================================
  const handleUserDraw = useCallback(
    (source) => {
      if (turnIdx !== 0 || phase !== "DRAW" || result) return;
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
      setStatusText("Arrange cards, select 1 card & tap Discard or Finish");
    },
    [turnIdx, phase, result, stock, discardPile]
  );

  const handleUserDiscard = useCallback(
    (explicitId = null) => {
      if (turnIdx !== 0 || phase !== "DISCARD" || result) return;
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
      setTurnIdx(getNextActivePlayerIdx(0));
      setPhase("DRAW");
      setTurnTimer(TURN_SECONDS);
    },
    [turnIdx, phase, result, selectedIds, userGroups, getNextActivePlayerIdx]
  );

  const handleStartFinish = () => {
    if (turnIdx !== 0 || phase !== "DISCARD" || selectedIds.length !== 1 || result) return;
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
    setStatusText("Verify your 13 arranged cards & tap SUBMIT!");
  };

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

  const handleSubmitDeclaration = useCallback(() => {
    if (result) return;
    if (phase === "USER_FINISH_REVIEW") {
      if (evalResult.canDeclare) {
        concludeDeal("user", 0, "You Declared Valid Rummy!");
      } else {
        const fallbackWinner =
          players.find((p) => !p.isUser && !p.eliminated)?.id || "user";
        concludeDeal(fallbackWinner, 80, "Invalid Declaration (80 pts Penalty)");
      }
      return;
    }

    if (phase === "OPP_DECLARED_REVIEW") {
      concludeDeal(
        declaringPlayer?.id || players[1]?.id,
        evalResult.deadwood,
        `${declaringPlayer?.name || "Opponent"} Declared Rummy!`
      );
    }
  }, [result, phase, evalResult, concludeDeal, players, declaringPlayer]);

  const handleDrop = () => {
    if (result || phase === "DEAL_SUMMARY") return;
    const dropPts = turnCount === 0 ? 20 : 40;
    const winner = players.find((p) => !p.isUser && !p.eliminated);
    concludeDeal(
      winner?.id || "user",
      dropPts,
      turnCount === 0 ? "First Drop (20 pts)" : "Middle Drop (40 pts)"
    );
  };

  // ==========================================
  // CLEAN REACT TIMER (Zero Side-Effects Inside setState!)
  // ==========================================
  const isUserClockActive =
    !setupOpen &&
    !result &&
    phase !== "DEAL_SUMMARY" &&
    (turnIdx === 0 || phase === "USER_FINISH_REVIEW" || phase === "OPP_DECLARED_REVIEW");

  useEffect(() => {
    if (!isUserClockActive) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClockActive]);

  useEffect(() => {
    if (!isUserClockActive || turnTimer > 0) return;
    if (phase === "OPP_DECLARED_REVIEW" || phase === "USER_FINISH_REVIEW") {
      handleSubmitDeclaration();
    } else if (phase === "DRAW") {
      handleUserDraw("stock");
    } else if (phase === "DISCARD" && flatUserCards.length > 0) {
      handleUserDiscard(flatUserCards[flatUserCards.length - 1].id);
    }
  }, [
    isUserClockActive,
    turnTimer,
    phase,
    flatUserCards,
    handleSubmitDeclaration,
    handleUserDraw,
    handleUserDiscard,
  ]);

  // ==========================================
  // OPPONENTS SMART TURN LOOP
  // ==========================================
  useEffect(() => {
    if (
      setupOpen ||
      result ||
      turnIdx === 0 ||
      phase === "USER_FINISH_REVIEW" ||
      phase === "OPP_DECLARED_REVIEW" ||
      phase === "DEAL_SUMMARY" ||
      !players[turnIdx]
    ) {
      return;
    }

    const currOpp = players[turnIdx];
    if (currOpp.eliminated) {
      setTurnIdx(getNextActivePlayerIdx(turnIdx));
      return;
    }

    setStatusText(`${currOpp.shortName} is playing...`);

    const timer = setTimeout(() => {
      const hand = [...(oppHands[currOpp.id] || [])];
      const { nextStock, nextDiscard } = getSafeStock(stock, discardPile);
      let updatedStock = [...nextStock];
      let updatedDiscard = [...nextDiscard];
      let drawn = null;

      const topD = updatedDiscard[updatedDiscard.length - 1];
      const wantsOpen =
        topD &&
        (isAnyJoker(topD, wildCard?.rank) ||
          hand.some(
            (c) => c.suit === topD.suit && Math.abs(c.value - topD.value) === 1
          ));

      if (wantsOpen && Math.random() > 0.4) drawn = updatedDiscard.pop();
      else if (updatedStock.length > 0) drawn = updatedStock.pop();
      if (drawn) hand.push(drawn);

      // Discard highest deadwood non-joker card
      let dropIdx = 0;
      let highestPts = -1;
      hand.forEach((c, i) => {
        if (isAnyJoker(c, wildCard?.rank)) return;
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
      setOppHands((prev) => ({ ...prev, [currOpp.id]: hand }));

      const oppEval = evaluateOpponentHand(hand, wildCard?.rank);
      const canOppDeclare =
        oppEval.canDeclare ||
        (turnCount >= 11 && oppEval.deadwood <= 28 && Math.random() < 0.16);

      if (canOppDeclare) {
        soundFX.turnAlert();
        setDeclaringPlayer(currOpp);
        setFinishCard(thrown || null);
        setPhase("OPP_DECLARED_REVIEW");
        setTurnTimer(TURN_SECONDS);
        setStatusText(
          `${currOpp.shortName} DECLARED! Arrange your 13 cards & Submit!`
        );
        return;
      }

      const nextIdx = getNextActivePlayerIdx(turnIdx);
      setTurnIdx(nextIdx);
      if (nextIdx === 0) {
        setPhase("DRAW");
        setTurnTimer(TURN_SECONDS);
        setStatusText("Your Turn: Draw from Closed Deck or Open Pile");
        soundFX.turnAlert();
      }
    }, 850);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    turnIdx,
    phase,
    players,
    oppHands,
    stock,
    discardPile,
    wildCard,
    turnCount,
    getNextActivePlayerIdx,
  ]);

  const topDiscard = discardPile[discardPile.length - 1] || null;
  const isReviewMode =
    phase === "USER_FINISH_REVIEW" || phase === "OPP_DECLARED_REVIEW";
  const oppLeft = players[1] || null;
  const oppTop = players[2] || null;
  const oppRight = players[3] || null;

  const renderOppSeat = (opp, seatIdx, align) =>
    opp ? (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={!isReviewMode && phase !== "DEAL_SUMMARY" && turnIdx === seatIdx}
        folded={opp.eliminated}
        winner={declaringPlayer?.id === opp.id}
        subtitle={
          opp.eliminated
            ? "Eliminated"
            : activeMode.id === "points"
            ? `${oppHands[opp.id]?.length || 13} cards`
            : `${opp.totalPts} pts`
        }
        badgeText={declaringPlayer?.id === opp.id ? "DECLARED ✓" : ""}
        badgeTone="emerald"
      />
    ) : null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${activeMode.name}${activeMode.id !== "points" ? ` • D${dealNumber}` : ""} • ${evalResult.deadwood} pts`}
      result={result}
      onPlayAgain={() => setSetupOpen(true)}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={RUMMY_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <OvalTable
        feltTheme="green"
        topSeat={renderOppSeat(oppTop, 2, "center")}
        leftSeat={renderOppSeat(oppLeft, 1, "left")}
        rightSeat={renderOppSeat(oppRight, 3, "right")}
        center={
          phase === "DEAL_SUMMARY" ? (
            <div className="w-full max-w-sm rounded-2xl bg-black/85 border border-amber-400/60 p-3 text-center animate-deal">
              <h2 className="text-xs sm:text-sm font-black text-amber-300">
                Deal #{dealNumber} Standings ({activeMode.name})
              </h2>
              <div className="mt-2 space-y-1 text-[10px] sm:text-xs">
                {dealSummaryRows.map((row) => (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between rounded-lg px-2 py-1 ${
                      row.isUser
                        ? "bg-amber-500/20 text-amber-200 font-bold"
                        : "bg-white/5 text-slate-200"
                    }`}
                  >
                    <span className="truncate">
                      {row.name} {row.eliminated ? "(OUT)" : row.wonDeal ? "★" : ""}
                    </span>
                    <span className="font-mono shrink-0">
                      +{row.dealPts} (Tot: {row.totalPts})
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => startDeal(players, dealNumber + 1, activeMode)}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-4 py-1.5 text-xs font-black text-white"
              >
                Deal #{dealNumber + 1} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              {/* Deck Row: Wild Joker + Closed + Open + Finish Slot */}
              <div className="flex items-center justify-center gap-2.5 sm:gap-5">
                {wildCard && (
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-[8px] font-black text-amber-300 flex items-center gap-0.5">
                      <Sparkles className="h-2.5 w-2.5" /> {wildCard.rank} JKR
                    </span>
                    <PlayingCard card={wildCard} isWild size="sm" />
                  </div>
                )}

                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] font-bold text-slate-200">
                    Deck ({stock.length})
                  </span>
                  <div
                    className={
                      turnIdx === 0 && phase === "DRAW"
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
                  <span className="text-[8px] font-bold text-slate-200">Open</span>
                  <div
                    className={
                      turnIdx === 0 && phase === "DRAW"
                        ? "ring-2 ring-emerald-400 rounded-md"
                        : ""
                    }
                  >
                    {topDiscard ? (
                      <PlayingCard
                        card={topDiscard}
                        isWild={isAnyJoker(topDiscard, wildCard?.rank)}
                        playable={turnIdx === 0 && phase === "DRAW"}
                        size="sm"
                        animate="animate-play"
                        onClick={() => handleUserDraw("discard")}
                      />
                    ) : (
                      <div className="gk-card-sm rounded-md border border-dashed border-white/25" />
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] font-black text-rose-300">Finish</span>
                  {finishCard ? (
                    <PlayingCard
                      card={finishCard}
                      isWild={isAnyJoker(finishCard, wildCard?.rank)}
                      size="sm"
                      className="ring-2 ring-rose-500"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartFinish}
                      disabled={
                        turnIdx !== 0 || phase !== "DISCARD" || selectedIds.length !== 1
                      }
                      className="gk-card-sm rounded-md border border-dashed border-amber-400/60 bg-black/35 flex flex-col items-center justify-center text-[8px] font-black text-amber-300 disabled:opacity-40"
                    >
                      FINISH
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Review / Submit Banner */}
              {isReviewMode && (
                <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-black/85 border border-amber-400 px-3 py-1.5 text-[10px] sm:text-xs animate-deal">
                  <span className="font-bold text-amber-200">
                    {phase === "USER_FINISH_REVIEW"
                      ? evalResult.canDeclare
                        ? "Valid 0 pts! Submit to Win!"
                        : `Deadwood: ${evalResult.deadwood} pts`
                      : `${declaringPlayer?.shortName} Declared! Submit (${evalResult.deadwood} pts)`}
                  </span>
                  {phase === "USER_FINISH_REVIEW" && (
                    <button
                      onClick={handleCancelFinish}
                      className="inline-flex items-center gap-0.5 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-rose-300"
                    >
                      <XCircle className="h-3 w-3" /> Cancel
                    </button>
                  )}
                  <button
                    onClick={handleSubmitDeclaration}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1 text-[10px] sm:text-xs font-black text-slate-950"
                  >
                    <Send className="h-3 w-3" /> Submit
                  </button>
                </div>
              )}
            </div>
          )
        }
        bottomDock={
          <div className="rounded-2xl bg-black/65 border border-white/10 px-2 py-1.5 flex flex-col gap-1">
            {/* Slim Meld Status + Timer Strip */}
            <div className="flex items-center justify-between gap-2 text-[10px] px-1">
              <div className="flex items-center gap-2.5 truncate">
                <span
                  className={`font-black ${
                    evalResult.pureSeqCount >= 1 ? "text-emerald-400" : "text-amber-300"
                  }`}
                >
                  Pure: {evalResult.pureSeqCount >= 1 ? "✓" : "0/1"}
                </span>
                <span
                  className={`font-black ${
                    evalResult.seqCount >= 2 ? "text-emerald-400" : "text-slate-300"
                  }`}
                >
                  Seq: {evalResult.seqCount}/2
                </span>
                <span className="font-black text-rose-300">
                  Pts: {evalResult.deadwood}
                </span>
                {wildCard && (
                  <span className="hidden sm:inline text-amber-200">
                    Wild: {wildCard.rank} ({SUIT_SYMBOLS[wildCard.suit]})
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeMode.id !== "points" && players[0] && (
                  <span className="text-sky-300 font-bold">
                    Total: {players[0].totalPts}
                  </span>
                )}
                {isUserClockActive && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-2 py-[1px] font-mono font-black ${
                      turnTimer <= 8
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-amber-400/20 text-amber-300"
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" /> {turnTimer}s
                  </span>
                )}
              </div>
            </div>

            {/* Single-Line Horizontal Card Groups (NEVER wraps to 2 rows!) */}
            <div className="flex flex-nowrap items-end overflow-x-auto no-scrollbar gap-2 px-1 pt-2 pb-0.5">
              {evalResult.analyzed.map((grp, gIdx) => (
                <div
                  key={gIdx}
                  className={`shrink-0 flex flex-col items-center gap-0.5 rounded-lg bg-white/[0.04] px-1 py-0.5 border border-white/10 ${
                    gIdx === 0 ? "ml-auto" : ""
                  } ${gIdx === evalResult.analyzed.length - 1 ? "mr-auto" : ""}`}
                >
                  <div className="flex items-center gap-1">
                    <span
                      className={`rounded-full px-1.5 py-[1px] text-[8px] font-black leading-none ${
                        grp.type === "PURE"
                          ? "bg-emerald-500 text-slate-950"
                          : grp.type === "SEQ"
                          ? "bg-sky-400 text-slate-950"
                          : grp.type === "SET"
                          ? "bg-violet-400 text-slate-950"
                          : "bg-black/70 text-rose-300"
                      }`}
                    >
                      {grp.type === "PURE"
                        ? "PURE ✓"
                        : grp.type === "SEQ"
                        ? "SEQ ✓"
                        : grp.type === "SET"
                        ? "SET ✓"
                        : "PTS"}
                    </span>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleAddToGroup(gIdx)}
                        className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1 py-[1px] text-[8px] font-black text-slate-950"
                      >
                        <FolderPlus className="h-2.5 w-2.5" />+
                      </button>
                    )}
                  </div>

                  <div className="flex items-center">
                    {grp.cards.map((card, cIdx) => (
                      <div
                        key={card.id}
                        style={{ marginLeft: cIdx === 0 ? 0 : "var(--c-fan-overlap)" }}
                      >
                        <PlayingCard
                          card={card}
                          size="md"
                          isWild={isAnyJoker(card, wildCard?.rank)}
                          selected={selectedIds.includes(card.id)}
                          playable
                          onClick={() => toggleSelect(card.id)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Compact Single-Line Action Toolbar */}
            <div className="flex items-center justify-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar">
              <button
                onClick={() => handleMoveCard(-1)}
                disabled={selectedIds.length !== 1}
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 px-2 py-1 text-[10px] font-bold text-white"
              >
                <ArrowLeft className="h-3 w-3" />
              </button>
              <button
                onClick={() => handleMoveCard(1)}
                disabled={selectedIds.length !== 1}
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 px-2 py-1 text-[10px] font-bold text-white"
              >
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                onClick={handleCreateGroup}
                disabled={selectedIds.length < 1}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-sky-600 disabled:opacity-30 px-2.5 py-1 text-[10px] font-bold text-white"
              >
                <Layers className="h-3 w-3" /> Group ({selectedIds.length})
              </button>
              <button
                onClick={handleAutoSort}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[10px] font-bold text-white"
              >
                <Shuffle className="h-3 w-3" /> Sort
              </button>

              {!isReviewMode && phase !== "DEAL_SUMMARY" && (
                <>
                  <button
                    onClick={() => handleUserDiscard()}
                    disabled={
                      turnIdx !== 0 || phase !== "DISCARD" || selectedIds.length !== 1
                    }
                    className="shrink-0 rounded-lg gk-btn-gold disabled:opacity-30 px-3 py-1 text-[10px] font-black"
                  >
                    Discard
                  </button>
                  <button
                    onClick={handleStartFinish}
                    disabled={
                      turnIdx !== 0 || phase !== "DISCARD" || selectedIds.length !== 1
                    }
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500 disabled:opacity-30 px-3 py-1 text-[10px] font-black text-slate-950"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Finish
                  </button>
                  <button
                    onClick={handleDrop}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-rose-900/85 hover:bg-rose-700 px-2.5 py-1 text-[10px] font-bold text-rose-100"
                  >
                    <Flag className="h-3 w-3" /> Drop
                  </button>
                </>
              )}
            </div>
          </div>
        }
      />
    </GameShell>
  );
}
