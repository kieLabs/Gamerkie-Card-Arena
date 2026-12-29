"use client";

import { useCallback, useEffect, useState } from "react";
import { Coins, Eye, Swords, Sparkles } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  evaluateThreeCardHand,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const BOOT_AMOUNT = 50;

export default function WinPattiGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [seats, setSeats] = useState([]);
  const [pot, setPot] = useState(0);
  const [currentStake, setCurrentStake] = useState(BOOT_AMOUNT);
  const [turnIndex, setTurnIndex] = useState(0);
  const [showdown, setShowdown] = useState(false);
  const [statusText, setStatusText] = useState("Matching Win Patti table...");
  const [result, setResult] = useState(null);

  const startRound = useCallback(
    (opps) => {
      deductCoins(game.entryCoins);
      const deck = shuffleDeck(createDeck(Date.now()));
      const initialSeats = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
          hand: deck.splice(0, 3),
          seen: false,
          packed: false,
          invested: BOOT_AMOUNT,
          lastAction: "Boot 50",
        },
        ...opps.map((o) => ({
          ...o,
          isUser: false,
          hand: deck.splice(0, 3),
          seen: Math.random() > 0.45,
          packed: false,
          invested: BOOT_AMOUNT,
          lastAction: "Boot 50",
        })),
      ];

      setSeats(initialSeats);
      setPot(BOOT_AMOUNT * initialSeats.length);
      setCurrentStake(BOOT_AMOUNT);
      setTurnIndex(0);
      setShowdown(false);
      setResult(null);
      setStatusText("Your turn: Play Blind, See Cards, or Pack");
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins, playerName]
  );

  const handleMatched = useCallback(
    (opps) => {
      setMatching(false);
      startRound(opps);
    },
    [startRound]
  );

  const concludeMatch = useCallback(
    (finalSeats, finalPot, reason = "Showdown") => {
      setShowdown(true);
      const active = finalSeats.filter((s) => !s.packed);
      let winner = active[0];
      let best = evaluateThreeCardHand(winner.hand);

      active.forEach((s) => {
        const ev = evaluateThreeCardHand(s.hand);
        if (ev.score > best.score) {
          best = ev;
          winner = s;
        }
      });

      const userWon = winner.isUser;
      const prize = userWon ? Math.max(game.prizeCoins, finalPot) : 0;
      if (userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: prize });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }

      setResult({
        won: userWon,
        title: userWon ? "You Won the Pot!" : `${winner.name} Won`,
        subtitle: `${reason} • Winning Hand: ${best.label}`,
        coinDelta: userWon ? prize : -game.entryCoins,
        scoreboard: finalSeats.map((s) => ({
          name: s.name,
          score: s.packed ? "Packed" : evaluateThreeCardHand(s.hand).label,
          isUser: s.isUser,
        })),
      });
    },
    [game.entryCoins, game.prizeCoins, recordMatch]
  );

  const nextActiveSeat = (list, fromIdx) => {
    let idx = (fromIdx + 1) % list.length;
    while (list[idx].packed) {
      idx = (idx + 1) % list.length;
    }
    return idx;
  };

  const handleSeeCards = () => {
    if (!seats[0] || seats[0].seen || showdown) return;
    soundFX.cardSnap();
    setSeats((prev) =>
      prev.map((s, i) => (i === 0 ? { ...s, seen: true, lastAction: "Seen" } : s))
    );
  };

  const handleAction = useCallback(
    (seatIdx, action) => {
      if (showdown || result) return;
      const actor = seats[seatIdx];
      if (!actor || actor.packed) return;

      let nextPot = pot;
      let nextStake = currentStake;
      let updated = [...seats];

      if (action === "PACK") {
        soundFX.cardSnap();
        updated[seatIdx] = { ...actor, packed: true, lastAction: "Packed" };
      } else if (action === "CHAAL" || action === "RAISE") {
        const multiplier = action === "RAISE" ? 2 : 1;
        if (action === "RAISE") nextStake = Math.min(400, currentStake * 2);
        const pay = actor.seen ? nextStake * 2 : nextStake;
        nextPot += pay;
        soundFX.chipClick();
        updated[seatIdx] = {
          ...actor,
          invested: actor.invested + pay,
          lastAction: `${actor.seen ? "Chaal" : "Blind"} ${pay}`,
        };
      } else if (action === "SIDESHOW") {
        const pay = actor.seen ? currentStake * 2 : currentStake;
        nextPot += pay;
        // Compare against previous active player
        const prevIdx = [...seats]
          .map((s, i) => ({ s, i }))
          .filter((x) => !x.s.packed && x.i !== seatIdx)
          .pop()?.i;

        if (prevIdx !== undefined) {
          const myEval = evaluateThreeCardHand(actor.hand);
          const oppEval = evaluateThreeCardHand(seats[prevIdx].hand);
          if (myEval.score >= oppEval.score) {
            updated[prevIdx] = {
              ...updated[prevIdx],
              packed: true,
              lastAction: "Lost Side Show",
            };
            updated[seatIdx] = { ...actor, lastAction: "Won Side Show" };
            soundFX.winFanfare();
          } else {
            updated[seatIdx] = {
              ...actor,
              packed: true,
              lastAction: "Lost Side Show",
            };
            soundFX.loseTone();
          }
        }
      } else if (action === "SHOW") {
        const pay = actor.seen ? currentStake * 2 : currentStake;
        nextPot += pay;
        setPot(nextPot);
        setSeats(updated);
        concludeMatch(updated, nextPot, "Final Show");
        return;
      }

      const stillIn = updated.filter((s) => !s.packed);
      setPot(nextPot);
      setCurrentStake(nextStake);
      setSeats(updated);

      if (stillIn.length <= 1) {
        concludeMatch(updated, nextPot, "Last Player Standing");
        return;
      }

      const nextTurn = nextActiveSeat(updated, seatIdx);
      setTurnIndex(nextTurn);
      if (nextTurn === 0) {
        setStatusText("Your turn: Chaal, Raise, or Pack");
        soundFX.turnAlert();
      } else {
        setStatusText(`${updated[nextTurn].name} is playing...`);
      }
    },
    [seats, pot, currentStake, showdown, result, concludeMatch]
  );

  // Opponent turns
  useEffect(() => {
    if (matching || result || showdown || turnIndex === 0 || !seats[turnIndex]) {
      return;
    }

    const actor = seats[turnIndex];
    const timer = setTimeout(() => {
      const ev = evaluateThreeCardHand(actor.hand);
      const activeCount = seats.filter((s) => !s.packed).length;
      const roll = Math.random();

      if (activeCount === 2 && pot >= 600 && roll > 0.5) {
        handleAction(turnIndex, "SHOW");
      } else if (ev.rank === 1 && currentStake >= 100 && roll > 0.45) {
        handleAction(turnIndex, "PACK");
      } else if (ev.rank >= 3 && currentStake < 200 && roll > 0.55) {
        handleAction(turnIndex, "RAISE");
      } else {
        handleAction(turnIndex, "CHAAL");
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [matching, result, showdown, turnIndex, seats, pot, currentStake, handleAction]);

  const user = seats[0];
  const activeCount = seats.filter((s) => !s.packed).length;
  const userEval = user?.seen ? evaluateThreeCardHand(user.hand) : null;
  const isUserTurn = !matching && !result && !showdown && turnIndex === 0 && user && !user.packed;
  const userCallCost = user?.seen ? currentStake * 2 : currentStake;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Current Stake: ${currentStake}`}
      result={result}
      onPlayAgain={() => setMatching(true)}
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
        {/* Opponents */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {seats.slice(1).map((opp, idx) => {
            const active = turnIndex === idx + 1 && !showdown;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/45 border p-2.5 flex flex-col items-center gap-2 ${
                  active
                    ? "border-amber-400 animate-turn-ring"
                    : opp.packed
                    ? "border-white/5 opacity-50"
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
                    <p className="truncate text-xs font-bold text-white">{opp.shortName}</p>
                    <p className="text-[10px] text-emerald-300">{opp.lastAction}</p>
                  </div>
                </div>
                <div className="flex items-center -space-x-3">
                  {opp.hand.map((c) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      faceDown={!showdown || opp.packed}
                      size="xs"
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Pot Display */}
        <div className="flex flex-col items-center justify-center py-4 gap-2">
          <div className="rounded-full bg-black/65 border-2 border-amber-400/60 px-6 py-2.5 flex items-center gap-2.5 shadow-xl">
            <Coins className="h-5 w-5 text-amber-400" />
            <span className="text-lg font-black text-amber-300">
              POT: {pot} Coins
            </span>
          </div>
          <p className="text-[11px] text-emerald-200/80">
            Trail &gt; Pure Sequence &gt; Sequence &gt; Color &gt; Pair &gt; High Card
          </p>
        </div>

        {/* User Hand & Controls */}
        {user && (
          <div className="rounded-2xl bg-black/45 border border-white/15 p-3 sm:p-4 flex flex-col items-center gap-3">
            <div className="flex items-center justify-between w-full text-xs">
              <span className="font-black text-white">
                {user.name} ({user.seen ? "SEEN" : "BLIND"})
              </span>
              {userEval ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 font-bold text-emerald-300">
                  <Sparkles className="h-3 w-3" />
                  {userEval.label}
                </span>
              ) : (
                <button
                  onClick={handleSeeCards}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-slate-950 px-3 py-1 font-black text-xs hover:brightness-105"
                >
                  <Eye className="h-3.5 w-3.5" />
                  See Cards
                </button>
              )}
            </div>

            <div className="flex items-center justify-center gap-3 py-1">
              {user.hand.map((c) => (
                <PlayingCard
                  key={c.id}
                  card={c}
                  faceDown={!user.seen && !showdown}
                  size="lg"
                  animate="animate-deal"
                  onClick={!user.seen ? handleSeeCards : undefined}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => handleAction(0, "PACK")}
                disabled={!isUserTurn}
                className="rounded-xl bg-rose-900/80 hover:bg-rose-700 disabled:opacity-40 border border-rose-500/40 px-4 py-2 text-xs font-black text-white"
              >
                Pack
              </button>

              <button
                onClick={() => handleAction(0, "CHAAL")}
                disabled={!isUserTurn}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-5 py-2 text-xs font-black text-slate-950"
              >
                {user.seen ? `Chaal (${userCallCost})` : `Blind (${userCallCost})`}
              </button>

              <button
                onClick={() => handleAction(0, "RAISE")}
                disabled={!isUserTurn || currentStake >= 400}
                className="rounded-xl gk-btn-gold disabled:opacity-40 px-4 py-2 text-xs font-black"
              >
                2x Raise
              </button>

              {activeCount >= 3 && user.seen && (
                <button
                  onClick={() => handleAction(0, "SIDESHOW")}
                  disabled={!isUserTurn}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 px-4 py-2 text-xs font-black text-white"
                >
                  <Swords className="h-3.5 w-3.5" />
                  Side Show
                </button>
              )}

              {activeCount === 2 && (
                <button
                  onClick={() => handleAction(0, "SHOW")}
                  disabled={!isUserTurn}
                  className="rounded-xl gk-btn-primary disabled:opacity-40 px-5 py-2 text-xs font-black text-white"
                >
                  SHOW
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
