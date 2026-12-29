"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, Flame, Zap, AlertTriangle } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const ROUND_SECONDS = 180;
const MAX_BUSTS = 3;

function calcColumn21Total(cards) {
  let total = 0;
  let aces = 0;
  cards.forEach((c) => {
    if (c.rank === "A") {
      aces++;
      total += 11;
    } else if (["K", "Q", "J"].includes(c.rank)) {
      total += 10;
    } else {
      total += Number(c.rank);
    }
  });
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

export default function Puzzle21Game({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [rival, setRival] = useState(null);
  const [deck, setDeck] = useState([]);
  const [columns, setColumns] = useState([[], [], [], [], []]);
  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [busts, setBusts] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [feedback, setFeedback] = useState("Tap any column to drop the active card!");
  const [result, setResult] = useState(null);

  const startDuel = useCallback(
    (opp) => {
      deductCoins(game.entryCoins);
      setRival(opp);
      setDeck(shuffleDeck(createDeck(Date.now())));
      setColumns([[], [], [], [], []]);
      setScore(0);
      setRivalScore(0);
      setStreak(0);
      setBusts(0);
      setTimeLeft(ROUND_SECONDS);
      setFeedback("Hit exact 21 or 5 cards under 21 to clear columns!");
      setResult(null);
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins]
  );

  const handleMatched = useCallback(
    (opps) => {
      setMatching(false);
      startDuel(opps[0]);
    },
    [startDuel]
  );

  const finishDuel = useCallback(
    (finalUserScore, finalRivalScore, reason) => {
      if (result) return;
      const userWon = finalUserScore >= finalRivalScore;
      if (userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: game.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }
      setResult({
        won: userWon,
        title: userWon ? "21 Puzzle Winner!" : `${rival?.shortName} Outscored You`,
        subtitle: `${reason} • Final Score: ${finalUserScore} vs ${finalRivalScore}`,
        coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
        scoreboard: [
          { name: playerName, score: `${finalUserScore} pts`, isUser: true },
          { name: rival?.name || "Challenger", score: `${finalRivalScore} pts` },
        ].sort((a, b) => parseInt(b.score, 10) - parseInt(a.score, 10)),
      });
    },
    [result, rival, game.entryCoins, game.prizeCoins, playerName, recordMatch]
  );

  // Countdown + Live Rival Score Progression
  useEffect(() => {
    if (matching || result) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
      // Natural rival score ticks every ~3 seconds
      if (Math.random() < 0.28) {
        setRivalScore((rs) => rs + (Math.random() > 0.65 ? 250 : 80));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [matching, result]);

  useEffect(() => {
    if (!matching && !result && timeLeft === 0) {
      finishDuel(score, rivalScore, "Time's Up!");
    }
  }, [timeLeft, matching, result, score, rivalScore, finishDuel]);

  const handleDropInColumn = (colIdx) => {
    if (matching || result || deck.length === 0) return;

    const currentCard = deck[0];
    const remainingDeck = deck.slice(1);
    const updatedCol = [...columns[colIdx], currentCard];
    const total = calcColumn21Total(updatedCol);

    let nextCols = columns.map((c, i) => (i === colIdx ? updatedCol : c));
    let nextScore = score;
    let nextStreak = streak;
    let nextBusts = busts;

    if (total === 21) {
      const bonus = 400 + nextStreak * 150;
      nextScore += bonus;
      nextStreak += 1;
      nextCols[colIdx] = [];
      soundFX.winFanfare();
      setFeedback(`BOOM! Exact 21 Clear (+${bonus} pts • ${nextStreak}x Streak)`);
    } else if (updatedCol.length === 5 && total < 21) {
      const bonus = 500 + nextStreak * 150;
      nextScore += bonus;
      nextStreak += 1;
      nextCols[colIdx] = [];
      soundFX.winFanfare();
      setFeedback(`5-Card Charlie Clear! (+${bonus} pts)`);
    } else if (total > 21) {
      nextBusts += 1;
      nextStreak = 0;
      nextCols[colIdx] = [];
      soundFX.loseTone();
      setFeedback(`Column Busted (${total})! Busts: ${nextBusts}/${MAX_BUSTS}`);
    } else {
      nextScore += 25;
      soundFX.cardSnap();
      setFeedback(`Placed ${currentCard.rank} in Column ${colIdx + 1} (Total: ${total})`);
    }

    setDeck(remainingDeck);
    setColumns(nextCols);
    setScore(nextScore);
    setStreak(nextStreak);
    setBusts(nextBusts);

    if (nextBusts >= MAX_BUSTS) {
      finishDuel(nextScore, rivalScore + 200, "3 Busts Reached");
    } else if (remainingDeck.length === 0) {
      const timeBonus = timeLeft * 4;
      finishDuel(nextScore + timeBonus, rivalScore, `Deck Cleared! (+${timeBonus} time bonus)`);
    }
  };

  const mins = Math.floor(timeLeft / 60);
  const secs = String(timeLeft % 60).padStart(2, "0");
  const activeCard = deck[0] || null;
  const nextPreview = deck[1] || null;

  return (
    <GameShell
      game={game}
      statusText={feedback}
      roundLabel={`${mins}:${secs} left`}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-blue p-3 sm:p-5 gap-4">
        {/* Top Live Scoreboard */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-2xl bg-black/50 border border-amber-400/40 p-2.5 text-center">
            <p className="text-[10px] text-amber-300 font-bold">{playerName}</p>
            <p className="text-lg font-mono font-black text-white">{score}</p>
          </div>
          <div className="rounded-2xl bg-black/50 border border-white/15 p-2.5 flex flex-col items-center justify-center">
            <span className="inline-flex items-center gap-1 text-sm font-mono font-black text-emerald-300">
              <Clock className="h-4 w-4" />
              {mins}:{secs}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-rose-300 mt-0.5">
              <AlertTriangle className="h-3 w-3" /> Busts: {busts}/{MAX_BUSTS}
            </span>
          </div>
          <div className="rounded-2xl bg-black/50 border border-rose-400/40 p-2.5 text-center">
            <p className="truncate text-[10px] text-rose-300 font-bold">
              {rival?.shortName || "Challenger"}
            </p>
            <p className="text-lg font-mono font-black text-white">{rivalScore}</p>
          </div>
        </div>

        {/* 5 Playable Columns */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-3 flex-1 items-start pt-2">
          {columns.map((col, idx) => {
            const total = calcColumn21Total(col);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleDropInColumn(idx)}
                className="group flex flex-col items-center rounded-2xl border-2 border-dashed border-white/20 hover:border-amber-400 bg-black/25 hover:bg-black/40 p-1.5 sm:p-2 min-h-[210px] sm:min-h-[250px] transition"
              >
                <span
                  className={`mb-2 rounded-full px-2.5 py-0.5 text-xs font-black ${
                    total >= 18
                      ? "bg-amber-400 text-slate-950"
                      : "bg-white/10 text-slate-200"
                  }`}
                >
                  {total}/21
                </span>

                <div className="flex flex-col -space-y-12 sm:-space-y-14 items-center">
                  {col.map((c) => (
                    <PlayingCard key={c.id} card={c} size="sm" animate="animate-play" />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Card Deck Bar */}
        <div className="rounded-2xl bg-black/55 border border-white/15 p-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-bold text-amber-300 mb-1">
                ACTIVE CARD
              </span>
              {activeCard ? (
                <PlayingCard card={activeCard} size="md" animate="animate-deal" />
              ) : (
                <div className="w-14 h-20 rounded-lg border border-white/15" />
              )}
            </div>
            {nextPreview && (
              <div className="hidden sm:flex flex-col items-center opacity-70">
                <span className="text-[10px] font-bold text-slate-400 mb-1">NEXT</span>
                <PlayingCard card={nextPreview} size="sm" />
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-1 font-black text-amber-300">
              <Flame className="h-3.5 w-3.5" />
              Streak: {streak}x
            </span>
            <span className="inline-flex items-center gap-1 text-slate-300 font-semibold">
              <Zap className="h-3.5 w-3.5 text-sky-400" />
              Cards Left: {deck.length}
            </span>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
