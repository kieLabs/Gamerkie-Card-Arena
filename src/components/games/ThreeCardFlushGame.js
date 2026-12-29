"use client";

import { useCallback, useState } from "react";
import { Coins, Sparkles, ArrowRight } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck, evaluateThreeCardHand } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const TOTAL_ROUNDS = 3;

export default function ThreeCardFlushGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [seats, setSeats] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("BET"); // BET | REVEAL
  const [roundNote, setRoundNote] = useState("");
  const [statusText, setStatusText] = useState("Matching 3 Card Flush table...");
  const [result, setResult] = useState(null);

  const dealRapidRound = useCallback((existingSeats, rNum) => {
    const deck = shuffleDeck(createDeck(rNum * 31));
    const dealtSeats = existingSeats.map((s) => ({
      ...s,
      hand: deck.splice(0, 3),
      action: "",
      folded: false,
    }));
    setSeats(dealtSeats);
    setRound(rNum);
    setPhase("BET");
    setRoundNote("");
    setStatusText(`Round ${rNum}/${TOTAL_ROUNDS}: Inspect your 3 cards — Call, Raise, or Fold!`);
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
          chips: 1000,
        },
        ...opps.map((o) => ({ ...o, isUser: false, chips: 1000 })),
      ];
      setMatching(false);
      setResult(null);
      dealRapidRound(initial, 1);
    },
    [deductCoins, game.entryCoins, playerName, dealRapidRound]
  );

  const resolveRapidRound = (userChoice) => {
    if (phase !== "BET" || result) return;
    soundFX.chipClick();

    const userBet = userChoice === "FOLD" ? 50 : userChoice === "RAISE" ? 250 : 100;
    let pot = 0;

    const evaluatedSeats = seats.map((s, idx) => {
      const ev = evaluateThreeCardHand(s.hand);
      if (idx === 0) {
        const pay = Math.min(s.chips, userBet);
        pot += pay;
        return {
          ...s,
          chips: s.chips - pay,
          folded: userChoice === "FOLD",
          action: userChoice === "FOLD" ? "Folded" : userChoice === "RAISE" ? "Raised 250" : "Called 100",
          eval: ev,
        };
      }
      // Opponents evaluate their 3 cards naturally
      const oppFold = ev.rank === 1 && Math.random() > 0.55;
      const oppBet = oppFold ? 50 : ev.rank >= 3 ? 250 : 100;
      const pay = Math.min(s.chips, oppBet);
      pot += pay;
      return {
        ...s,
        chips: s.chips - pay,
        folded: oppFold,
        action: oppFold ? "Folded" : oppBet === 250 ? "Raised 250" : "Called 100",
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
    setRoundNote(
      `${winner.isUser ? "You" : winner.shortName} won ${pot} chips with ${winner.eval.label}!`
    );
    if (winner.isUser) soundFX.winFanfare();
    else soundFX.cardSnap();

    if (round >= TOTAL_ROUNDS) {
      const ranked = [...finalSeats].sort((a, b) => b.chips - a.chips);
      const userWon = ranked[0].isUser;
      setTimeout(() => {
        if (userWon) {
          soundFX.winFanfare();
          recordMatch({ won: true, coinDelta: game.prizeCoins });
        } else {
          soundFX.loseTone();
          recordMatch({ won: false, coinDelta: 0 });
        }
        setResult({
          won: userWon,
          title: userWon ? "3 Card Flush Champion!" : `${ranked[0].name} Won`,
          subtitle: `Finished 3 Rapid Rounds with ${finalSeats[0].chips} chips.`,
          coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
          scoreboard: ranked.map((s) => ({
            name: s.name,
            score: `${s.chips} chips`,
            isUser: s.isUser,
          })),
        });
      }, 1150);
    }
  };

  const user = seats[0];
  const userEval = user?.hand?.length === 3 ? evaluateThreeCardHand(user.hand) : null;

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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-3 sm:p-5 gap-4">
        {/* Opponents */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {seats.slice(1).map((opp) => (
            <div
              key={opp.id}
              className="rounded-2xl bg-black/45 border border-white/15 p-2.5 flex flex-col items-center gap-2"
            >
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
              <div className="flex items-center -space-x-3">
                {(opp.hand || []).map((c) => (
                  <PlayingCard
                    key={c.id}
                    card={c}
                    faceDown={phase === "BET"}
                    size="xs"
                  />
                ))}
              </div>
              {phase === "REVEAL" && opp.eval && (
                <span className="text-[10px] font-bold text-emerald-300 text-center">
                  {opp.folded ? "Folded" : opp.eval.label}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Center Banner */}
        <div className="flex flex-col items-center justify-center py-4 gap-3 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/60 border border-amber-400/50 px-5 py-2 text-sm font-black text-amber-300">
            <Coins className="h-4 w-4 text-amber-400" />
            <span>Rapid 3-Card Clash • Round {round}/{TOTAL_ROUNDS}</span>
          </div>

          {phase === "REVEAL" && roundNote && (
            <div className="rounded-2xl bg-black/80 border border-emerald-400/50 px-5 py-3 space-y-2.5 animate-deal">
              <p className="text-sm font-black text-white">{roundNote}</p>
              {round < TOTAL_ROUNDS && (
                <button
                  onClick={() => dealRapidRound(seats, round + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-2 text-xs font-black text-white"
                >
                  Deal Round {round + 1} <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* User Hand & Rapid Actions */}
        {user && (
          <div className="rounded-2xl bg-black/45 border border-white/15 p-3 sm:p-4 flex flex-col items-center gap-3">
            <div className="flex items-center justify-between w-full text-xs">
              <span className="font-black text-white">
                {user.name} • <span className="text-amber-300">{user.chips} chips</span>
              </span>
              {userEval && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 font-bold text-emerald-300">
                  <Sparkles className="h-3 w-3" />
                  {userEval.label}
                </span>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              {(user.hand || []).map((c) => (
                <PlayingCard key={c.id} card={c} size="lg" animate="animate-deal" />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                onClick={() => resolveRapidRound("FOLD")}
                disabled={phase !== "BET"}
                className="rounded-xl bg-rose-900/80 hover:bg-rose-700 disabled:opacity-40 border border-rose-500/40 px-5 py-2.5 text-xs font-black text-white"
              >
                Fold (-50)
              </button>
              <button
                onClick={() => resolveRapidRound("CALL")}
                disabled={phase !== "BET"}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-6 py-2.5 text-xs font-black text-slate-950"
              >
                Call (100)
              </button>
              <button
                onClick={() => resolveRapidRound("RAISE")}
                disabled={phase !== "BET"}
                className="rounded-xl gk-btn-gold disabled:opacity-40 px-6 py-2.5 text-xs font-black"
              >
                Flush Raise (250)
              </button>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
