"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Clock,
  Coins,
  Crown,
  Eye,
  Minus,
  Plus,
  Sparkles,
  Swords,
  ArrowRight,
} from "lucide-react";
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
const MAX_STAKE = 400;
const POT_LIMIT = 2400;
const TURN_SECONDS = 20;

export default function WinPattiGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [seats, setSeats] = useState([]);
  const [pot, setPot] = useState(0);
  const [currentStake, setCurrentStake] = useState(BOOT_AMOUNT);
  const [raiseDouble, setRaiseDouble] = useState(false); // 1x or 2x toggle
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);

  // showdownStage: null | "REVEALING" | "FINAL"
  const [showdownStage, setShowdownStage] = useState(null);
  const [showdownSummary, setShowdownSummary] = useState(null);
  const [sideShowNote, setSideShowNote] = useState("");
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
          lastAction: `Boot ${BOOT_AMOUNT}`,
        },
        ...opps.map((o) => ({
          ...o,
          isUser: false,
          hand: deck.splice(0, 3),
          seen: Math.random() > 0.55,
          packed: false,
          invested: BOOT_AMOUNT,
          lastAction: `Boot ${BOOT_AMOUNT}`,
        })),
      ];

      setSeats(initialSeats);
      setPot(BOOT_AMOUNT * initialSeats.length);
      setCurrentStake(BOOT_AMOUNT);
      setRaiseDouble(false);
      setTurnIndex(0);
      setTurnTimer(TURN_SECONDS);
      setShowdownStage(null);
      setShowdownSummary(null);
      setSideShowNote("");
      setResult(null);
      setStatusText("Your Turn: Play Blind, tap SEE on cards, or Pack");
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

  const openFinalResultModal = useCallback(
    (summary) => {
      if (!summary) return;
      setShowdownStage("FINAL");
      const { userWon, winner, best, prize, reason, revealedSeats } = summary;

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
        scoreboard: revealedSeats.map((s) => ({
          name: `${s.name} ${!s.packed && s.wasBlindAtShow ? "(Blind)" : ""}`,
          score: s.packed ? "Packed" : evaluateThreeCardHand(s.hand).label,
          isUser: s.isUser,
        })),
      });
    },
    [game.entryCoins, recordMatch]
  );

  // Trigger Live Table Showdown: FLIPS ALL ACTIVE HANDS (INCLUDING BLIND!) FACE-UP ON TABLE FIRST
  const triggerShowdown = useCallback(
    (currSeats, finalPot, reason = "Showdown") => {
      const revealedSeats = currSeats.map((s) => ({
        ...s,
        wasBlindAtShow: !s.seen,
        // Force every non-packed player (including Blind players!) to reveal cards visibly
        seen: s.packed ? s.seen : true,
      }));

      const active = revealedSeats.filter((s) => !s.packed);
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

      setSeats(revealedSeats);
      setPot(finalPot);
      setShowdownStage("REVEALING");

      const summary = {
        userWon,
        winner,
        best,
        prize,
        reason,
        revealedSeats,
      };
      setShowdownSummary(summary);
      setStatusText(
        `${reason}: All active cards revealed! ${
          userWon ? "You won" : `${winner.shortName} won`
        } with ${best.label}`
      );
      if (userWon) soundFX.winFanfare();
      else soundFX.chipClick();
    },
    [game.prizeCoins]
  );

  // Auto-open Result Modal after 3.8s so player clearly inspects revealed Blind & Seen cards on table
  useEffect(() => {
    if (showdownStage !== "REVEALING" || !showdownSummary) return;
    const t = setTimeout(() => {
      openFinalResultModal(showdownSummary);
    }, 3800);
    return () => clearTimeout(t);
  }, [showdownStage, showdownSummary, openFinalResultModal]);

  const getNextActiveSeat = (list, fromIdx) => {
    let idx = (fromIdx + 1) % list.length;
    while (list[idx].packed) {
      idx = (idx + 1) % list.length;
    }
    return idx;
  };

  const getPrevActiveSeat = (list, fromIdx) => {
    let idx = (fromIdx - 1 + list.length) % list.length;
    while (list[idx].packed && idx !== fromIdx) {
      idx = (idx - 1 + list.length) % list.length;
    }
    return idx === fromIdx ? -1 : idx;
  };

  const handleSeeCards = () => {
    if (!seats[0] || seats[0].seen || showdownStage) return;
    soundFX.cardSnap();
    setSeats((prev) =>
      prev.map((s, i) => (i === 0 ? { ...s, seen: true, lastAction: "Seen" } : s))
    );
    setStatusText("Cards Seen! Play Chaal, Raise 2x, Side Show, or Pack.");
  };

  const handleAction = useCallback(
    (seatIdx, action, doubled = false) => {
      if (showdownStage || result) return;
      const actor = seats[seatIdx];
      if (!actor || actor.packed) return;

      let nextPot = pot;
      let nextStake = currentStake;
      let updated = [...seats];
      setSideShowNote("");

      if (action === "PACK") {
        soundFX.cardSnap();
        updated[seatIdx] = { ...actor, packed: true, lastAction: "Packed" };
      } else if (action === "CHAAL") {
        if (doubled && currentStake < MAX_STAKE) {
          nextStake = Math.min(MAX_STAKE, currentStake * 2);
        }
        const pay = actor.seen ? nextStake * 2 : nextStake;
        nextPot += pay;
        soundFX.chipClick();
        updated[seatIdx] = {
          ...actor,
          invested: actor.invested + pay,
          lastAction: `${actor.seen ? "Chaal" : "Blind"} ${pay}`,
        };
      } else if (action === "SIDESHOW") {
        const prevIdx = getPrevActiveSeat(updated, seatIdx);
        if (prevIdx !== -1 && updated[prevIdx].seen && actor.seen) {
          const pay = currentStake * 2;
          nextPot += pay;
          const myEval = evaluateThreeCardHand(actor.hand);
          const oppEval = evaluateThreeCardHand(updated[prevIdx].hand);

          if (myEval.score >= oppEval.score) {
            updated[prevIdx] = {
              ...updated[prevIdx],
              packed: true,
              lastAction: "Lost Side Show",
            };
            updated[seatIdx] = {
              ...actor,
              invested: actor.invested + pay,
              lastAction: "Won Side Show",
            };
            setSideShowNote(
              `Side Show: ${actor.shortName} (${myEval.label}) beat ${updated[prevIdx].shortName} (${oppEval.label})!`
            );
            soundFX.winFanfare();
          } else {
            updated[seatIdx] = {
              ...actor,
              packed: true,
              invested: actor.invested + pay,
              lastAction: "Lost Side Show",
            };
            setSideShowNote(
              `Side Show: ${updated[prevIdx].shortName} (${oppEval.label}) beat ${actor.shortName} (${myEval.label})!`
            );
            soundFX.loseTone();
          }
        }
      } else if (action === "SHOW") {
        const pay = actor.seen ? currentStake * 2 : currentStake;
        nextPot += pay;
        updated[seatIdx] = {
          ...actor,
          invested: actor.invested + pay,
          lastAction: `SHOW (${pay})`,
        };
        triggerShowdown(
          updated,
          nextPot,
          `${actor.isUser ? "You" : actor.shortName} Called SHOW`
        );
        return;
      }

      const stillIn = updated.filter((s) => !s.packed);
      setPot(nextPot);
      setCurrentStake(nextStake);
      setSeats(updated);
      setRaiseDouble(false);

      // Last player standing OR Pot Limit reached -> Reveal all active hands
      if (stillIn.length <= 1) {
        triggerShowdown(updated, nextPot, "All Others Packed");
        return;
      }
      if (nextPot >= POT_LIMIT) {
        triggerShowdown(updated, nextPot, "Pot Limit Reached — Forced Show");
        return;
      }

      const nextTurn = getNextActiveSeat(updated, seatIdx);
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      if (nextTurn === 0) {
        soundFX.turnAlert();
        setStatusText("Your Turn: Choose Blind/Chaal, Raise, or Pack");
      } else {
        setStatusText(`${updated[nextTurn].name} is deciding...`);
      }
    },
    [seats, pot, currentStake, showdownStage, result, triggerShowdown]
  );

  // User turn timer
  useEffect(() => {
    if (matching || result || showdownStage || turnIndex !== 0) return;
    const t = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) {
          handleAction(0, "PACK");
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [matching, result, showdownStage, turnIndex, handleAction]);

  // Opponents smooth turn logic
  useEffect(() => {
    if (matching || result || showdownStage || turnIndex === 0 || !seats[turnIndex]) {
      return;
    }

    const actor = seats[turnIndex];
    const timer = setTimeout(() => {
      const ev = evaluateThreeCardHand(actor.hand);
      const activeCount = seats.filter((s) => !s.packed).length;
      const roll = Math.random();

      // Occasionally inspect cards mid-hand if still blind
      if (!actor.seen && pot >= 350 && roll > 0.55) {
        setSeats((prev) =>
          prev.map((s, i) => (i === turnIndex ? { ...s, seen: true } : s))
        );
      }

      if (activeCount === 2 && pot >= 550 && roll > 0.45) {
        handleAction(turnIndex, "SHOW");
      } else if (actor.seen && ev.rank === 1 && currentStake >= 100 && roll > 0.42) {
        handleAction(turnIndex, "PACK");
      } else if (ev.rank >= 3 && currentStake < 200 && roll > 0.55) {
        handleAction(turnIndex, "CHAAL", true);
      } else {
        handleAction(turnIndex, "CHAAL", false);
      }
    }, 950);

    return () => clearTimeout(timer);
  }, [matching, result, showdownStage, turnIndex, seats, pot, currentStake, handleAction]);

  const user = seats[0];
  const activeCount = seats.filter((s) => !s.packed).length;
  const prevActiveIdx = seats.length ? getPrevActiveSeat(seats, 0) : -1;
  const canSideShow =
    activeCount >= 3 &&
    user?.seen &&
    prevActiveIdx !== -1 &&
    seats[prevActiveIdx]?.seen;

  const isUserTurn =
    !matching && !result && !showdownStage && turnIndex === 0 && user && !user.packed;

  const effectiveStake = raiseDouble
    ? Math.min(MAX_STAKE, currentStake * 2)
    : currentStake;
  const userPayAmount = user?.seen ? effectiveStake * 2 : effectiveStake;
  const userEval = user && (user.seen || showdownStage) ? evaluateThreeCardHand(user.hand) : null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Boot ${BOOT_AMOUNT} • Pot Limit ${POT_LIMIT}`}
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

      {/* Pro Oval Felt Arena */}
      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-5 gap-3">
        {/* Opponents Row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {seats.slice(1).map((opp, idx) => {
            const seatIdx = idx + 1;
            const active = !showdownStage && turnIndex === seatIdx;
            const isWinner =
              showdownStage === "REVEALING" && showdownSummary?.winner?.id === opp.id;
            const oppShowCards = !!showdownStage && !opp.packed;
            const oppEval = oppShowCards ? evaluateThreeCardHand(opp.hand) : null;

            return (
              <div
                key={opp.id}
                className={`relative rounded-2xl bg-black/50 border p-2 sm:p-2.5 flex flex-col items-center gap-1.5 transition ${
                  isWinner
                    ? "border-amber-400 ring-2 ring-amber-400 bg-amber-500/15"
                    : active
                    ? "border-amber-400 animate-turn-ring"
                    : opp.packed
                    ? "border-white/5 opacity-45"
                    : "border-white/15"
                }`}
              >
                {isWinner && (
                  <span className="absolute -top-2.5 rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[9px] font-black inline-flex items-center gap-0.5 shadow">
                    <Crown className="h-2.5 w-2.5" /> WINNER
                  </span>
                )}

                <div className="flex items-center gap-2 w-full">
                  <div
                    className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${opp.avatarColor} flex items-center justify-center text-[11px] font-black text-white`}
                  >
                    {opp.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">{opp.shortName}</p>
                    <p className="text-[9px] text-emerald-300 truncate">{opp.lastAction}</p>
                  </div>
                  {!opp.packed && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[8px] font-black ${
                        opp.seen && !opp.wasBlindAtShow
                          ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
                          : "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                      }`}
                    >
                      {opp.wasBlindAtShow ? "BLIND" : opp.seen ? "SEEN" : "BLIND"}
                    </span>
                  )}
                </div>

                {/* Opponent Cards — Flip Face-Up During Showdown! */}
                <div className="flex items-center -space-x-2.5 pt-0.5">
                  {opp.hand.map((c) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      faceDown={!oppShowCards}
                      size={oppShowCards ? "sm" : "xs"}
                      animate={oppShowCards ? "animate-deal" : ""}
                    />
                  ))}
                </div>

                {oppEval && (
                  <span className="rounded-full bg-black/70 border border-amber-400/50 px-2 py-0.5 text-[10px] font-black text-amber-300 text-center">
                    {oppEval.label}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Center Pot + Side Show / Showdown Reveal Banner */}
        <div className="flex flex-col items-center justify-center py-2 gap-2.5 text-center">
          <div className="rounded-full bg-black/70 border-2 border-amber-400/70 px-6 py-2 flex items-center gap-2.5 shadow-2xl">
            <Coins className="h-5 w-5 text-amber-400" />
            <div className="text-left">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-300">
                Table Pot
              </span>
              <span className="text-base sm:text-lg font-black text-amber-300 leading-none">
                {pot} Coins
              </span>
            </div>
            <span className="ml-2 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
              Stake: {currentStake}
            </span>
          </div>

          {sideShowNote && (
            <div className="rounded-xl bg-sky-950/90 border border-sky-400/50 px-4 py-1.5 text-xs font-bold text-sky-200 animate-deal">
              {sideShowNote}
            </div>
          )}

          {/* Live Showdown Banner While Cards Are Flipped Face-Up */}
          {showdownStage === "REVEALING" && showdownSummary && (
            <div className="rounded-2xl bg-black/85 border-2 border-amber-400 px-5 py-3 space-y-2 shadow-2xl animate-deal">
              <p className="text-sm sm:text-base font-black text-amber-300">
                {showdownSummary.reason} — All Cards Revealed!
              </p>
              <p className="text-xs text-white">
                <strong className="text-emerald-300">
                  {showdownSummary.userWon ? "You" : showdownSummary.winner.name}
                </strong>{" "}
                won with <strong>{showdownSummary.best.label}</strong>
              </p>
              <button
                onClick={() => openFinalResultModal(showdownSummary)}
                className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-1.5 text-xs font-black text-white"
              >
                Continue to Result <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* User Seat & Pro Teen Patti Action Bar */}
        {user && (
          <div
            className={`relative rounded-2xl bg-black/50 border p-3 sm:p-4 flex flex-col items-center gap-3 transition ${
              showdownStage === "REVEALING" && showdownSummary?.winner?.isUser
                ? "border-amber-400 ring-2 ring-amber-400 bg-amber-500/15"
                : isUserTurn
                ? "border-amber-400/70"
                : "border-white/15"
            }`}
          >
            <div className="flex items-center justify-between w-full text-xs">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">{user.name}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    user.seen
                      ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
                      : "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                  }`}
                >
                  {user.seen ? "SEEN" : "BLIND"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {userEval && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 font-bold text-emerald-300">
                    <Sparkles className="h-3 w-3" />
                    {userEval.label}
                  </span>
                )}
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

            {/* User 3 Cards with Pro "SEE" Overlay Button When Blind */}
            <div className="relative flex items-center justify-center gap-2.5 py-1">
              {user.hand.map((c) => (
                <PlayingCard
                  key={c.id}
                  card={c}
                  faceDown={!user.seen && !showdownStage}
                  size="lg"
                  animate={showdownStage === "REVEALING" ? "animate-deal" : ""}
                  onClick={!user.seen && !showdownStage ? handleSeeCards : undefined}
                />
              ))}

              {!user.seen && !showdownStage && !user.packed && (
                <button
                  onClick={handleSeeCards}
                  className="absolute inset-0 m-auto h-10 w-28 rounded-full gk-btn-gold font-black text-xs inline-flex items-center justify-center gap-1.5 shadow-2xl hover:scale-105 transition"
                >
                  <Eye className="h-4 w-4" />
                  SEE CARDS
                </button>
              )}
            </div>

            {/* Pro Bottom Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <button
                onClick={() => handleAction(0, "PACK")}
                disabled={!isUserTurn}
                className="rounded-xl bg-rose-900/90 hover:bg-rose-700 disabled:opacity-35 border border-rose-500/40 px-4 py-2.5 text-xs font-black text-white"
              >
                PACK
              </button>

              {/* Stake 1x / 2x Stepper + Blind/Chaal Button */}
              <div className="inline-flex items-center rounded-xl bg-emerald-500/15 border border-emerald-400/40 p-0.5">
                <button
                  onClick={() => setRaiseDouble(false)}
                  disabled={!isUserTurn || !raiseDouble}
                  className="h-9 w-8 rounded-lg bg-black/40 text-white flex items-center justify-center disabled:opacity-30 hover:bg-black/60"
                  title="Standard 1x Stake"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => handleAction(0, "CHAAL", raiseDouble)}
                  disabled={!isUserTurn}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 text-xs font-black text-slate-950 mx-0.5"
                >
                  {user.seen ? "CHAAL" : "BLIND"} {userPayAmount}
                  {raiseDouble ? " (2x)" : ""}
                </button>
                <button
                  onClick={() => setRaiseDouble(true)}
                  disabled={!isUserTurn || raiseDouble || currentStake >= MAX_STAKE}
                  className="h-9 w-8 rounded-lg bg-black/40 text-amber-300 flex items-center justify-center disabled:opacity-30 hover:bg-black/60"
                  title="Double 2x Stake"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Side Show (Authentic Rule: 3+ Active & Both Seen) */}
              {activeCount >= 3 && (
                <button
                  onClick={() => handleAction(0, "SIDESHOW")}
                  disabled={!isUserTurn || !canSideShow}
                  title={
                    canSideShow
                      ? "Compare cards with previous Seen player"
                      : "Available only when both you & previous player are Seen"
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-35 px-3.5 py-2.5 text-xs font-black text-white"
                >
                  <Swords className="h-3.5 w-3.5" />
                  SIDE SHOW
                </button>
              )}

              {/* SHOW (Available when exactly 2 players remain) */}
              {activeCount === 2 && (
                <button
                  onClick={() => handleAction(0, "SHOW")}
                  disabled={!isUserTurn}
                  className="rounded-xl gk-btn-primary disabled:opacity-35 px-5 py-2.5 text-xs font-black text-white shadow-lg"
                >
                  SHOW ({user.seen ? currentStake * 2 : currentStake})
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
