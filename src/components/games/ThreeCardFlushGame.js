"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Clock, Coins, Crown, Sparkles } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck, evaluateThreeCardHand } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const TOTAL_ROUNDS = 3;
const RAPID_SECONDS = 15;

function getSideBonus(rank) {
  if (rank === 6) return 400; // Trail
  if (rank === 5) return 250; // Pure Sequence
  if (rank === 4) return 150; // Sequence
  if (rank === 3) return 100; // Flush / Color
  return 0;
}

export default function ThreeCardFlushGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [seats, setSeats] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("BET"); // BET | REVEAL
  const [turnTimer, setTurnTimer] = useState(RAPID_SECONDS);
  const [roundWinnerId, setRoundWinnerId] = useState(null);
  const [roundNote, setRoundNote] = useState("");
  const [pendingFinal, setPendingFinal] = useState(null);
  const [statusText, setStatusText] = useState("Matching 3 Card Flush table...");
  const [result, setResult] = useState(null);

  const dealRapidRound = useCallback((existingSeats, rNum) => {
    const deck = shuffleDeck(createDeck(rNum * 37));
    const dealtSeats = existingSeats.map((s) => ({
      ...s,
      hand: deck.splice(0, 3),
      action: "",
      folded: false,
      eval: null,
    }));
    setSeats(dealtSeats);
    setRound(rNum);
    setPhase("BET");
    setTurnTimer(RAPID_SECONDS);
    setRoundWinnerId(null);
    setRoundNote("");
    setPendingFinal(null);
    setStatusText(
      `Round ${rNum}/${TOTAL_ROUNDS}: Instant 3-Card Clash — Call, Raise, Max, or Fold!`
    );
    soundFX.cardDeal();
  }, []);

  const handleMatched = useCallback(
    (opps) => {
      deductCoins(game.entryCoins);
      const initial = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
          chips: 1200,
        },
        ...opps.map((o) => ({ ...o, isUser: false, chips: 1200 })),
      ];
      setMatching(false);
      setResult(null);
      dealRapidRound(initial, 1);
    },
    [deductCoins, game.entryCoins, playerName, dealRapidRound]
  );

  const openFinalModal = useCallback(
    (finalData) => {
      if (!finalData || result) return;
      if (finalData.won) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: game.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }
      setResult(finalData);
    },
    [result, game.prizeCoins, recordMatch]
  );

  const resolveRapidRound = useCallback(
    (userChoice) => {
      if (phase !== "BET" || result) return;
      soundFX.chipClick();

      const userBet =
        userChoice === "FOLD"
          ? 50
          : userChoice === "MAX"
          ? 400
          : userChoice === "RAISE"
          ? 250
          : 100;

      let pot = 0;
      let userSideBonus = 0;

      const evaluatedSeats = seats.map((s, idx) => {
        const ev = evaluateThreeCardHand(s.hand);
        if (idx === 0) {
          const pay = Math.min(s.chips, userBet);
          pot += pay;
          if (userChoice !== "FOLD") {
            userSideBonus = getSideBonus(ev.rank);
          }
          return {
            ...s,
            chips: s.chips - pay + userSideBonus,
            folded: userChoice === "FOLD",
            action:
              userChoice === "FOLD"
                ? "Folded"
                : userChoice === "MAX"
                ? "Max 400"
                : userChoice === "RAISE"
                ? "Raised 250"
                : "Called 100",
            eval: ev,
          };
        }

        const oppFold = ev.rank === 1 && Math.random() > 0.52;
        const oppBet = oppFold ? 50 : ev.rank >= 4 ? 400 : ev.rank >= 3 ? 250 : 100;
        const pay = Math.min(s.chips, oppBet);
        pot += pay;
        return {
          ...s,
          chips: s.chips - pay,
          folded: oppFold,
          action: oppFold
            ? "Folded"
            : oppBet === 400
            ? "Max 400"
            : oppBet === 250
            ? "Raised 250"
            : "Called 100",
          eval: ev,
        };
      });

      const active = evaluatedSeats.filter((s) => !s.folded);
      const pool = active.length > 0 ? active : evaluatedSeats;
      let winner = pool[0];
      pool.forEach((s) => {
        if (s.eval.score > winner.eval.score) winner = s;
      });

      const finalSeats = evaluatedSeats.map((s) =>
        s.id === winner.id ? { ...s, chips: s.chips + pot } : s
      );

      setSeats(finalSeats);
      setPhase("REVEAL");
      setRoundWinnerId(winner.id);
      const bonusNote = userSideBonus > 0 ? ` (+${userSideBonus} Flush Bonus!)` : "";
      setRoundNote(
        `${winner.isUser ? "You" : winner.shortName} won ${pot} chips with ${
          winner.eval.label
        }!${bonusNote}`
      );

      if (winner.isUser) soundFX.winFanfare();
      else soundFX.cardSnap();

      if (round >= TOTAL_ROUNDS) {
        const ranked = [...finalSeats].sort((a, b) => b.chips - a.chips);
        const userWon = ranked[0].isUser;
        setPendingFinal({
          won: userWon,
          title: userWon ? "3 Card Flush Champion!" : `${ranked[0].name} Won`,
          subtitle: `3-Round Total: ${finalSeats[0].chips} chips`,
          coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
          scoreboard: ranked.map((s) => ({
            name: s.name,
            score: `${s.chips} chips`,
            isUser: s.isUser,
          })),
        });
      }
    },
    [phase, result, seats, round, game.entryCoins, game.prizeCoins]
  );

  // Auto-open Final Result after 3.2s of Round 3 Showdown reveal
  useEffect(() => {
    if (!pendingFinal || result) return;
    const t = setTimeout(() => openFinalModal(pendingFinal), 3200);
    return () => clearTimeout(t);
  }, [pendingFinal, result, openFinalModal]);

  // Rapid 15s Turn Timer
  useEffect(() => {
    if (matching || result || phase !== "BET") return;
    const t = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) {
          resolveRapidRound("CALL");
          return RAPID_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [matching, result, phase, resolveRapidRound]);

  const user = seats[0];
  const userEval = user?.hand?.length === 3 ? evaluateThreeCardHand(user.hand) : null;
  const sideBonusPreview = userEval ? getSideBonus(userEval.rank) : 0;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Round ${round}/${TOTAL_ROUNDS}`}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-4 gap-3">
        {/* Opponents */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {seats.slice(1).map((opp) => {
            const isWinner = phase === "REVEAL" && roundWinnerId === opp.id;
            return (
              <div
                key={opp.id}
                className={`relative rounded-2xl bg-black/50 border p-2 sm:p-2.5 flex flex-col items-center gap-1.5 transition ${
                  isWinner
                    ? "border-amber-400 ring-2 ring-amber-400 bg-amber-500/15"
                    : opp.folded
                    ? "border-white/5 opacity-50"
                    : "border-white/15"
                }`}
              >
                {isWinner && (
                  <span className="absolute -top-2.5 rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[9px] font-black inline-flex items-center gap-0.5">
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
                    <p className="text-[10px] text-amber-300 font-bold">{opp.chips} chips</p>
                  </div>
                </div>

                <div className="flex items-center -space-x-2.5">
                  {(opp.hand || []).map((c) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      faceDown={phase === "BET" || opp.folded}
                      size={phase === "REVEAL" && !opp.folded ? "sm" : "xs"}
                      animate={phase === "REVEAL" && !opp.folded ? "animate-deal" : ""}
                    />
                  ))}
                </div>

                {phase === "REVEAL" && opp.eval && (
                  <span className="rounded-full bg-black/75 border border-white/15 px-2 py-0.5 text-[9px] font-bold text-emerald-300 text-center">
                    {opp.folded ? "Folded" : opp.eval.label}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Center Info & Reveal Banner */}
        <div className="flex flex-col items-center justify-center py-2 gap-2.5 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/65 border border-amber-400/50 px-5 py-1.5 text-xs sm:text-sm font-black text-amber-300">
            <Coins className="h-4 w-4 text-amber-400" />
            <span>3-Card Flush Clash • Round {round}/{TOTAL_ROUNDS}</span>
          </div>
          <p className="text-[10px] text-emerald-200/80">
            Flush Bonus: Color +100 • Seq +150 • Pure Seq +250 • Trail +400
          </p>

          {phase === "REVEAL" && roundNote && (
            <div className="rounded-2xl bg-black/85 border-2 border-amber-400 px-5 py-3 space-y-2 animate-deal">
              <p className="text-xs sm:text-sm font-black text-white">{roundNote}</p>
              {round < TOTAL_ROUNDS ? (
                <button
                  onClick={() => dealRapidRound(seats, round + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-2 text-xs font-black text-white"
                >
                  Deal Round {round + 1} <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                pendingFinal && (
                  <button
                    onClick={() => openFinalModal(pendingFinal)}
                    className="inline-flex items-center gap-1.5 rounded-xl gk-btn-gold px-5 py-2 text-xs font-black"
                  >
                    View Final Result <ArrowRight className="h-4 w-4" />
                  </button>
                )
              )}
            </div>
          )}
        </div>

        {/* User Hand & Rapid Actions */}
        {user && (
          <div
            className={`rounded-2xl bg-black/50 border p-3 sm:p-4 flex flex-col items-center gap-3 ${
              phase === "REVEAL" && roundWinnerId === "user"
                ? "border-amber-400 ring-2 ring-amber-400 bg-amber-500/15"
                : "border-white/15"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between w-full gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">
                  {user.name} • <span className="text-amber-300">{user.chips} chips</span>
                </span>
                {phase === "BET" && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-black ${
                      turnTimer <= 5
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-amber-400/20 text-amber-300"
                    }`}
                  >
                    <Clock className="h-3 w-3" /> {turnTimer}s
                  </span>
                )}
              </div>

              {userEval && (
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 font-bold text-emerald-300">
                    <Sparkles className="h-3 w-3" />
                    {userEval.label}
                  </span>
                  {sideBonusPreview > 0 && (
                    <span className="rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[10px] font-black">
                      +{sideBonusPreview} BONUS
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              {(user.hand || []).map((c) => (
                <PlayingCard key={c.id} card={c} size="lg" animate="animate-deal" />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                onClick={() => resolveRapidRound("FOLD")}
                disabled={phase !== "BET"}
                className="rounded-xl bg-rose-900/90 hover:bg-rose-700 disabled:opacity-35 border border-rose-500/40 px-4 py-2 text-xs font-black text-white"
              >
                Fold (-50)
              </button>
              <button
                onClick={() => resolveRapidRound("CALL")}
                disabled={phase !== "BET"}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 px-5 py-2 text-xs font-black text-slate-950"
              >
                Call (100)
              </button>
              <button
                onClick={() => resolveRapidRound("RAISE")}
                disabled={phase !== "BET" || user.chips < 250}
                className="rounded-xl gk-btn-gold disabled:opacity-35 px-5 py-2 text-xs font-black"
              >
                Raise (250)
              </button>
              <button
                onClick={() => resolveRapidRound("MAX")}
                disabled={phase !== "BET" || user.chips < 400}
                className="rounded-xl gk-btn-primary disabled:opacity-35 px-5 py-2 text-xs font-black text-white"
              >
                Max Flush (400)
              </button>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
