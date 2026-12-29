"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Coins, ArrowRightCircle, Trophy } from "lucide-react";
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
const RAISE_STEP = 80;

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
  const [seats, setSeats] = useState([]); // 0 = User, 1..3 = Opponents
  const [deck, setDeck] = useState([]);
  const [community, setCommunity] = useState([]);
  const [street, setStreet] = useState("PREFLOP"); // PREFLOP | FLOP | TURN | RIVER | SHOWDOWN
  const [pot, setPot] = useState(0);
  const [currentBet, setCurrentBet] = useState(BIG_BLIND);
  const [turnIndex, setTurnIndex] = useState(0);
  const [handNumber, setHandNumber] = useState(1);
  const [handBanner, setHandBanner] = useState(null);
  const [statusText, setStatusText] = useState("Matching Poker table...");
  const [result, setResult] = useState(null);

  const dealNewHand = useCallback(
    (existingSeats, nextHandNo = 1, activeVariant = variant) => {
      const freshDeck = shuffleDeck(createDeck(nextHandNo));
      const holeCount = activeVariant === "omaha" ? 4 : 2;

      const updatedSeats = existingSeats.map((s, idx) => {
        if (s.chips <= 0) {
          return {
            ...s,
            hand: [],
            bet: 0,
            folded: true,
            allIn: false,
            acted: true,
            lastAction: "Eliminated",
          };
        }
        const hand = freshDeck.splice(0, holeCount);
        let blind = 0;
        if (idx === 1) blind = Math.min(s.chips, SMALL_BLIND);
        if (idx === 2) blind = Math.min(s.chips, BIG_BLIND);
        return {
          ...s,
          hand,
          chips: s.chips - blind,
          bet: blind,
          folded: false,
          allIn: s.chips - blind === 0,
          acted: false,
          lastAction: blind === SMALL_BLIND ? "SB" : blind === BIG_BLIND ? "BB" : "",
        };
      });

      const startingPot = updatedSeats.reduce((sum, s) => sum + s.bet, 0);
      setDeck(freshDeck);
      setSeats(updatedSeats);
      setCommunity([]);
      setStreet("PREFLOP");
      setPot(startingPot);
      setCurrentBet(BIG_BLIND);
      setHandNumber(nextHandNo);
      setHandBanner(null);
      setTurnIndex(0);
      setStatusText("Pre-Flop: Your turn to Call, Raise, or Fold");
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
      dealNewHand(initialSeats, 1, variant);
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
      const pair =
        userSeat.hand.length >= 2 &&
        userSeat.hand[0].rank === userSeat.hand[1].rank;
      return pair ? `Pocket ${userSeat.hand[0].rank}s` : "Hole Cards Ready";
    }
    return evaluateSeat(userSeat, community).label;
  }, [seats, community, evaluateSeat]);

  const concludeHand = useCallback(
    (currSeats, currBoard, currPot) => {
      const contenders = currSeats.filter((s) => !s.folded);
      let winner = contenders[0];
      let bestEval = { score: -1, label: "Winner by Fold" };

      if (contenders.length > 1) {
        contenders.forEach((s) => {
          const ev = evaluateSeat(s, currBoard);
          if (ev.score > bestEval.score) {
            bestEval = ev;
            winner = s;
          }
        });
      }

      const finalSeats = currSeats.map((s) =>
        s.id === winner.id ? { ...s, chips: s.chips + currPot } : s
      );

      setSeats(finalSeats);
      setStreet("SHOWDOWN");
      if (winner.isUser) soundFX.winFanfare();
      else soundFX.chipClick();

      const userChips = finalSeats[0].chips;
      const aliveOpps = finalSeats.slice(1).filter((s) => s.chips > 0);

      if (userChips <= 0) {
        recordMatch({ won: false, coinDelta: 0 });
        setResult({
          won: false,
          title: "Out of Chips",
          subtitle: `${winner.name} won the final pot with ${bestEval.label}.`,
          coinDelta: -game.entryCoins,
          scoreboard: [...finalSeats]
            .sort((a, b) => b.chips - a.chips)
            .map((s) => ({ name: s.name, score: `${s.chips} chips`, isUser: s.isUser })),
        });
        return;
      }

      if (aliveOpps.length === 0) {
        recordMatch({ won: true, coinDelta: game.prizeCoins });
        setResult({
          won: true,
          title: "Poker Table Champion!",
          subtitle: `You swept all challengers with ${bestEval.label}!`,
          coinDelta: game.prizeCoins,
          scoreboard: [...finalSeats]
            .sort((a, b) => b.chips - a.chips)
            .map((s) => ({ name: s.name, score: `${s.chips} chips`, isUser: s.isUser })),
        });
        return;
      }

      setHandBanner({
        winnerName: winner.isUser ? "You" : winner.name,
        handLabel: bestEval.label,
        potWon: currPot,
      });
      setStatusText(`${winner.isUser ? "You" : winner.name} won ${currPot} chips (${bestEval.label})`);
    },
    [evaluateSeat, game.entryCoins, game.prizeCoins, recordMatch]
  );

  // Advance turn or street cleanly
  const advanceAfterAction = useCallback(
    (updatedSeats, nextPot, nextBet, actorIdx) => {
      const activeContenders = updatedSeats.filter((s) => !s.folded);
      if (activeContenders.length === 1) {
        concludeHand(updatedSeats, community, nextPot);
        return;
      }

      // Check if betting round is complete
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

        // If fewer than 2 players have chips left to bet, auto-run to showdown
        const canStillBet = resetSeats.filter((s) => !s.folded && !s.allIn);
        if (canStillBet.length <= 1) {
          const remainingCardsNeeded = 5 - nextBoard.length;
          const fullBoard = [...nextBoard, ...dCopy.splice(0, remainingCardsNeeded)];
          setCommunity(fullBoard);
          concludeHand(resetSeats, fullBoard, nextPot);
          return;
        }

        const firstActor = resetSeats.findIndex((s) => !s.folded && !s.allIn);
        setTurnIndex(firstActor);
        setStatusText(
          firstActor === 0
            ? `${nextStreet}: Your turn`
            : `${nextStreet}: ${resetSeats[firstActor].name}'s turn`
        );
        return;
      }

      // Find next player clockwise
      let nextIdx = (actorIdx + 1) % updatedSeats.length;
      while (
        updatedSeats[nextIdx].folded ||
        updatedSeats[nextIdx].allIn
      ) {
        nextIdx = (nextIdx + 1) % updatedSeats.length;
      }

      setSeats(updatedSeats);
      setPot(nextPot);
      setCurrentBet(nextBet);
      setTurnIndex(nextIdx);
      if (nextIdx === 0) {
        setStatusText("Your turn to act");
        soundFX.turnAlert();
      } else {
        setStatusText(`${updatedSeats[nextIdx].name} is thinking...`);
      }
    },
    [community, concludeHand, deck, street]
  );

  const performAction = useCallback(
    (seatIdx, type) => {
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
            lastAction: pay === 0 ? "Check" : s.chips - pay === 0 ? "All-In" : `Call ${pay}`,
          };
        }
        if (type === "RAISE") {
          const targetAdd = toCall + RAISE_STEP;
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

      // Reset acted flag for others if bet increased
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

  // Opponent turn pacing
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
        if (strength > 18000000 && roll > 0.45 && actor.chips > RAISE_STEP) {
          performAction(turnIndex, "RAISE");
        } else {
          performAction(turnIndex, "CALL");
        }
      } else if (toCall > actor.chips * 0.45 && strength < 12000000 && roll > 0.35) {
        performAction(turnIndex, "FOLD");
      } else if (strength > 25000000 && roll > 0.55 && actor.chips > toCall + RAISE_STEP) {
        performAction(turnIndex, "RAISE");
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
    evaluateSeat,
    performAction,
  ]);

  const userSeat = seats[0];
  const userToCall = userSeat ? Math.max(0, currentBet - userSeat.bet) : 0;
  const isUserTurn =
    !matching && !result && street !== "SHOWDOWN" && turnIndex === 0 && userSeat && !userSeat.folded;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Hand #${handNumber} • ${variant === "holdem" ? "Hold'em" : "Omaha"}`}
      result={result}
      onPlayAgain={() => setMatching(true)}
      headerExtra={
        <div className="hidden sm:flex items-center gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
          {[
            { id: "holdem", label: "Hold'em" },
            { id: "omaha", label: "Omaha" },
          ].map((v) => (
            <button
              key={v.id}
              onClick={() => {
                setVariant(v.id);
                if (seats.length) dealNewHand(seats, handNumber + 1, v.id);
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-3 sm:p-5 gap-4">
        {/* Opponents Seats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {seats.slice(1).map((opp, idx) => {
            const seatIndex = idx + 1;
            const active = turnIndex === seatIndex && street !== "SHOWDOWN";
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/45 border p-2.5 flex flex-col items-center gap-2 ${
                  active
                    ? "border-amber-400 animate-turn-ring"
                    : opp.folded
                    ? "border-white/5 opacity-55"
                    : "border-white/15"
                }`}
              >
                <div className="flex items-center gap-2 w-full">
                  <div
                    className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${opp.avatarColor} flex items-center justify-center text-[11px] font-black text-white`}
                  >
                    {opp.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">
                      {opp.shortName}
                    </p>
                    <p className="text-[10px] text-amber-300 font-bold">
                      {opp.chips} chips
                    </p>
                  </div>
                  {opp.lastAction && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                      {opp.lastAction}
                    </span>
                  )}
                </div>

                {/* Opponent Hole Cards */}
                <div className="flex items-center -space-x-3">
                  {(opp.hand || []).map((c) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      faceDown={street !== "SHOWDOWN" || opp.folded}
                      size="xs"
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Pot & 5 Community Cards */}
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/60 border border-amber-400/50 px-4 py-1.5 text-sm font-black text-amber-300 shadow-lg">
            <Coins className="h-4 w-4 text-amber-400" />
            <span>POT: {pot}</span>
            <span className="text-[10px] uppercase tracking-wider text-rose-300 ml-1">
              {street}
            </span>
          </div>

          <div className="flex items-center justify-center gap-2 sm:gap-3 min-h-[88px]">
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
                  className="w-14 h-20 sm:w-[68px] sm:h-24 rounded-lg border-2 border-dashed border-white/15 bg-black/15"
                />
              )
            )}
          </div>

          {handBanner && (
            <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-black/75 border border-amber-400/60 px-4 py-2.5 animate-deal">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                <Trophy className="h-4 w-4 text-amber-400" />
                <span>
                  {handBanner.winnerName} won {handBanner.potWon} chips (
                  {handBanner.handLabel})
                </span>
              </div>
              <button
                onClick={() => dealNewHand(seats, handNumber + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-3.5 py-1.5 text-xs font-black text-white"
              >
                Next Hand
                <ArrowRightCircle className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* User Seat & Betting Controls */}
        {userSeat && (
          <div className="rounded-2xl bg-black/45 border border-white/15 p-3 sm:p-4 flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-between w-full gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">{userSeat.name}</span>
                <span className="rounded-full bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-amber-300 font-bold">
                  {userSeat.chips} chips
                </span>
              </div>
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-emerald-300 font-bold">
                {userBestHand}
              </span>
            </div>

            <div className="flex items-center justify-center gap-2.5">
              {(userSeat.hand || []).map((c) => (
                <PlayingCard key={c.id} card={c} size="lg" animate="animate-deal" />
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                onClick={() => performAction(0, "FOLD")}
                disabled={!isUserTurn}
                className="rounded-xl bg-rose-900/80 hover:bg-rose-700 disabled:opacity-40 border border-rose-500/40 px-4 py-2 text-xs font-black text-white"
              >
                Fold
              </button>
              <button
                onClick={() => performAction(0, "CALL")}
                disabled={!isUserTurn}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-5 py-2 text-xs font-black text-slate-950"
              >
                {userToCall === 0 ? "Check" : `Call ${Math.min(userSeat.chips, userToCall)}`}
              </button>
              <button
                onClick={() => performAction(0, "RAISE")}
                disabled={!isUserTurn || userSeat.chips <= userToCall}
                className="rounded-xl gk-btn-gold disabled:opacity-40 px-4 py-2 text-xs font-black"
              >
                Raise +{RAISE_STEP}
              </button>
              <button
                onClick={() => performAction(0, "ALLIN")}
                disabled={!isUserTurn || userSeat.chips <= 0}
                className="rounded-xl gk-btn-primary disabled:opacity-40 px-4 py-2 text-xs font-black text-white"
              >
                All-In ({userSeat.chips})
              </button>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
