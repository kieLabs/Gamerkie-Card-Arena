"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Flag,
  Flame,
  Lightbulb,
  RotateCcw,
  Target,
  Wand2,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const TRIPEAKS_MODES = [
  {
    id: "duel230",
    name: "Timed Duel",
    tag: "1v1 • 2:30",
    desc: "Race a live rival across 3 card peaks! 5x Streak awards a free Wild.",
    entryCoins: 200,
    prizeCoins: 380,
    opponents: 1,
    seconds: 150,
    startWilds: 1,
    soloTarget: 0,
  },
  {
    id: "blitz90",
    name: "Peak Blitz",
    tag: "1v1 • 1:30",
    desc: "Fast 90-second peak sprint with 2 starting Wild cards & bigger prize!",
    entryCoins: 300,
    prizeCoins: 580,
    opponents: 1,
    seconds: 90,
    startWilds: 2,
    soloTarget: 0,
  },
  {
    id: "solo",
    name: "Solo Master",
    tag: "Target 3500",
    desc: "Solo challenge! Sweep all 3 peaks or score 3,500+ points before time runs out.",
    entryCoins: 150,
    prizeCoins: 340,
    opponents: 0,
    seconds: 180,
    startWilds: 2,
    soloTarget: 3500,
  },
];

const SOL_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const PYRAMID_NODES = [
  { id: 0, row: 0, xPct: 15, covers: [3, 4], isPeak: true },
  { id: 1, row: 0, xPct: 50, covers: [5, 6], isPeak: true },
  { id: 2, row: 0, xPct: 85, covers: [7, 8], isPeak: true },
  { id: 3, row: 1, xPct: 10, covers: [9, 10] },
  { id: 4, row: 1, xPct: 20, covers: [10, 11] },
  { id: 5, row: 1, xPct: 45, covers: [12, 13] },
  { id: 6, row: 1, xPct: 55, covers: [13, 14] },
  { id: 7, row: 1, xPct: 80, covers: [15, 16] },
  { id: 8, row: 1, xPct: 90, covers: [16, 17] },
  { id: 9, row: 2, xPct: 5, covers: [18, 19] },
  { id: 10, row: 2, xPct: 15, covers: [19, 20] },
  { id: 11, row: 2, xPct: 25, covers: [20, 21] },
  { id: 12, row: 2, xPct: 40, covers: [21, 22] },
  { id: 13, row: 2, xPct: 50, covers: [22, 23] },
  { id: 14, row: 2, xPct: 60, covers: [23, 24] },
  { id: 15, row: 2, xPct: 75, covers: [24, 25] },
  { id: 16, row: 2, xPct: 85, covers: [25, 26] },
  { id: 17, row: 2, xPct: 95, covers: [26, 27] },
  { id: 18, row: 3, xPct: 5, covers: [] },
  { id: 19, row: 3, xPct: 15, covers: [] },
  { id: 20, row: 3, xPct: 25, covers: [] },
  { id: 21, row: 3, xPct: 35, covers: [] },
  { id: 22, row: 3, xPct: 45, covers: [] },
  { id: 23, row: 3, xPct: 55, covers: [] },
  { id: 24, row: 3, xPct: 65, covers: [] },
  { id: 25, row: 3, xPct: 75, covers: [] },
  { id: 26, row: 3, xPct: 85, covers: [] },
  { id: 27, row: 3, xPct: 95, covers: [] },
];

const ROW_TOP_PCT = [2, 23, 44, 65];

function isAdjacentRank(cardA, cardB) {
  if (!cardA || !cardB) return false;
  const diff = Math.abs(SOL_VAL[cardA.rank] - SOL_VAL[cardB.rank]);
  return diff === 1 || diff === 12;
}

export default function TriPeaksSolitaireGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(TRIPEAKS_MODES[0]);
  const [rival, setRival] = useState(null);

  const [pyramid, setPyramid] = useState([]);
  const [stock, setStock] = useState([]);
  const [wasteCard, setWasteCard] = useState(null);
  const [wildActive, setWildActive] = useState(false);
  const [wildsLeft, setWildsLeft] = useState(1);
  const [undoStack, setUndoStack] = useState([]);
  const [undosLeft, setUndosLeft] = useState(3);
  const [hintNodeId, setHintNodeId] = useState(null);

  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(150);
  const [statusText, setStatusText] = useState("Choose a TriPeaks mode...");
  const [result, setResult] = useState(null);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      const deck = shuffleDeck(createDeck(Date.now()));
      setActiveMode(mode);
      setRival(opponents[0] || null);
      setPyramid(deck.slice(0, 28));
      setWasteCard(deck[28]);
      setStock(deck.slice(29));
      setWildActive(false);
      setWildsLeft(mode.startWilds);
      setUndoStack([]);
      setUndosLeft(3);
      setHintNodeId(null);
      setScore(0);
      setRivalScore(0);
      setStreak(0);
      setTimeLeft(mode.seconds);
      setResult(null);
      setSetupOpen(false);
      setStatusText("Tap uncovered cards ±1 rank from Active Card! 5x Streak = Free Wild!");
      soundFX.cardDeal();
    },
    [deductCoins]
  );

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    const freshOpps =
      activeMode.opponents > 0 ? pickLiveOpponents(activeMode.opponents) : [];
    handleStartMatch({ mode: activeMode, opponents: freshOpps });
  }, [activeMode, handleStartMatch]);

  const handleSearchTable = useCallback(() => {
    setResult(null);
    setSetupOpen(true);
  }, []);

  const isNodeUncovered = useCallback(
    (nodeIdx, currentPyr = pyramid) => {
      const node = PYRAMID_NODES[nodeIdx];
      if (!currentPyr[nodeIdx]) return false;
      return node.covers.every((childIdx) => currentPyr[childIdx] === null);
    },
    [pyramid]
  );

  const remainingPyramidCount = useMemo(
    () => pyramid.filter(Boolean).length,
    [pyramid]
  );

  const finishMatch = useCallback(
    (finalScore, finalRival, reason, clearedAll = false) => {
      if (result) return;
      const isSolo = activeMode.opponents === 0;
      const userWon = isSolo
        ? clearedAll || finalScore >= activeMode.soloTarget
        : finalScore >= finalRival;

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
            ? "TriPeaks Mastered!"
            : "TriPeaks Champion!"
          : isSolo
          ? "Target Missed"
          : `${rival?.shortName} Scored Higher`,
        subtitle: isSolo
          ? `${reason} • Score: ${finalScore} / Goal ${activeMode.soloTarget}`
          : `${reason} • ${finalScore} pts vs ${finalRival} pts`,
        coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
        scoreboard: isSolo
          ? [
              { name: playerName, score: `${finalScore} pts`, isUser: true },
              { name: "Solo Target", score: `${activeMode.soloTarget} pts` },
            ]
          : [
              { name: playerName, score: `${finalScore} pts`, isUser: true },
              { name: rival?.name || "Challenger", score: `${finalRival} pts` },
            ].sort((a, b) => parseInt(b.score, 10) - parseInt(a.score, 10)),
      });
    },
    [result, activeMode, rival, playerName, recordMatch]
  );

  useEffect(() => {
    if (setupOpen || result) return;
    const interval = setInterval(() => {
      setTimeLeft((t) => (t > 0 ? t - 1 : 0));
      if (activeMode.opponents > 0) {
        setRivalScore((rs) => {
          if (rs >= 6200) return rs;
          const r = Math.random();
          if (r < 0.13) return rs + 220;
          if (r < 0.3) return rs + 85;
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

  const saveUndoSnapshot = () => {
    setUndoStack((prev) => [
      ...prev.slice(-5),
      {
        pyramid: [...pyramid],
        stock: [...stock],
        wasteCard,
        score,
        streak,
        wildsLeft,
        wildActive,
      },
    ]);
  };

  const handleUndo = () => {
    if (undosLeft <= 0 || undoStack.length === 0 || result) return;
    const prev = undoStack[undoStack.length - 1];
    setPyramid(prev.pyramid);
    setStock(prev.stock);
    setWasteCard(prev.wasteCard);
    setScore(prev.score);
    setStreak(prev.streak);
    setWildsLeft(prev.wildsLeft);
    setWildActive(prev.wildActive);
    setHintNodeId(null);
    setUndoStack((s) => s.slice(0, -1));
    setUndosLeft((u) => u - 1);
    soundFX.cardSnap();
    setStatusText(`Undid last move (${undosLeft - 1} Undos left)`);
  };

  const handleHint = () => {
    if (result) return;
    soundFX.chipClick();
    for (let i = 0; i < pyramid.length; i++) {
      if (
        pyramid[i] &&
        isNodeUncovered(i) &&
        (wildActive || isAdjacentRank(pyramid[i], wasteCard))
      ) {
        setHintNodeId(i);
        setStatusText(`Hint: Tap ${pyramid[i].rank} highlighted on the peak!`);
        return;
      }
    }
    setHintNodeId(null);
    if (stock.length > 0) setStatusText("Hint: No peak matches — draw from Stock!");
    else if (wildsLeft > 0) setStatusText("Hint: Activate your Wild Card!");
    else setStatusText("No moves left — tap Submit!");
  };

  const handlePyramidCardClick = (idx) => {
    if (result || !pyramid[idx] || !isNodeUncovered(idx)) return;
    const card = pyramid[idx];
    if (!wildActive && !isAdjacentRank(card, wasteCard)) return;

    saveUndoSnapshot();
    const nextPyr = [...pyramid];
    nextPyr[idx] = null;

    const nextStreak = streak + 1;
    let gained = 100 + nextStreak * 40;
    const isPeak = PYRAMID_NODES[idx].isPeak;
    let earnedWild = false;

    if (nextStreak > 0 && nextStreak % 5 === 0) {
      setWildsLeft((w) => w + 1);
      earnedWild = true;
    }

    if (isPeak) {
      gained += 500;
      soundFX.winFanfare();
      setStatusText(
        `PEAK CLEARED! +500 • Streak ${nextStreak}x${earnedWild ? " (+1 WILD!)" : ""}`
      );
    } else {
      soundFX.cardSnap();
      setStatusText(
        `Cleared ${card.rank}! +${gained} (${nextStreak}x)${
          earnedWild ? " • +1 FREE WILD!" : ""
        }`
      );
    }

    const nextScore = score + gained;
    setPyramid(nextPyr);
    setWasteCard(card);
    setStreak(nextStreak);
    setScore(nextScore);
    setHintNodeId(null);
    if (wildActive) setWildActive(false);

    if (nextPyr.filter(Boolean).length === 0) {
      const stockBonus = stock.length * 150 + timeLeft * 8 + 800;
      finishMatch(
        nextScore + stockBonus,
        rivalScore,
        `All 3 Peaks Swept! (+${stockBonus} Sweep Bonus)`,
        true
      );
    }
  };

  const handleDrawStock = () => {
    if (result || stock.length === 0) return;
    saveUndoSnapshot();
    const nextStock = [...stock];
    const drawn = nextStock.pop();
    setStock(nextStock);
    setWasteCard(drawn);
    setStreak(0);
    setWildActive(false);
    setHintNodeId(null);
    soundFX.cardDeal();
    setStatusText(`Drew ${drawn.rank} from Stock (Streak reset)`);
  };

  const handleActivateWild = () => {
    if (result || wildsLeft <= 0 || wildActive) return;
    saveUndoSnapshot();
    soundFX.chipClick();
    setWildsLeft((w) => w - 1);
    setWildActive(true);
    setHintNodeId(null);
    setStatusText("WILD ACTIVE: Pick ANY uncovered pyramid card!");
  };

  const hasAnyMove = useMemo(() => {
    if (stock.length > 0 || wildsLeft > 0 || wildActive) return true;
    return pyramid.some(
      (c, i) => c && isNodeUncovered(i) && isAdjacentRank(c, wasteCard)
    );
  }, [stock.length, wildsLeft, wildActive, pyramid, isNodeUncovered, wasteCard]);

  const mins = Math.floor(timeLeft / 60);
  const secs = String(timeLeft % 60).padStart(2, "0");

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${mins}:${secs} • Left ${remainingPyramidCount}/28`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={TRIPEAKS_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <div className="flex-1 min-h-0 flex flex-col justify-between rounded-2xl gk-felt-table p-1.5 sm:p-2.5 gap-1.5 overflow-hidden">
        <div className="shrink-0 grid grid-cols-3 gap-1.5 text-[10px] sm:text-xs">
          <div className="rounded-xl bg-black/55 border border-amber-400/40 px-2 py-1 flex items-center justify-between">
            <span className="truncate font-bold text-amber-300">{playerName}</span>
            <span className="font-mono font-black text-white text-xs sm:text-sm">
              {score}
            </span>
          </div>

          <div className="rounded-xl bg-black/55 border border-white/15 px-2 py-1 flex items-center justify-center gap-2">
            <span className="inline-flex items-center gap-0.5 font-mono font-black text-emerald-300">
              <Clock className="h-3 w-3" /> {mins}:{secs}
            </span>
            <span className="inline-flex items-center gap-0.5 font-black text-amber-300">
              <Flame className="h-3 w-3 text-rose-400" /> {streak}x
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

        <div className="flex-1 min-h-0 relative w-full max-w-3xl mx-auto overflow-hidden">
          {PYRAMID_NODES.map((node) => {
            const card = pyramid[node.id];
            if (!card) return null;
            const uncovered = isNodeUncovered(node.id);
            const matchable =
              uncovered && (wildActive || isAdjacentRank(card, wasteCard));
            const isHinted = hintNodeId === node.id;

            return (
              <div
                key={node.id}
                style={{
                  position: "absolute",
                  left: `${node.xPct}%`,
                  top: `${ROW_TOP_PCT[node.row]}%`,
                  transform: "translateX(-50%)",
                  zIndex: node.row * 10 + (isHinted ? 50 : 1),
                }}
              >
                <PlayingCard
                  card={card}
                  faceDown={!uncovered}
                  size="sm"
                  playable={matchable}
                  selected={matchable && wildActive}
                  highlight={isHinted}
                  className={
                    !isHinted && matchable ? "ring-2 ring-amber-400" : ""
                  }
                  onClick={() => matchable && handlePyramidCardClick(node.id)}
                />
              </div>
            );
          })}
        </div>

        {/* 3-Zone Balanced Bottom Dock: Peak Info Left | CENTER STOCK & ACTIVE CARDS | Actions Right */}
        <div className="shrink-0 rounded-xl bg-black/70 border border-white/15 px-2.5 py-1.5 grid grid-cols-1 sm:grid-cols-3 items-center gap-1.5">
          <div className="flex items-center justify-between sm:justify-start gap-2 text-[10px]">
            <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 font-bold text-emerald-300">
              Peaks Left: {remainingPyramidCount}/28
            </span>
            <span className="text-amber-200/85 font-semibold hidden md:inline">
              5x Streak = +1 Wild
            </span>
          </div>

          {/* CENTER: Stock + Active Card */}
          <div className="flex items-center justify-center gap-3">
            <div className="flex flex-col items-center">
              <span className="text-[7px] font-bold text-slate-300">
                STOCK ({stock.length})
              </span>
              {stock.length > 0 ? (
                <PlayingCard
                  faceDown
                  size="sm"
                  onClick={handleDrawStock}
                  className="ring-1 ring-emerald-400/70"
                />
              ) : (
                <div className="gk-card-sm rounded-[6px] border border-dashed border-white/20 flex items-center justify-center text-[8px] text-slate-400">
                  0
                </div>
              )}
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[7px] font-black text-amber-300">
                {wildActive ? "WILD!" : "ACTIVE"}
              </span>
              {wasteCard && (
                <PlayingCard
                  card={wasteCard}
                  size="sm"
                  animate="animate-play"
                  selected={wildActive}
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1">
            <button
              onClick={handleUndo}
              disabled={undosLeft <= 0 || undoStack.length === 0}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 px-2 py-1 text-[10px] font-bold text-white"
            >
              <RotateCcw className="h-3 w-3" /> Undo ({undosLeft})
            </button>

            <button
              onClick={handleHint}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2 py-1 text-[10px] font-black text-white"
            >
              <Lightbulb className="h-3 w-3" /> Hint
            </button>

            <button
              onClick={handleActivateWild}
              disabled={wildsLeft <= 0 || wildActive}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-30 px-2 py-1 text-[10px] font-black text-white"
            >
              <Wand2 className="h-3 w-3" /> Wild ({wildsLeft})
            </button>

            <button
              onClick={() =>
                finishMatch(
                  score,
                  rivalScore,
                  hasAnyMove ? "Submitted Score" : "No More Moves"
                )
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black ${
                !hasAnyMove ? "gk-btn-primary text-white animate-pulse" : "gk-btn-gold"
              }`}
            >
              <Flag className="h-3 w-3" />
              {hasAnyMove ? "Finish" : "Submit"}
            </button>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
