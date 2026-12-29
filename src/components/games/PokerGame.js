"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRightCircle,
  Clock,
  Coins,
  Crown,
  Sparkles,
  Trophy,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  evaluatePokerBestHand,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const SMALL_BLIND = 20;
const BIG_BLIND = 40;
const MIN_RAISE = 80;
const TURN_SECONDS = 20;

function evaluateOmahaBest(holeCards, boardCards) {
  if (boardCards.length < 3 || holeCards.length < 2) {
    return { score: 0, label: "High Card" };
  }
  let best = { score: -1, label: "High Card" };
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

  const [variant, setVariant] = useState("holdem"); // holdem | omaha
  const [matching, setMatching] = useState(true);
  const [seats, setSeats] = useState([]);
  const [dealerIdx, setDealerIdx] = useState(0);
  const [deck, setDeck] = useState([]);
  const [community, setCommunity] = useState([]);
  const [street, setStreet] = useState("PREFLOP");
  const [pot, setPot] = useState(0);
  const [currentBet, setCurrentBet] = useState(BIG_BLIND);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [handNumber, setHandNumber] = useState(1);
  const [handBanner, setHandBanner] = useState(null);
  const [pendingFinalResult, setPendingFinalResult] = useState(null);
  const [statusText, setStatusText] = useState("Matching Poker table...");
  const [result, setResult] = useState(null);

  const nextAliveIdx = (arr, from) => {
    let idx = (from + 1) % arr.length;
    for (let step = 0; step < arr.length; step++) {
      if (arr[idx].chips > 0) return idx;
      idx = (idx + 1) % arr.length;
    }
    return 0;
  };

  const dealNewHand = useCallback(
    (existingSeats, nextHandNo = 1, activeVariant = variant, nextDealer = 0) => {
      const freshDeck = shuffleDeck(createDeck(nextHandNo * 13));
      const holeCount = activeVariant === "omaha" ? 4 : 2;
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
            lastAction: "Eliminated",
          };
        }
        const hand = freshDeck.splice(0, holeCount);
        let blind = 0;
        let tag = "";
        if (idx === sbIdx) {
          blind = Math.min(s.chips, SMALL_BLIND);
          tag = `SB ${blind}`;
        } else if (idx === bbIdx) {
          blind = Math.min(s.chips, BIG_BLIND);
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
      setCurrentBet(BIG_BLIND);
      setHandNumber(nextHandNo);
      setHandBanner(null);
      setPendingFinalResult(null);
      setTurnIndex(firstActor);
      setTurnTimer(TURN_SECONDS);
      setStatusText(
        firstActor === 0
          ? "Pre-Flop: Your turn to Call, Raise, or Fold"
          : `Pre-Flop: ${updatedSeats[firstActor]?.shortName} to act...`
      );
      soundFX.cardDeal();
    },
    [variant]
  );

  const handleMatched = useCallback(
    (matchedOpps) => {
      deductCoins(game.entryCoins);
      const initialSeats = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          city: "You",
          avatarColor: "from-amber-400 to-rose-600",
          chips: 2000,
          isUser: true,
        },
        ...matchedOpps.map((o) => ({
          ...o,
          chips: 2000,
          isUser: false,
        })),
      ];
      setMatching(false);
      setResult(null);
      dealNewHand(initialSeats, 1, variant, 0);
    },
    [deductCoins, game.entryCoins, playerName, dealNewHand, variant]
  );

  const evaluateSeat = useCallback(
    (seat, board) => {
      if (variant === "omaha") return evaluateOmahaBest(seat.hand, board);
      return evaluatePokerBestHand([...seat.hand, ...board]);
    },
    [variant]
  );

  const userBestHand = useMemo(() => {
    const userSeat = seats[0];
    if (!userSeat || !userSeat.hand?.length) return "";
    if (community.length < 3) {
      const ranks = userSeat.hand.map((c) => c.rank);
      const hasPair = new Set(ranks).size < ranks.length;
      const suited = userSeat.hand.every((c) => c.suit === userSeat.hand[0].suit);
      if (hasPair) return "Pocket Pair";
      if (suited) return "Suited Hand";
      return "High Card";
    }
    return evaluateSeat(userSeat, community).label;
  }, [seats, community, evaluateSeat]);

  const concludeHand = useCallback(
    (currSeats, currBoard, currPot) => {
      const contenders = currSeats.filter((s) => !s.folded);
      let winner = contenders[0];
      let bestEval = { score: -1, label: "Won by Fold" };

      const evaluatedSeats = currSeats.map((s) => {
        if (s.folded || contenders.length <= 1) return { ...s, evalLabel: s.folded ? "Folded" : "Uncontested" };
        const ev = evaluateSeat(s, currBoard);
        if (ev.score > bestEval.score) {
          bestEval = ev;
          winner = s;
        }
        return { ...s, evalLabel: ev.label };
      });

      const finalSeats = evaluatedSeats.map((s) =>
        s.id === winner.id ? { ...s, chips: s.chips + currPot } : s
      );

      setSeats(finalSeats);
      setCommunity(currBoard);
      setStreet("SHOWDOWN");
      if (winner.isUser) soundFX.winFanfare();
      else soundFX.chipClick();

      setHandBanner({
        winnerId: winner.id,
        winnerName: winner.isUser ? "You" : winner.name,
        handLabel: bestEval.label,
        potWon: currPot,
      });

      const userChips = finalSeats[0].chips;
      const aliveOpps = finalSeats.slice(1).filter((s) => s.chips > 0);

      if (userChips <= 0 || aliveOpps.length === 0) {
        const userWonMatch = aliveOpps.length === 0;
        const modalData = {
          won: userWonMatch,
          title: userWonMatch ? "Poker Table Champion!" : "Out of Chips",
          subtitle: userWonMatch
            ? `Swept the entire table with ${bestEval.label}!`
            : `${winner.name} won the final pot (${bestEval.label}).`,
          coinDelta: userWonMatch ? game.prizeCoins : -game.entryCoins,
          scoreboard: [...finalSeats]
            .sort((a, b) => b.chips - a.chips)
            .map((s) => ({
              name: s.name,
              score: `${s.chips} chips`,
              isUser: s.isUser,
            })),
        };
        setPendingFinalResult(modalData);
        setStatusText("Final Showdown! Inspect revealed cards below...");
        return;
      }

      setStatusText(
        `${winner.isUser ? "You" : winner.name} won ${currPot} chips (${bestEval.label})`
      );
    },
    [evaluateSeat, game.entryCoins, game.prizeCoins]
  );

  // Let player view final showdown cards for 3.6s before popping match result
  useEffect(() => {
    if (!pendingFinalResult || result) return;
    const t = setTimeout(() => {
      recordMatch({
        won: pendingFinalResult.won,
        coinDelta: pendingFinalResult.won ? pendingFinalResult.coinDelta : 0,
      });
      setResult(pendingFinalResult);
    }, 3600);
    return () => clearTimeout(t);
  }, [pendingFinalResult, result, recordMatch]);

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
          lastAction: s.folded ? "Folded" : s.allIn ? "All-In" : "",
        }));

        setDeck(dCopy);
        setCommunity(nextBoard);
        setStreet(nextStreet);
        setCurrentBet(0);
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
            : `${nextStreet}: ${resetSeats[firstActor].shortName}'s turn`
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
    [community, concludeHand, deck, street, dealerIdx]
  );

  const performAction = useCallback(
    (seatIdx, type, customRaise = MIN_RAISE) => {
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
              pay === 0 ? "Check" : s.chips - pay === 0 ? "All-In" : `Call ${pay}`,
          };
        }
        if (type === "RAISE") {
          const targetAdd = toCall + Math.max(MIN_RAISE, customRaise);
          const pay = Math.min(s.chips, targetAdd);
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
              idx === seatIdx || s.folded || s.allIn ? s : { ...s, acted: false }
            )
          : updatedSeats;

      advanceAfterAction(finalSeats, nextPot, nextBet, seatIdx);
    },
    [seats, pot, currentBet, advanceAfterAction]
  );

  // User turn timer
  useEffect(() => {
    if (matching || result || street === "SHOWDOWN" || turnIndex !== 0) return;
    const t = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) {
          const toCall = seats[0] ? Math.max(0, currentBet - seats[0].bet) : 0;
          performAction(0, toCall === 0 ? "CALL" : "FOLD");
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [matching, result, street, turnIndex, seats, currentBet, performAction]);

  // Opponents smooth turns
  useEffect(() => {
    if (
      matching ||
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
      const strength =
        community.length >= 3
          ? evaluateSeat(actor, community).score
          : Math.max(...actor.hand.map((c) => c.value)) * 100000;

      const roll = Math.random();
      if (toCall === 0) {
        if (strength > 18000000 && roll > 0.45 && actor.chips > MIN_RAISE) {
          performAction(turnIndex, "RAISE", MIN_RAISE);
        } else {
          performAction(turnIndex, "CALL");
        }
      } else if (toCall > actor.chips * 0.42 && strength < 12000000 && roll > 0.35) {
        performAction(turnIndex, "FOLD");
      } else if (strength > 25000000 && roll > 0.55 && actor.chips > toCall + MIN_RAISE) {
        performAction(turnIndex, "RAISE", Math.min(pot, MIN_RAISE * 2));
      } else {
        performAction(turnIndex, "CALL");
      }
    }, 850);

    return () => clearTimeout(timer);
  }, [
    matching,
    result,
    street,
    turnIndex,
    seats,
    currentBet,
    community,
    pot,
    evaluateSeat,
    performAction,
  ]);

  const userSeat = seats[0];
  const userToCall = userSeat ? Math.max(0, currentBet - userSeat.bet) : 0;
  const isUserTurn =
    !matching &&
    !result &&
    street !== "SHOWDOWN" &&
    turnIndex === 0 &&
    userSeat &&
    !userSeat.folded;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Hand #${handNumber} • ${variant === "holdem" ? "Hold'em" : "Omaha"}`}
      result={result}
      onPlayAgain={() => setMatching(true)}
      headerExtra={
        <div className="hidden lg:flex items-center gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
          {[
            { id: "holdem", label: "Hold'em" },
            { id: "omaha", label: "Omaha" },
          ].map((v) => (
            <button
              key={v.id}
              onClick={() => {
                setVariant(v.id);
                if (seats.length) dealNewHand(seats, handNumber + 1, v.id, (dealerIdx + 1) % seats.length);
              }}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                variant === v.id
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {v.label}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-4 gap-3">
        {/* Opponents Seats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {seats.slice(1).map((opp, idx) => {
            const seatIdx = idx + 1;
            const active = turnIndex === seatIdx && street !== "SHOWDOWN";
            const isWinner = street === "SHOWDOWN" && handBanner?.winnerId === opp.id;
            const revealCards = street === "SHOWDOWN" && !opp.folded;
            return (
              <div
                key={opp.id}
                className={`relative rounded-2xl bg-black/50 border p-2 flex flex-col items-center gap-1.5 transition ${
                  isWinner
                    ? "border-amber-400 ring-2 ring-amber-400 bg-amber-500/15"
                    : active
                    ? "border-amber-400 animate-turn-ring"
                    : opp.folded
                    ? "border-white/5 opacity-45"
                    : "border-white/15"
                }`}
              >
                {isWinner && (
                  <span className="absolute -top-2.5 rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[9px] font-black inline-flex items-center gap-0.5">
                    <Crown className="h-2.5 w-2.5" /> WINNER
                  </span>
                )}

                <div className="flex items-center gap-1.5 w-full">
                  <div
                    className={`relative h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${opp.avatarColor} flex items-center justify-center text-[10px] font-black text-white`}
                  >
                    {opp.initials}
                    {dealerIdx === seatIdx && (
                      <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-amber-400 text-slate-950 text-[8px] font-black flex items-center justify-center border border-black">
                        D
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">{opp.shortName}</p>
                    <p className="text-[10px] text-amber-300 font-bold">{opp.chips}</p>
                  </div>
                  {opp.lastAction && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                      {opp.lastAction}
                    </span>
                  )}
                </div>

                <div className="flex items-center -space-x-2.5">
                  {(opp.hand || []).map((c) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      faceDown={!revealCards}
                      size={revealCards ? "sm" : "xs"}
                      animate={revealCards ? "animate-deal" : ""}
                    />
                  ))}
                </div>

                {revealCards && opp.evalLabel && (
                  <span className="rounded-full bg-black/75 border border-amber-400/40 px-2 py-0.5 text-[9px] font-black text-amber-300">
                    {opp.evalLabel}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Center Pot & 5 Community Cards */}
        <div className="flex flex-col items-center gap-2.5 py-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/65 border-2 border-amber-400/60 px-4 py-1.5 text-xs sm:text-sm font-black text-amber-300 shadow-lg">
            <Coins className="h-4 w-4 text-amber-400" />
            <span>POT: {pot}</span>
            <span className="rounded bg-rose-600/30 border border-rose-400/40 px-2 py-0.5 text-[10px] text-rose-200">
              {street}
            </span>
          </div>

          <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 min-h-[82px]">
            {Array.from({ length: 5 }).map((_, i) =>
              community[i] ? (
                <PlayingCard
                  key={community[i].id}
                  card={community[i]}
                  size="md"
                  animate="animate-deal"
                />
              ) : (
                <div
                  key={i}
                  className="w-12 h-[68px] sm:w-[68px] sm:h-24 rounded-lg border-2 border-dashed border-white/15 bg-black/15"
                />
              )
            )}
          </div>

          {handBanner && (
            <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-black/85 border-2 border-amber-400 px-4 py-2 animate-deal">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                <Trophy className="h-4 w-4 text-amber-400" />
                <span>
                  {handBanner.winnerName} won {handBanner.potWon} chips ({handBanner.handLabel})
                </span>
              </div>
              {pendingFinalResult ? (
                <button
                  onClick={() => {
                    recordMatch({
                      won: pendingFinalResult.won,
                      coinDelta: pendingFinalResult.won ? pendingFinalResult.coinDelta : 0,
                    });
                    setResult(pendingFinalResult);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl gk-btn-gold px-3.5 py-1.5 text-xs font-black"
                >
                  View Final Result <ArrowRightCircle className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  onClick={() =>
                    dealNewHand(
                      seats,
                      handNumber + 1,
                      variant,
                      nextAliveIdx(seats, dealerIdx)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-3.5 py-1.5 text-xs font-black text-white"
                >
                  Next Hand <ArrowRightCircle className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* User Seat & Betting Bar */}
        {userSeat && (
          <div
            className={`rounded-2xl bg-black/50 border p-2.5 sm:p-3.5 flex flex-col items-center gap-2.5 ${
              street === "SHOWDOWN" && handBanner?.winnerId === "user"
                ? "border-amber-400 ring-2 ring-amber-400 bg-amber-500/15"
                : isUserTurn
                ? "border-amber-400/70"
                : "border-white/15"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between w-full gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">{userSeat.name}</span>
                {dealerIdx === 0 && (
                  <span className="h-5 w-5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center">
                    D
                  </span>
                )}
                <span className="rounded-full bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-amber-300 font-bold">
                  {userSeat.chips} chips
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-emerald-300 font-bold">
                  <Sparkles className="h-3 w-3" />
                  {userBestHand}
                </span>
                {isUserTurn && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono font-black ${
                      turnTimer <= 6
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-amber-400/20 text-amber-300"
                    }`}
                  >
                    <Clock className="h-3 w-3" /> {turnTimer}s
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-center gap-2">
              {(userSeat.hand || []).map((c) => (
                <PlayingCard key={c.id} card={c} size="md" animate="animate-deal" />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              <button
                onClick={() => performAction(0, "FOLD")}
                disabled={!isUserTurn}
                className="rounded-xl bg-rose-900/85 hover:bg-rose-700 disabled:opacity-35 border border-rose-500/40 px-3.5 py-2 text-xs font-black text-white"
              >
                Fold
              </button>
              <button
                onClick={() => performAction(0, "CALL")}
                disabled={!isUserTurn}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 px-4 py-2 text-xs font-black text-slate-950"
              >
                {userToCall === 0 ? "Check" : `Call ${Math.min(userSeat.chips, userToCall)}`}
              </button>
              <button
                onClick={() => performAction(0, "RAISE", MIN_RAISE)}
                disabled={!isUserTurn || userSeat.chips <= userToCall}
                className="rounded-xl gk-btn-gold disabled:opacity-35 px-3.5 py-2 text-xs font-black"
              >
                Raise +{MIN_RAISE}
              </button>
              <button
                onClick={() => performAction(0, "RAISE", Math.max(MIN_RAISE, pot))}
                disabled={!isUserTurn || userSeat.chips <= userToCall + MIN_RAISE}
                className="rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-35 px-3.5 py-2 text-xs font-black text-white"
              >
                Pot ({pot})
              </button>
              <button
                onClick={() => performAction(0, "ALLIN")}
                disabled={!isUserTurn || userSeat.chips <= 0}
                className="rounded-xl gk-btn-primary disabled:opacity-35 px-3.5 py-2 text-xs font-black text-white"
              >
                All-In
              </button>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
