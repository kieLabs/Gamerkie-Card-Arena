"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Flag,
  Flame,
  Repeat,
  RotateCcw,
  Zap,
} from "lucide-react";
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
  const [holdCard, setHoldCard] = useState(null);
  const [columns, setColumns] = useState([[], [], [], [], []]);
  const [undoStack, setUndoStack] = useState([]);
  const [undosLeft, setUndosLeft] = useState(2);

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
      setHoldCard(null);
      setColumns([[], [], [], [], []]);
      setUndoStack([]);
      setUndosLeft(2);
      setScore(0);
      setRivalScore(0);
      setStreak(0);
      setBusts(0);
      setTimeLeft(ROUND_SECONDS);
      setFeedback("Hit 21, Blackjack (A+10), or 5-Card Stack! Use HOLD to save tricky cards.");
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

  // Countdown + Live Rival Score
  useEffect(() => {
    if (matching || result) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
      if (Math.random() < 0.29) {
        setRivalScore((rs) => rs + (Math.random() > 0.68 ? 260 : 85));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [matching, result]);

  useEffect(() => {
    if (!matching && !result && timeLeft === 0) {
      finishDuel(score, rivalScore, "Time's Up!");
    }
  }, [timeLeft, matching, result, score, rivalScore, finishDuel]);

  // HOLD / SWAP Active Card
  const handleHoldSwap = () => {
    if (matching || result || deck.length === 0) return;
    soundFX.chipClick();
    if (!holdCard) {
      const [first, ...rest] = deck;
      setHoldCard(first);
      setDeck(rest);
      setFeedback(`Stored ${first.rank} in HOLD slot! Tap HOLD anytime to swap it back.`);
    } else {
      const [first, ...rest] = deck;
      setDeck([holdCard, ...rest]);
      setHoldCard(first);
      setFeedback(`Swapped ${holdCard.rank} into play & held ${first.rank}!`);
    }
  };

  // Undo Last Drop
  const handleUndo = () => {
    if (undosLeft <= 0 || undoStack.length === 0 || result) return;
    const prev = undoStack[undoStack.length - 1];
    setDeck(prev.deck);
    setColumns(prev.columns);
    setScore(prev.score);
    setStreak(prev.streak);
    setBusts(prev.busts);
    setUndoStack((s) => s.slice(0, -1));
    setUndosLeft((u) => u - 1);
    soundFX.cardSnap();
    setFeedback(`Undid last move! (${undosLeft - 1} Undos remaining)`);
  };

  const handleDropInColumn = (colIdx) => {
    if (matching || result || deck.length === 0) return;

    // Save snapshot for Undo
    setUndoStack((prev) => [
      ...prev.slice(-4),
      {
        deck,
        columns: columns.map((c) => [...c]),
        score,
        streak,
        busts,
      },
    ]);

    const currentCard = deck[0];
    const remainingDeck = deck.slice(1);
    const updatedCol = [...columns[colIdx], currentCard];
    const total = calcColumn21Total(updatedCol);

    const nextCols = columns.map((c, i) => (i === colIdx ? updatedCol : c));
    let nextScore = score;
    let nextStreak = streak;
    let nextBusts = busts;

    if (total === 21) {
      const isBlackjack = updatedCol.length === 2;
      const base = isBlackjack ? 550 : 400;
      const bonus = base + nextStreak * 150;
      nextScore += bonus;
      nextStreak += 1;
      nextCols[colIdx] = [];
      soundFX.winFanfare();
      setFeedback(
        isBlackjack
          ? `NATURAL BLACKJACK 21! (+${bonus} pts • ${nextStreak}x Streak)`
          : `EXACT 21 CLEAR! (+${bonus} pts • ${nextStreak}x Streak)`
      );
    } else if (updatedCol.length === 5 && total < 21) {
      const bonus = 500 + nextStreak * 150;
      nextScore += bonus;
      nextStreak += 1;
      nextCols[colIdx] = [];
      soundFX.winFanfare();
      setFeedback(`5-CARD CHARLIE CLEAR! (+${bonus} pts • ${nextStreak}x Streak)`);
    } else if (total > 21) {
      nextBusts += 1;
      nextStreak = 0;
      nextCols[colIdx] = [];
      soundFX.loseTone();
      setFeedback(`Column Busted (${total})! Busts: ${nextBusts}/${MAX_BUSTS}`);
    } else {
      nextScore += 25;
      soundFX.cardSnap();
      setFeedback(`Column ${colIdx + 1} is now ${total}/21`);
    }

    // If main deck is empty but a card is still sitting in HOLD, pull it into play automatically
    let finalDeck = remainingDeck;
    if (finalDeck.length === 0 && holdCard) {
      finalDeck = [holdCard];
      setHoldCard(null);
    }

    setDeck(finalDeck);
    setColumns(nextCols);
    setScore(nextScore);
    setStreak(nextStreak);
    setBusts(nextBusts);

    if (nextBusts >= MAX_BUSTS) {
      finishDuel(nextScore, rivalScore + 180, "3 Busts Reached");
    } else if (finalDeck.length === 0) {
      const timeBonus = timeLeft * 5;
      finishDuel(
        nextScore + timeBonus,
        rivalScore,
        `Entire Deck Cleared! (+${timeBonus} Time Bonus)`
      );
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
      roundLabel={`${mins}:${secs} • Left ${deck.length + (holdCard ? 1 : 0)}`}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-blue p-2.5 sm:p-4 gap-3">
        {/* Top Live Scoreboard */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-2xl bg-black/50 border border-amber-400/40 p-2 text-center">
            <p className="text-[10px] text-amber-300 font-bold">{playerName}</p>
            <p className="text-lg font-mono font-black text-white">{score}</p>
          </div>
          <div className="rounded-2xl bg-black/50 border border-white/15 p-2 flex flex-col items-center justify-center">
            <span className="inline-flex items-center gap-1 text-sm font-mono font-black text-emerald-300">
              <Clock className="h-4 w-4" />
              {mins}:{secs}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-rose-300 mt-0.5">
              <AlertTriangle className="h-3 w-3" /> Busts: {busts}/{MAX_BUSTS}
            </span>
          </div>
          <div className="rounded-2xl bg-black/50 border border-rose-400/40 p-2 text-center">
            <p className="truncate text-[10px] text-rose-300 font-bold">
              {rival?.shortName || "Challenger"}
            </p>
            <p className="text-lg font-mono font-black text-white">{rivalScore}</p>
          </div>
        </div>

        {/* 5 Playable Columns */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-3 flex-1 items-start pt-1">
          {columns.map((col, idx) => {
            const total = calcColumn21Total(col);
            const near21 = total >= 16 && total < 21;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleDropInColumn(idx)}
                className={`group flex flex-col items-center rounded-2xl border-2 border-dashed p-1.5 sm:p-2 min-h-[195px] sm:min-h-[240px] transition ${
                  near21
                    ? "border-amber-400/80 bg-amber-500/10"
                    : "border-white/20 hover:border-amber-400 bg-black/25 hover:bg-black/40"
                }`}
              >
                <span
                  className={`mb-2 rounded-full px-2 py-0.5 text-[11px] font-black ${
                    near21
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

        {/* Active Card + HOLD/SWAP Slot + Undo/Submit */}
        <div className="rounded-2xl bg-black/55 border border-white/15 p-2.5 sm:p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4">
            {/* Active Card */}
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-black text-amber-300 mb-1">PLAYING</span>
              {activeCard ? (
                <PlayingCard card={activeCard} size="md" animate="animate-deal" />
              ) : (
                <div className="w-14 h-20 rounded-lg border border-white/15" />
              )}
            </div>

            {/* HOLD / SWAP Slot */}
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-black text-sky-300 mb-1">HOLD / SWAP</span>
              {holdCard ? (
                <div className="relative">
                  <PlayingCard
                    card={holdCard}
                    size="md"
                    playable
                    className="ring-2 ring-sky-400"
                    onClick={handleHoldSwap}
                  />
                  <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-sky-500 text-slate-950 px-1.5 text-[8px] font-black">
                    SWAP
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleHoldSwap}
                  disabled={deck.length <= 1}
                  className="w-14 h-20 sm:w-[68px] sm:h-24 rounded-lg border-2 border-dashed border-sky-400/60 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-35 flex flex-col items-center justify-center text-sky-300 text-[10px] font-black gap-1"
                >
                  <Repeat className="h-4 w-4" />
                  <span>HOLD</span>
                </button>
              )}
            </div>

            {/* Next Card Preview */}
            {nextPreview && (
              <div className="hidden sm:flex flex-col items-center opacity-70">
                <span className="text-[9px] font-bold text-slate-400 mb-1">NEXT</span>
                <PlayingCard card={nextPreview} size="sm" />
              </div>
            )}
          </div>

          {/* Right Controls & Streak */}
          <div className="flex flex-col items-end gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 font-black text-amber-300">
                <Flame className="h-3.5 w-3.5" /> {streak}x
              </span>
              <span className="inline-flex items-center gap-1 text-slate-300 font-semibold">
                <Zap className="h-3.5 w-3.5 text-sky-400" /> {deck.length} left
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleUndo}
                disabled={undosLeft <= 0 || undoStack.length === 0}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 border border-white/15 px-3 py-1.5 text-xs font-bold text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Undo ({undosLeft})
              </button>
              <button
                onClick={() => finishDuel(score, rivalScore, "Submitted Score")}
                className="inline-flex items-center gap-1 rounded-xl gk-btn-gold px-3.5 py-1.5 text-xs font-black"
              >
                <Flag className="h-3.5 w-3.5" />
                Finish
              </button>
            </div>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
