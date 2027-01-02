"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRightCircle,
  Award,
  Clock,
  Coins,
  Sparkles,
  Trophy,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import HandRankingModal from "@/components/HandRankingModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  evaluatePokerBestHand,
  evaluatePreFlopStrength,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const POKER_MODES = [
  {
    id: "holdem",
    name: "Texas Hold'em",
    tag: "4-Max • 20/40",
    desc: "2 private cards + 5 community cards. Classic No-Limit Hold'em.",
    entryCoins: 500,
    prizeCoins: 2000,
    opponents: 3,
    sb: 20,
    bb: 40,
    startChips: 2000,
  },
  {
    id: "omaha",
    name: "Pot-Limit Omaha",
    tag: "4 Cards • 2+3",
    desc: "4 hole cards! Must combine exactly 2 hole cards + 3 board cards.",
    entryCoins: 600,
    prizeCoins: 2400,
    opponents: 3,
    sb: 25,
    bb: 50,
    startChips: 2500,
  },
  {
    id: "turbo",
    name: "Turbo 3-Max",
    tag: "Fast • 40/80",
    desc: "High-action 3-player table with fast blinds and big pots.",
    entryCoins: 400,
    prizeCoins: 1200,
    opponents: 2,
    sb: 40,
    bb: 80,
    startChips: 1600,
  },
];

const TURN_SECONDS = 20;

function evaluateOmahaBest(holeCards, boardCards) {
  if (boardCards.length < 3 || holeCards.length < 2) {
    return { rank: 0, score: 0, label: "High Card" };
  }
  let best = { rank: 0, score: -1, label: "High Card" };
  for (let i = 0; i < holeCards.length; i++) {
    for (let j = i + 1; j < holeCards.length; j++) {
      for (let a = 0; a < boardCards.length; a++) {
        for (let b = a + 1; b < boardCards.length; b++) {
          for (let c = b + 1; c < boardCards.length; c++) {
            const res = evaluatePokerBestHand([
              holeCards[i],
              holeCards[j],
              boardCards[a],
              boardCards[b],
              boardCards[c],
            ]);
            if (res.score > best.score) best = res;
          }
        }
      }
    }
  }
  return best;
}

export default function PokerGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [showHandRanks, setShowHandRanks] = useState(false);
  const [activeMode, setActiveMode] = useState(POKER_MODES[0]);
  const [seats, setSeats] = useState([]);
  const [dealerIdx, setDealerIdx] = useState(0);
  const [deck, setDeck] = useState([]);
  const [community, setCommunity] = useState([]);
  const [street, setStreet] = useState("PREFLOP");
  const [pot, setPot] = useState(0);
  const [currentBet, setCurrentBet] = useState(40);
  const [raiseAmount, setRaiseAmount] = useState(80);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [handNumber, setHandNumber] = useState(1);
  const [handBanner, setHandBanner] = useState(null);
  const [pendingFinal, setPendingFinal] = useState(null);
  const [statusText, setStatusText] = useState("Choose a Poker mode to join...");
  const [result, setResult] = useState(null);

  const nextAliveIdx = (arr, from) => {
    let idx = (from + 1) % arr.length;
    for (let step = 0; step < arr.length; step++) {
      if (arr[idx].chips > 0) return idx;
      idx = (idx + 1) % arr.length;
    }
    return 0;
  };

  const dealNewHand = useCallback((existingSeats, nextHandNo, modeObj, nextDealer) => {
    const freshDeck = shuffleDeck(createDeck(nextHandNo * 17));
    const holeCount = modeObj.id === "omaha" ? 4 : 2;
    const aliveCount = existingSeats.filter((s) => s.chips > 0).length;

    const sbIdx = nextAliveIdx(existingSeats, nextDealer);
    const bbIdx = aliveCount > 2 ? nextAliveIdx(existingSeats, sbIdx) : nextDealer;

    const updatedSeats = existingSeats.map((s, idx) => {
      if (s.chips <= 0) {
        return {
          ...s,
          hand: [],
          bet: 0,
          folded: true,
          allIn: false,
          acted: true,
          evalLabel: "",
          lastAction: "Out",
        };
      }
      const hand = freshDeck.splice(0, holeCount);
      let blind = 0;
      let tag = "";
      if (idx === sbIdx) {
        blind = Math.min(s.chips, modeObj.sb);
        tag = `SB ${blind}`;
      } else if (idx === bbIdx) {
        blind = Math.min(s.chips, modeObj.bb);
        tag = `BB ${blind}`;
      }
      return {
        ...s,
        hand,
        chips: s.chips - blind,
        bet: blind,
        folded: false,
        allIn: s.chips - blind === 0,
        acted: false,
        evalLabel: "",
        lastAction: tag,
      };
    });

    const firstActor = nextAliveIdx(updatedSeats, bbIdx);
    const startingPot = updatedSeats.reduce((sum, s) => sum + s.bet, 0);

    setDealerIdx(nextDealer);
    setDeck(freshDeck);
    setSeats(updatedSeats);
    setCommunity([]);
    setStreet("PREFLOP");
    setPot(startingPot);
    setCurrentBet(modeObj.bb);
    setRaiseAmount(modeObj.bb * 2);
    setHandNumber(nextHandNo);
    setHandBanner(null);
    setPendingFinal(null);
    setTurnIndex(firstActor);
    setTurnTimer(TURN_SECONDS);
    setStatusText(
      firstActor === 0
        ? "Pre-Flop: Your turn to Call, Raise, or Fold"
        : `Pre-Flop: ${updatedSeats[firstActor]?.shortName} to act...`
    );
    soundFX.cardDeal();
  }, []);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      const initialSeats = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          chips: mode.startChips,
          isUser: true,
        },
        ...opponents.map((o) => ({
          ...o,
          chips: mode.startChips,
          isUser: false,
        })),
      ];
      setActiveMode(mode);
      setResult(null);
      setSetupOpen(false);
      dealNewHand(initialSeats, 1, mode, 0);
    },
    [deductCoins, playerName, dealNewHand]
  );

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    const freshOpps = pickLiveOpponents(activeMode.opponents || 3);
    handleStartMatch({ mode: activeMode, opponents: freshOpps });
  }, [activeMode, handleStartMatch]);

  const handleSearchTable = useCallback(() => {
    setResult(null);
    setSetupOpen(true);
  }, []);

  const evaluateSeat = useCallback(
    (seat, board) => {
      if (activeMode.id === "omaha") return evaluateOmahaBest(seat.hand, board);
      return evaluatePokerBestHand([...seat.hand, ...board]);
    },
    [activeMode.id]
  );

  const userBestHand = useMemo(() => {
    const u = seats[0];
    if (!u || !u.hand?.length) return "";
    if (community.length < 3) {
      const str = evaluatePreFlopStrength(u.hand);
      if (str >= 75) return "Premium Hand";
      if (str >= 55) return "Strong Hand";
      return "Pre-Flop";
    }
    return evaluateSeat(u, community).label;
  }, [seats, community, evaluateSeat]);

  const concludeHand = useCallback(
    (currSeats, currBoard, currPot) => {
      const contenders = currSeats.filter((s) => !s.folded);
      let maxScore = -1;
      const evalMap = {};

      const evaluatedSeats = currSeats.map((s) => {
        if (s.folded) return { ...s, evalLabel: "Folded" };
        if (contenders.length === 1) {
          evalMap[s.id] = { score: 1, label: "Won by Fold" };
          maxScore = 1;
          return { ...s, evalLabel: "Uncontested" };
        }
        const ev = evaluateSeat(s, currBoard);
        evalMap[s.id] = ev;
        if (ev.score > maxScore) maxScore = ev.score;
        return { ...s, evalLabel: ev.label };
      });

      const winners = evaluatedSeats.filter(
        (s) => !s.folded && evalMap[s.id]?.score === maxScore
      );
      const winnerIds = new Set(winners.map((w) => w.id));
      const share = Math.floor(currPot / Math.max(1, winners.length));
      const remainder = currPot - share * winners.length;

      const finalSeats = evaluatedSeats.map((s) => {
        if (!winnerIds.has(s.id)) return s;
        const extra = s.id === winners[0].id ? remainder : 0;
        return { ...s, chips: s.chips + share + extra };
      });

      const bestLabel = evalMap[winners[0].id]?.label || "Winner";
      const userWonPot = winnerIds.has("user");

      setSeats(finalSeats);
      setCommunity(currBoard);
      setStreet("SHOWDOWN");
      if (userWonPot) soundFX.winFanfare();
      else soundFX.chipClick();

      const winnerText =
        winners.length > 1
          ? `Split Pot: ${winners
              .map((w) => (w.isUser ? "You" : w.shortName))
              .join(" & ")}`
          : winners[0].isUser
          ? "You"
          : winners[0].shortName;

      setHandBanner({
        winnerIds,
        headline: `${winnerText} won ${currPot} (${bestLabel})`,
      });

      const userChips = finalSeats[0].chips;
      const aliveOpps = finalSeats.slice(1).filter((s) => s.chips > 0);

      if (userChips <= 0 || aliveOpps.length === 0) {
        const userWonMatch = aliveOpps.length === 0;
        setPendingFinal({
          won: userWonMatch,
          title: userWonMatch ? "Poker Table Champion!" : "Out of Chips",
          subtitle: userWonMatch
            ? `Eliminated all challengers (${bestLabel})!`
            : `${winnerText} took the final pot (${bestLabel}).`,
          coinDelta: userWonMatch ? activeMode.prizeCoins : -activeMode.entryCoins,
          scoreboard: [...finalSeats]
            .sort((a, b) => b.chips - a.chips)
            .map((s) => ({
              name: s.name,
              score: `${s.chips} chips`,
              isUser: s.isUser,
            })),
        });
        setStatusText("Final Showdown! Inspect all revealed hands...");
        return;
      }

      setStatusText(`${winnerText} won ${currPot} chips (${bestLabel})`);
    },
    [evaluateSeat, activeMode]
  );

  useEffect(() => {
    if (!pendingFinal || result) return;
    const t = setTimeout(() => {
      recordMatch({
        won: pendingFinal.won,
        coinDelta: pendingFinal.won ? pendingFinal.coinDelta : 0,
      });
      setResult(pendingFinal);
    }, 3400);
    return () => clearTimeout(t);
  }, [pendingFinal, result, recordMatch]);

  const advanceAfterAction = useCallback(
    (updatedSeats, nextPot, nextBet, actorIdx) => {
      const activeContenders = updatedSeats.filter((s) => !s.folded);
      if (activeContenders.length === 1) {
        concludeHand(updatedSeats, community, nextPot);
        return;
      }

      const needsAction = updatedSeats.filter(
        (s) => !s.folded && !s.allIn && (!s.acted || s.bet < nextBet)
      );

      if (needsAction.length === 0) {
        const dCopy = [...deck];
        let nextBoard = [...community];
        let nextStreet = street;

        if (street === "PREFLOP") {
          nextBoard = [...nextBoard, ...dCopy.splice(0, 3)];
          nextStreet = "FLOP";
        } else if (street === "FLOP") {
          nextBoard = [...nextBoard, ...dCopy.splice(0, 1)];
          nextStreet = "TURN";
        } else if (street === "TURN") {
          nextBoard = [...nextBoard, ...dCopy.splice(0, 1)];
          nextStreet = "RIVER";
        } else {
          concludeHand(updatedSeats, nextBoard, nextPot);
          return;
        }

        const resetSeats = updatedSeats.map((s) => ({
          ...s,
          bet: 0,
          acted: false,
          lastAction: s.folded ? "Fold" : s.allIn ? "All-In" : "",
        }));

        setDeck(dCopy);
        setCommunity(nextBoard);
        setStreet(nextStreet);
        setCurrentBet(0);
        setRaiseAmount(activeMode.bb * 2);
        setSeats(resetSeats);
        soundFX.cardDeal();

        const canBet = resetSeats.filter((s) => !s.folded && !s.allIn);
        if (canBet.length <= 1) {
          const remainingNeeded = 5 - nextBoard.length;
          const fullBoard = [...nextBoard, ...dCopy.splice(0, remainingNeeded)];
          concludeHand(resetSeats, fullBoard, nextPot);
          return;
        }

        let firstActor = (dealerIdx + 1) % resetSeats.length;
        while (resetSeats[firstActor].folded || resetSeats[firstActor].allIn) {
          firstActor = (firstActor + 1) % resetSeats.length;
        }

        setTurnIndex(firstActor);
        setTurnTimer(TURN_SECONDS);
        setStatusText(
          firstActor === 0
            ? `${nextStreet}: Your turn`
            : `${nextStreet}: ${resetSeats[firstActor].shortName} to act...`
        );
        return;
      }

      let nextIdx = (actorIdx + 1) % updatedSeats.length;
      while (updatedSeats[nextIdx].folded || updatedSeats[nextIdx].allIn) {
        nextIdx = (nextIdx + 1) % updatedSeats.length;
      }

      setSeats(updatedSeats);
      setPot(nextPot);
      setCurrentBet(nextBet);
      setTurnIndex(nextIdx);
      setTurnTimer(TURN_SECONDS);
      if (nextIdx === 0) {
        soundFX.turnAlert();
        setStatusText("Your turn to act");
      } else {
        setStatusText(`${updatedSeats[nextIdx].shortName} is thinking...`);
      }
    },
    [community, concludeHand, deck, street, dealerIdx, activeMode.bb]
  );

  const performAction = useCallback(
    (seatIdx, type, customRaise = activeMode.bb * 2) => {
      const curr = seats[seatIdx];
      if (!curr || curr.folded || curr.allIn) return;

      let nextPot = pot;
      let nextBet = currentBet;
      const toCall = Math.max(0, currentBet - curr.bet);

      const updatedSeats = seats.map((s, idx) => {
        if (idx !== seatIdx) return s;
        if (type === "FOLD") {
          soundFX.cardSnap();
          return { ...s, folded: true, acted: true, lastAction: "Fold" };
        }
        if (type === "CALL") {
          const pay = Math.min(s.chips, toCall);
          nextPot += pay;
          soundFX.chipClick();
          return {
            ...s,
            chips: s.chips - pay,
            bet: s.bet + pay,
            allIn: s.chips - pay === 0,
            acted: true,
            lastAction:
              pay === 0
                ? "Check"
                : s.chips - pay === 0
                ? "All-In"
                : `Call ${pay}`,
          };
        }
        if (type === "RAISE") {
          const addAmt = toCall + Math.max(activeMode.bb, customRaise);
          const pay = Math.min(s.chips, addAmt);
          nextPot += pay;
          const newSeatBet = s.bet + pay;
          if (newSeatBet > nextBet) nextBet = newSeatBet;
          soundFX.chipClick();
          return {
            ...s,
            chips: s.chips - pay,
            bet: newSeatBet,
            allIn: s.chips - pay === 0,
            acted: true,
            lastAction: s.chips - pay === 0 ? "All-In" : `Raise ${newSeatBet}`,
          };
        }
        if (type === "ALLIN") {
          const pay = s.chips;
          nextPot += pay;
          const newSeatBet = s.bet + pay;
          if (newSeatBet > nextBet) nextBet = newSeatBet;
          soundFX.chipClick();
          return {
            ...s,
            chips: 0,
            bet: newSeatBet,
            allIn: true,
            acted: true,
            lastAction: "All-In",
          };
        }
        return s;
      });

      const finalSeats =
        nextBet > currentBet
          ? updatedSeats.map((s, idx) =>
              idx === seatIdx || s.folded || s.allIn
                ? s
                : { ...s, acted: false }
            )
          : updatedSeats;

      advanceAfterAction(finalSeats, nextPot, nextBet, seatIdx);
    },
    [seats, pot, currentBet, activeMode.bb, advanceAfterAction]
  );

  const isUserTurn =
    !setupOpen &&
    !result &&
    street !== "SHOWDOWN" &&
    turnIndex === 0 &&
    !!seats[0] &&
    !seats[0].folded &&
    !seats[0].allIn;

  useEffect(() => {
    if (!isUserTurn) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserTurn]);

  useEffect(() => {
    if (!isUserTurn || turnTimer > 0) return;
    const toCall = Math.max(0, currentBet - (seats[0]?.bet || 0));
    performAction(0, toCall === 0 ? "CALL" : "FOLD");
  }, [isUserTurn, turnTimer, currentBet, seats, performAction]);

  useEffect(() => {
    if (
      setupOpen ||
      result ||
      street === "SHOWDOWN" ||
      turnIndex === 0 ||
      !seats[turnIndex]
    ) {
      return;
    }

    const actor = seats[turnIndex];
    const timer = setTimeout(() => {
      const toCall = Math.max(0, currentBet - actor.bet);
      const roll = Math.random();

      if (street === "PREFLOP") {
        const pf = evaluatePreFlopStrength(actor.hand);
        if (toCall === 0) {
          if (pf >= 68 && actor.chips > activeMode.bb * 2 && roll > 0.35) {
            performAction(turnIndex, "RAISE", activeMode.bb * 2);
          } else {
            performAction(turnIndex, "CALL");
          }
        } else if (toCall > actor.chips * 0.45 && pf < 55) {
          performAction(turnIndex, "FOLD");
        } else if (pf < 38 && toCall > activeMode.bb && roll > 0.35) {
          performAction(turnIndex, "FOLD");
        } else if (
          pf >= 76 &&
          actor.chips > toCall + activeMode.bb * 2 &&
          roll > 0.45
        ) {
          performAction(turnIndex, "RAISE", activeMode.bb * 2);
        } else {
          performAction(turnIndex, "CALL");
        }
        return;
      }

      const ev = evaluateSeat(actor, community);
      if (toCall === 0) {
        if (ev.rank >= 2 && actor.chips > activeMode.bb * 2 && roll > 0.35) {
          performAction(turnIndex, "RAISE", Math.min(pot, activeMode.bb * 3));
        } else if (
          ev.rank === 1 &&
          roll > 0.72 &&
          actor.chips > activeMode.bb * 2
        ) {
          performAction(turnIndex, "RAISE", activeMode.bb * 2);
        } else {
          performAction(turnIndex, "CALL");
        }
      } else if (ev.rank === 0 && toCall > activeMode.bb * 2 && roll > 0.25) {
        performAction(turnIndex, "FOLD");
      } else if (
        ev.rank >= 3 &&
        actor.chips > toCall + activeMode.bb * 2 &&
        roll > 0.4
      ) {
        performAction(turnIndex, "RAISE", Math.min(pot, activeMode.bb * 4));
      } else {
        performAction(turnIndex, "CALL");
      }
    }, 820);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    street,
    turnIndex,
    seats,
    currentBet,
    community,
    pot,
    activeMode.bb,
    evaluateSeat,
    performAction,
  ]);

  const userSeat = seats[0];
  const userToCall = userSeat ? Math.max(0, currentBet - userSeat.bet) : 0;
  const maxUserRaise = userSeat
    ? Math.max(activeMode.bb, userSeat.chips - userToCall)
    : activeMode.bb;
  const clampedRaise = Math.min(
    maxUserRaise,
    Math.max(activeMode.bb, raiseAmount)
  );

  const renderOppSeat = (opp, seatIdx, align) => {
    if (!opp) return null;
    const revealCards = street === "SHOWDOWN" && !opp.folded;
    const isWinner = street === "SHOWDOWN" && handBanner?.winnerIds?.has(opp.id);
    return (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={turnIndex === seatIdx && street !== "SHOWDOWN"}
        folded={opp.folded}
        winner={isWinner}
        isDealer={dealerIdx === seatIdx}
        subtitle={`${opp.chips} chips`}
        badgeText={revealCards && opp.evalLabel ? opp.evalLabel : opp.lastAction}
        badgeTone={revealCards ? "amber" : opp.folded ? "rose" : "emerald"}
        cardsSlot={
          opp.hand?.length > 0 ? (
            <div className="flex items-center -space-x-2">
              {opp.hand.map((c) => (
                <PlayingCard
                  key={c.id}
                  card={c}
                  faceDown={!revealCards}
                  size="xs"
                  animate={revealCards ? "animate-deal" : ""}
                />
              ))}
            </div>
          ) : null
        }
      />
    );
  };

  const isThreeMax = seats.length === 3;
  const leftSeatNode = renderOppSeat(seats[1], 1, "left");
  const topSeatNode = isThreeMax ? null : renderOppSeat(seats[2], 2, "center");
  const rightSeatNode = renderOppSeat(
    isThreeMax ? seats[2] : seats[3],
    isThreeMax ? 2 : 3,
    "right"
  );

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`#${handNumber} • ${activeMode.name}`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
      headerExtra={
        <button
          onClick={() => {
            soundFX.chipClick();
            setShowHandRanks(true);
          }}
          title="Poker Hand Rankings"
          className="h-7 px-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/50 text-amber-200 inline-flex items-center gap-1 text-[9px] font-black transition"
        >
          <Award className="h-3 w-3 text-amber-300" />
          <span className="hidden sm:inline">Hand Ranking</span>
        </button>
      }
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={POKER_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <HandRankingModal
        open={showHandRanks}
        onClose={() => setShowHandRanks(false)}
      />

      <OvalTable
        feltTheme="green"
        topSeat={topSeatNode}
        leftSeat={leftSeatNode}
        rightSeat={rightSeatNode}
        center={
          <div className="flex flex-col items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/70 border border-amber-400/60 px-3 py-0.5 text-[11px] sm:text-xs font-black text-amber-300 shadow">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span>POT {pot}</span>
              <span className="rounded bg-rose-600/35 px-1.5 py-[1px] text-[9px] text-rose-200">
                {street}
              </span>
            </div>

            <div className="flex items-center justify-center gap-1 sm:gap-2">
              {Array.from({ length: 5 }).map((_, i) =>
                community[i] ? (
                  <PlayingCard
                    key={community[i].id}
                    card={community[i]}
                    size="sm"
                    animate="animate-deal"
                  />
                ) : (
                  <div
                    key={i}
                    className="gk-card-sm rounded-[6px] border border-dashed border-white/20 bg-black/20"
                  />
                )
              )}
            </div>

            {handBanner && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-black/88 border border-amber-400 px-3 py-1 animate-deal">
                <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-black text-amber-200">
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  {handBanner.headline}
                </span>
                {pendingFinal ? (
                  <button
                    onClick={() => {
                      recordMatch({
                        won: pendingFinal.won,
                        coinDelta: pendingFinal.won ? pendingFinal.coinDelta : 0,
                      });
                      setResult(pendingFinal);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg gk-btn-gold px-2.5 py-1 text-[10px] font-black"
                  >
                    Result <ArrowRightCircle className="h-3 w-3" />
                  </button>
                ) : (
                  <button
                    onClick={() =>
                      dealNewHand(
                        seats,
                        handNumber + 1,
                        activeMode,
                        nextAliveIdx(seats, dealerIdx)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg gk-btn-primary px-2.5 py-1 text-[10px] font-black text-white"
                  >
                    Next Hand <ArrowRightCircle className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        }
        bottomDock={
          userSeat ? (
            <div
              className={`rounded-2xl bg-black/72 border px-2.5 py-1.5 grid grid-cols-1 sm:grid-cols-3 items-center gap-1.5 ${
                street === "SHOWDOWN" && handBanner?.winnerIds?.has("user")
                  ? "border-amber-400 ring-1 ring-amber-400"
                  : isUserTurn
                  ? "border-amber-400/70"
                  : "border-white/15"
              }`}
            >
              <div className="flex items-center justify-between sm:justify-start gap-2 text-[10px] sm:text-xs leading-tight">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-white">{userSeat.shortName}</span>
                    {dealerIdx === 0 && (
                      <span className="h-4 w-4 rounded-full bg-amber-400 text-slate-950 text-[8px] font-black flex items-center justify-center">
                        D
                      </span>
                    )}
                    {isUserTurn && (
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
                  <p className="text-amber-300 font-extrabold">
                    {userSeat.chips} chips
                  </p>
                </div>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                  <Sparkles className="h-2.5 w-2.5" /> {userBestHand}
                </span>
              </div>

              <div className="flex items-center justify-center gap-1.5">
                {(userSeat.hand || []).map((c) => (
                  <PlayingCard
                    key={c.id}
                    card={c}
                    size={activeMode.id === "omaha" ? "sm" : "md"}
                    animate="animate-deal"
                  />
                ))}
              </div>

              <div className="flex flex-col items-center sm:items-end gap-1">
                {isUserTurn && userSeat.chips > userToCall + activeMode.bb && (
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span className="text-slate-300 font-bold">Raise:</span>
                    <input
                      type="range"
                      min={activeMode.bb}
                      max={maxUserRaise}
                      step={activeMode.bb}
                      value={clampedRaise}
                      onChange={(e) => setRaiseAmount(Number(e.target.value))}
                      className="w-24 sm:w-28 accent-amber-400 h-1.5 cursor-pointer"
                    />
                    <span className="font-mono font-black text-amber-300">
                      +{clampedRaise}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1">
                  <button
                    onClick={() => performAction(0, "FOLD")}
                    disabled={!isUserTurn}
                    className="rounded-lg bg-rose-900/90 hover:bg-rose-700 disabled:opacity-30 border border-rose-500/40 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-black text-white"
                  >
                    Fold
                  </button>
                  <button
                    onClick={() => performAction(0, "CALL")}
                    disabled={!isUserTurn}
                    className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 px-3 py-1.5 text-[10px] sm:text-[11px] font-black text-slate-950"
                  >
                    {userToCall === 0
                      ? "Check"
                      : `Call ${Math.min(userSeat.chips, userToCall)}`}
                  </button>
                  <button
                    onClick={() => performAction(0, "RAISE", clampedRaise)}
                    disabled={!isUserTurn || userSeat.chips <= userToCall}
                    className="rounded-lg gk-btn-gold disabled:opacity-30 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-black"
                  >
                    Raise +{clampedRaise}
                  </button>
                  <button
                    onClick={() => performAction(0, "ALLIN")}
                    disabled={!isUserTurn || userSeat.chips <= 0}
                    className="rounded-lg gk-btn-primary disabled:opacity-30 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-black text-white"
                  >
                    All-In
                  </button>
                </div>
              </div>
            </div>
          ) : null
        }
      />
    </GameShell>
  );
}
