"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Flag,
  Flame,
  Repeat,
  RotateCcw,
  Target,
  Zap,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const PUZZLE21_MODES = [
  {
    id: "classic3m",
    name: "3-Min Duel",
    tag: "1v1 • 3:00",
    desc: "Classic 1v1 21-stack race. Natural Blackjack (+550) & 5-Card Charlie (+500)!",
    entryCoins: 200,
    prizeCoins: 380,
    opponents: 1,
    seconds: 180,
    maxBusts: 3,
    soloTarget: 0,
  },
  {
    id: "blitz2m",
    name: "2-Min Blitz",
    tag: "1v1 • Fast",
    desc: "High-speed 2-minute showdown with 2-bust limit & higher prize!",
    entryCoins: 300,
    prizeCoins: 580,
    opponents: 1,
    seconds: 120,
    maxBusts: 2,
    soloTarget: 0,
  },
  {
    id: "solo",
    name: "Solo Pro",
    tag: "Target 2500",
    desc: "Solo puzzle mastery! Score 2,500+ pts or clear all 52 cards to win.",
    entryCoins: 150,
    prizeCoins: 320,
    opponents: 0,
    seconds: 240,
    maxBusts: 3,
    soloTarget: 2500,
  },
];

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

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(PUZZLE21_MODES[0]);
  const [rival, setRival] = useState(null);

  const [deck, setDeck] = useState([]);
  const [holdCard, setHoldCard] = useState(null);
  const [columns, setColumns] = useState([[], [], [], [], []]);
  const [undoStack, setUndoStack] = useState([]);
  const [undosLeft, setUndosLeft] = useState(3);

  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [busts, setBusts] = useState(0);
  const [timeLeft, setTimeLeft] = useState(180);
  const [feedback, setFeedback] = useState("Choose a 21 Puzzle mode...");
  const [result, setResult] = useState(null);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      setActiveMode(mode);
      setRival(opponents[0] || null);
      setDeck(shuffleDeck(createDeck(Date.now())));
      setHoldCard(null);
      setColumns([[], [], [], [], []]);
      setUndoStack([]);
      setUndosLeft(3);
      setScore(0);
      setRivalScore(0);
      setStreak(0);
      setBusts(0);
      setTimeLeft(mode.seconds);
      setResult(null);
      setSetupOpen(false);
      setFeedback("Tap any column to drop the active card — build 21s & streaks!");
      soundFX.cardDeal();
    },
    [deductCoins]
  );

  const finishMatch = useCallback(
    (finalUserScore, finalRivalScore, reason, clearedAll = false) => {
      if (result) return;
      const isSolo = activeMode.opponents === 0;
      const userWon = isSolo
        ? clearedAll || finalUserScore >= activeMode.soloTarget
        : finalUserScore >= finalRivalScore;

      if (userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }

      setResult({
        won: userWon,
        title: userWon
          ? isSolo
            ? "Solo 21 Mastered!"
            : "21 Puzzle Winner!"
          : isSolo
          ? "Target Missed"
          : `${rival?.shortName} Outscored You`,
        subtitle: isSolo
          ? `${reason} • Score: ${finalUserScore} / Target ${activeMode.soloTarget}`
          : `${reason} • Final: ${finalUserScore} vs ${finalRivalScore}`,
        coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
        scoreboard: isSolo
          ? [
              { name: playerName, score: `${finalUserScore} pts`, isUser: true },
              { name: "Solo Target", score: `${activeMode.soloTarget} pts` },
            ]
          : [
              { name: playerName, score: `${finalUserScore} pts`, isUser: true },
              { name: rival?.name || "Challenger", score: `${finalRivalScore} pts` },
            ].sort((a, b) => parseInt(b.score, 10) - parseInt(a.score, 10)),
      });
    },
    [result, activeMode, rival, playerName, recordMatch]
  );

  // Clean Decoupled Countdown & Realistic Rival Pacing
  useEffect(() => {
    if (setupOpen || result) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
      if (activeMode.opponents > 0) {
        setRivalScore((rs) => {
          const r = Math.random();
          if (r < 0.16) return rs + 240; // Rival clears a 21
          if (r < 0.34) return rs + 55; // Rival stacks cards
          return rs;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [setupOpen, result, activeMode.opponents]);

  useEffect(() => {
    if (!setupOpen && !result && timeLeft === 0) {
      finishMatch(score, rivalScore, "Time's Up!");
    }
  }, [timeLeft, setupOpen, result, score, rivalScore, finishMatch]);

  // Save complete atomic snapshot (INCLUDING holdCard!)
  const pushUndoSnapshot = () => {
    setUndoStack((prev) => [
      ...prev.slice(-5),
      {
        deck: [...deck],
        holdCard,
        columns: columns.map((c) => [...c]),
        score,
        streak,
        busts,
      },
    ]);
  };

  // Fixed HOLD / SWAP (Saves Undo Snapshot too!)
  const handleHoldSwap = () => {
    if (setupOpen || result || deck.length === 0) return;
    if (!holdCard && deck.length <= 1) return;

    pushUndoSnapshot();
    soundFX.chipClick();
    if (!holdCard) {
      const [first, ...rest] = deck;
      setHoldCard(first);
      setDeck(rest);
      setFeedback(`Stored ${first.rank} in HOLD slot! Tap anytime to swap.`);
    } else {
      const [first, ...rest] = deck;
      setDeck([holdCard, ...rest]);
      setHoldCard(first);
      setFeedback(`Swapped ${holdCard.rank} into play & held ${first.rank}!`);
    }
  };

  // Fixed Undo (Restores holdCard + deck + columns + busts cleanly)
  const handleUndo = () => {
    if (undosLeft <= 0 || undoStack.length === 0 || result) return;
    const snap = undoStack[undoStack.length - 1];
    setDeck(snap.deck);
    setHoldCard(snap.holdCard);
    setColumns(snap.columns);
    setScore(snap.score);
    setStreak(snap.streak);
    setBusts(snap.busts);
    setUndoStack((s) => s.slice(0, -1));
    setUndosLeft((u) => u - 1);
    soundFX.cardSnap();
    setFeedback(`Undid last move! (${undosLeft - 1} Undos left)`);
  };

  const handleDropInColumn = (colIdx) => {
    if (setupOpen || result || deck.length === 0) return;

    pushUndoSnapshot();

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
          ? `BLACKJACK 21! +${bonus} pts (${nextStreak}x Streak)`
          : `EXACT 21 CLEAR! +${bonus} pts (${nextStreak}x Streak)`
      );
    } else if (updatedCol.length === 5 && total < 21) {
      const bonus = 500 + nextStreak * 150;
      nextScore += bonus;
      nextStreak += 1;
      nextCols[colIdx] = [];
      soundFX.winFanfare();
      setFeedback(`5-CARD CHARLIE! +${bonus} pts (${nextStreak}x Streak)`);
    } else if (total > 21) {
      nextBusts += 1;
      nextStreak = 0;
      nextCols[colIdx] = [];
      soundFX.loseTone();
      setFeedback(`Busted (${total})! Busts: ${nextBusts}/${activeMode.maxBusts}`);
    } else {
      nextScore += 25;
      soundFX.cardSnap();
      setFeedback(`Col ${colIdx + 1}: ${total}/21`);
    }

    let finalDeck = remainingDeck;
    let nextHold = holdCard;
    if (finalDeck.length === 0 && nextHold) {
      finalDeck = [nextHold];
      nextHold = null;
    }

    setDeck(finalDeck);
    setHoldCard(nextHold);
    setColumns(nextCols);
    setScore(nextScore);
    setStreak(nextStreak);
    setBusts(nextBusts);

    if (nextBusts >= activeMode.maxBusts) {
      finishMatch(
        nextScore,
        rivalScore + 150,
        `${activeMode.maxBusts} Busts Reached`,
        false
      );
    } else if (finalDeck.length === 0) {
      const timeBonus = timeLeft * 5;
      finishMatch(
        nextScore + timeBonus,
        rivalScore,
        `52-Card Deck Cleared! (+${timeBonus} Time Bonus)`,
        true
      );
    }
  };

  const mins = Math.floor(timeLeft / 60);
  const secs = String(timeLeft % 60).padStart(2, "0");
  const activeCard = deck[0] || null;
  const nextPreview = deck[1] || null;
  const cardsRemaining = deck.length + (holdCard ? 1 : 0);

  return (
    <GameShell
      game={game}
      statusText={feedback}
      roundLabel={`${mins}:${secs} • Left ${cardsRemaining}`}
      result={result}
      onPlayAgain={() => setSetupOpen(true)}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={PUZZLE21_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      {/* Fixed-Viewport Zero-Scroll Board */}
      <div className="flex-1 min-h-0 flex flex-col justify-between rounded-2xl gk-felt-blue p-1.5 sm:p-2.5 gap-1.5 overflow-hidden">
        {/* Ultra-Compact Top HUD Bar */}
        <div className="shrink-0 grid grid-cols-3 gap-1.5 text-[10px] sm:text-xs">
          <div className="rounded-xl bg-black/55 border border-amber-400/40 px-2 py-1 flex items-center justify-between">
            <span className="truncate font-bold text-amber-300">{playerName}</span>
            <span className="font-mono font-black text-white text-xs sm:text-sm">
              {score}
            </span>
          </div>

          <div className="rounded-xl bg-black/55 border border-white/15 px-2 py-1 flex items-center justify-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1 font-mono font-black text-emerald-300">
              <Clock className="h-3 w-3" /> {mins}:{secs}
            </span>
            <span className="inline-flex items-center gap-0.5 text-rose-300 font-bold">
              <AlertTriangle className="h-3 w-3" /> {busts}/{activeMode.maxBusts}
            </span>
          </div>

          <div className="rounded-xl bg-black/55 border border-rose-400/40 px-2 py-1 flex items-center justify-between">
            {activeMode.opponents === 0 ? (
              <>
                <span className="inline-flex items-center gap-1 font-bold text-sky-300">
                  <Target className="h-3 w-3" /> Goal
                </span>
                <span className="font-mono font-black text-white text-xs sm:text-sm">
                  {activeMode.soloTarget}
                </span>
              </>
            ) : (
              <>
                <span className="truncate font-bold text-rose-300">
                  {rival?.shortName || "Rival"}
                </span>
                <span className="font-mono font-black text-white text-xs sm:text-sm">
                  {rivalScore}
                </span>
              </>
            )}
          </div>
        </div>

        {/* 5 Playable Columns (Dynamic Tight Overlap — Never Overflows!) */}
        <div className="flex-1 min-h-0 grid grid-cols-5 gap-1 sm:gap-2 overflow-hidden">
          {columns.map((col, idx) => {
            const total = calcColumn21Total(col);
            const near21 = total >= 16 && total < 21;
            const overlapPx = col.length >= 4 ? -36 : -30;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleDropInColumn(idx)}
                className={`flex flex-col items-center rounded-xl border border-dashed p-1 overflow-hidden transition ${
                  near21
                    ? "border-amber-400 bg-amber-500/15"
                    : "border-white/25 hover:border-amber-400 bg-black/25 hover:bg-black/40"
                }`}
              >
                <span
                  className={`shrink-0 mb-1 rounded-full px-1.5 py-[1px] text-[9px] sm:text-[10px] font-black ${
                    near21
                      ? "bg-amber-400 text-slate-950"
                      : "bg-white/10 text-slate-200"
                  }`}
                >
                  {total}/21
                </span>

                <div className="flex flex-col items-center">
                  {col.map((c, cIdx) => (
                    <div
                      key={c.id}
                      style={{ marginTop: cIdx === 0 ? 0 : overlapPx }}
                      className="relative"
                    >
                      <PlayingCard card={c} size="sm" animate="animate-play" />
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact Bottom Dock: Active Card + HOLD/SWAP + Controls */}
        <div className="shrink-0 rounded-xl bg-black/65 border border-white/15 px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-4">
            {/* Active Playing Card */}
            <div className="flex items-center gap-1.5">
              <div className="flex flex-col items-center">
                <span className="text-[7px] sm:text-[8px] font-black text-amber-300">
                  ACTIVE
                </span>
                {activeCard ? (
                  <PlayingCard card={activeCard} size="md" animate="animate-deal" />
                ) : (
                  <div className="gk-card-md rounded-md border border-white/15" />
                )}
              </div>

              {/* Next Card Preview */}
              {nextPreview && (
                <div className="hidden xs:flex flex-col items-center opacity-70">
                  <span className="text-[7px] font-bold text-slate-400">NEXT</span>
                  <PlayingCard card={nextPreview} size="xs" />
                </div>
              )}
            </div>

            {/* HOLD / SWAP Slot */}
            <div className="flex flex-col items-center">
              <span className="text-[7px] sm:text-[8px] font-black text-sky-300">
                HOLD/SWAP
              </span>
              {holdCard ? (
                <PlayingCard
                  card={holdCard}
                  size="md"
                  playable
                  highlight
                  onClick={handleHoldSwap}
                />
              ) : (
                <button
                  type="button"
                  onClick={handleHoldSwap}
                  disabled={deck.length <= 1}
                  className="gk-card-md rounded-md border border-dashed border-sky-400/65 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-30 flex flex-col items-center justify-center text-sky-300 text-[8px] font-black gap-0.5"
                >
                  <Repeat className="h-3 w-3" />
                  HOLD
                </button>
              )}
            </div>
          </div>

          {/* Right: Streak + Deck Count + Undo + Finish */}
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2 text-[10px]">
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-[1px] font-black text-amber-300">
                <Flame className="h-3 w-3" /> {streak}x
              </span>
              <span className="inline-flex items-center gap-0.5 text-slate-300 font-bold">
                <Zap className="h-3 w-3 text-sky-400" /> {cardsRemaining}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleUndo}
                disabled={undosLeft <= 0 || undoStack.length === 0}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 border border-white/15 px-2.5 py-1 text-[10px] font-bold text-white"
              >
                <RotateCcw className="h-3 w-3" /> Undo ({undosLeft})
              </button>
              <button
                onClick={() => finishMatch(score, rivalScore, "Submitted Score")}
                className="inline-flex items-center gap-1 rounded-lg gk-btn-gold px-3 py-1 text-[10px] font-black"
              >
                <Flag className="h-3 w-3" /> Finish
              </button>
            </div>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
