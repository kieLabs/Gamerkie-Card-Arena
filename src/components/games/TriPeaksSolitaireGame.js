"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Flag,
  Flame,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Wand2,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const SOL_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const PYRAMID_NODES = [
  { id: 0, row: 0, col: 4, covers: [3, 4], isPeak: true },
  { id: 1, row: 0, col: 10, covers: [5, 6], isPeak: true },
  { id: 2, row: 0, col: 16, covers: [7, 8], isPeak: true },
  { id: 3, row: 1, col: 3, covers: [9, 10] },
  { id: 4, row: 1, col: 5, covers: [10, 11] },
  { id: 5, row: 1, col: 9, covers: [12, 13] },
  { id: 6, row: 1, col: 11, covers: [13, 14] },
  { id: 7, row: 1, col: 15, covers: [15, 16] },
  { id: 8, row: 1, col: 17, covers: [16, 17] },
  { id: 9, row: 2, col: 2, covers: [18, 19] },
  { id: 10, row: 2, col: 4, covers: [19, 20] },
  { id: 11, row: 2, col: 6, covers: [20, 21] },
  { id: 12, row: 2, col: 8, covers: [21, 22] },
  { id: 13, row: 2, col: 10, covers: [22, 23] },
  { id: 14, row: 2, col: 12, covers: [23, 24] },
  { id: 15, row: 2, col: 14, covers: [24, 25] },
  { id: 16, row: 2, col: 16, covers: [25, 26] },
  { id: 17, row: 2, col: 18, covers: [26, 27] },
  { id: 18, row: 3, col: 1, covers: [] },
  { id: 19, row: 3, col: 3, covers: [] },
  { id: 20, row: 3, col: 5, covers: [] },
  { id: 21, row: 3, col: 7, covers: [] },
  { id: 22, row: 3, col: 9, covers: [] },
  { id: 23, row: 3, col: 11, covers: [] },
  { id: 24, row: 3, col: 13, covers: [] },
  { id: 25, row: 3, col: 15, covers: [] },
  { id: 26, row: 3, col: 17, covers: [] },
  { id: 27, row: 3, col: 19, covers: [] },
];

function isAdjacentRank(cardA, cardB) {
  if (!cardA || !cardB) return false;
  const diff = Math.abs(SOL_VAL[cardA.rank] - SOL_VAL[cardB.rank]);
  return diff === 1 || diff === 12; // Wraps Ace <-> King
}

export default function TriPeaksSolitaireGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [rival, setRival] = useState(null);
  const [pyramid, setPyramid] = useState([]);
  const [stock, setStock] = useState([]);
  const [wasteCard, setWasteCard] = useState(null);
  const [wildActive, setWildActive] = useState(false);
  const [wildsLeft, setWildsLeft] = useState(1);
  const [undoStack, setUndoStack] = useState([]);
  const [undosLeft, setUndosLeft] = useState(2);
  const [hintNodeId, setHintNodeId] = useState(null);
  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [statusText, setStatusText] = useState("Matching TriPeaks opponent...");
  const [result, setResult] = useState(null);

  const startDeal = useCallback(
    (opp) => {
      deductCoins(game.entryCoins);
      const deck = shuffleDeck(createDeck(Date.now()));
      setRival(opp);
      setPyramid(deck.slice(0, 28));
      setWasteCard(deck[28]);
      setStock(deck.slice(29));
      setWildActive(false);
      setWildsLeft(1);
      setUndoStack([]);
      setUndosLeft(2);
      setHintNodeId(null);
      setScore(0);
      setRivalScore(0);
      setStreak(0);
      setResult(null);
      setStatusText("Pick uncovered cards ±1 rank from Active Card! Hit 5x Streak for a free Wild!");
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins]
  );

  const handleMatched = useCallback(
    (opps) => {
      setMatching(false);
      startDeal(opps[0]);
    },
    [startDeal]
  );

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

  useEffect(() => {
    if (matching || result) return;
    const interval = setInterval(() => {
      if (Math.random() < 0.34) {
        setRivalScore((rs) => rs + (Math.random() > 0.65 ? 240 : 115));
      }
    }, 1800);
    return () => clearInterval(interval);
  }, [matching, result]);

  const finishMatch = useCallback(
    (finalScore, finalRival, reason) => {
      if (result) return;
      const userWon = finalScore >= finalRival;
      if (userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: game.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }
      setResult({
        won: userWon,
        title: userWon ? "TriPeaks Champion!" : `${rival?.shortName} Scored Higher`,
        subtitle: `${reason} • ${finalScore} pts vs ${finalRival} pts`,
        coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
        scoreboard: [
          { name: playerName, score: `${finalScore} pts`, isUser: true },
          { name: rival?.name || "Challenger", score: `${finalRival} pts` },
        ].sort((a, b) => parseInt(b.score, 10) - parseInt(a.score, 10)),
      });
    },
    [result, rival, game.entryCoins, game.prizeCoins, playerName, recordMatch]
  );

  const saveUndoSnapshot = () => {
    setUndoStack((prev) => [
      ...prev.slice(-4),
      {
        pyramid: [...pyramid],
        stock: [...stock],
        wasteCard,
        score,
        streak,
        wildsLeft,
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
    setWildActive(false);
    setHintNodeId(null);
    setUndoStack((s) => s.slice(0, -1));
    setUndosLeft((u) => u - 1);
    soundFX.cardSnap();
    setStatusText(`Undid last move (${undosLeft - 1} Undos left)`);
  };

  const handleHint = () => {
    if (result) return;
    soundFX.chipClick();
    // Prefer upper rows / peaks first among matchable uncovered cards
    for (let i = 0; i < pyramid.length; i++) {
      if (pyramid[i] && isNodeUncovered(i) && (wildActive || isAdjacentRank(pyramid[i], wasteCard))) {
        setHintNodeId(i);
        setStatusText(`Hint: Tap ${pyramid[i].rank} on the highlighted peak!`);
        return;
      }
    }
    setHintNodeId(null);
    if (stock.length > 0) setStatusText("Hint: No peak matches — draw a new card from Stock!");
    else if (wildsLeft > 0) setStatusText("Hint: Activate your Wild Card to break through!");
    else setStatusText("No moves left — tap Finish Match to submit your score!");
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
        `PEAK CLEARED! +500 Bonus • Streak ${nextStreak}x${earnedWild ? " (+1 FREE WILD!)" : ""}`
      );
    } else {
      soundFX.cardSnap();
      setStatusText(
        `Cleared ${card.rank}! +${gained} pts (Streak ${nextStreak}x)${
          earnedWild ? " • +1 FREE WILD UNLOCKED!" : ""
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
      const stockBonus = stock.length * 150 + 1000;
      finishMatch(
        nextScore + stockBonus,
        rivalScore,
        `All 3 Peaks Swept! (+${stockBonus} Sweep & Stock Bonus)`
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

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Left: ${remainingPyramidCount}/28`}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2 sm:p-4 gap-3">
        {/* Top Live Race HUD */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-2xl bg-black/50 border border-amber-400/40 px-2.5 py-1.5 text-center">
            <p className="text-[10px] font-bold text-amber-300 truncate">{playerName}</p>
            <p className="text-base sm:text-lg font-mono font-black text-white">{score}</p>
          </div>
          <div className="rounded-2xl bg-black/50 border border-white/15 px-2.5 py-1.5 flex flex-col items-center justify-center">
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-black text-amber-300">
              <Flame className="h-3.5 w-3.5 text-rose-400" /> Streak {streak}x
            </span>
            <span className="text-[10px] text-emerald-300">
              Peaks Left: {remainingPyramidCount}
            </span>
          </div>
          <div className="rounded-2xl bg-black/50 border border-rose-400/40 px-2.5 py-1.5 text-center">
            <p className="truncate text-[10px] font-bold text-rose-300">
              {rival?.shortName || "Challenger"}
            </p>
            <p className="text-base sm:text-lg font-mono font-black text-white">{rivalScore}</p>
          </div>
        </div>

        {/* 3-Pyramid Responsive Grid */}
        <div className="w-full max-w-3xl mx-auto py-1 overflow-x-auto no-scrollbar">
          <div className="min-w-[500px] space-y-0">
            {[0, 1, 2, 3].map((rowNum) => (
              <div
                key={rowNum}
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(20, minmax(0, 1fr))",
                  marginTop: rowNum === 0 ? 0 : -30,
                }}
                className="items-center"
              >
                {PYRAMID_NODES.filter((n) => n.row === rowNum).map((node) => {
                  const card = pyramid[node.id];
                  if (!card) {
                    return (
                      <div
                        key={node.id}
                        style={{ gridColumn: `${node.col} / span 2` }}
                        className="h-[68px] sm:h-20"
                      />
                    );
                  }
                  const uncovered = isNodeUncovered(node.id);
                  const matchable =
                    uncovered && (wildActive || isAdjacentRank(card, wasteCard));
                  const isHinted = hintNodeId === node.id;
                  return (
                    <div
                      key={node.id}
                      style={{ gridColumn: `${node.col} / span 2` }}
                      className="flex justify-center"
                    >
                      <PlayingCard
                        card={card}
                        faceDown={!uncovered}
                        size="sm"
                        playable={matchable}
                        selected={matchable && wildActive}
                        className={
                          isHinted
                            ? "ring-2 ring-emerald-400 animate-pulse"
                            : matchable
                            ? "ring-2 ring-amber-400 shadow-amber-400/30"
                            : ""
                        }
                        onClick={() => matchable && handlePyramidCardClick(node.id)}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Stock, Active Card & Pro Action Buttons */}
        <div className="rounded-2xl bg-black/50 border border-white/15 p-2.5 sm:p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[9px] font-bold text-slate-300">
                Stock ({stock.length})
              </span>
              {stock.length > 0 ? (
                <PlayingCard
                  faceDown
                  size="md"
                  onClick={handleDrawStock}
                  className="ring-2 ring-emerald-400/60"
                />
              ) : (
                <div className="w-14 h-20 rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-[10px] text-slate-400">
                  Empty
                </div>
              )}
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="text-[9px] font-bold text-amber-300">
                {wildActive ? "WILD READY!" : "ACTIVE CARD"}
              </span>
              {wasteCard && (
                <PlayingCard
                  card={wasteCard}
                  size="md"
                  animate="animate-play"
                  selected={wildActive}
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              onClick={handleUndo}
              disabled={undosLeft <= 0 || undoStack.length === 0}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 px-3 py-2 text-xs font-bold text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Undo ({undosLeft})
            </button>

            <button
              onClick={handleHint}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-black text-white"
            >
              <Lightbulb className="h-3.5 w-3.5" /> Hint
            </button>

            <button
              onClick={handleActivateWild}
              disabled={wildsLeft <= 0 || wildActive}
              className="inline-flex items-center gap-1 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-35 px-3 py-2 text-xs font-black text-white"
            >
              <Wand2 className="h-3.5 w-3.5" /> Wild ({wildsLeft})
            </button>

            <button
              onClick={() =>
                finishMatch(
                  score,
                  rivalScore,
                  hasAnyMove ? "Submitted Score" : "No More Moves"
                )
              }
              className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-black ${
                !hasAnyMove ? "gk-btn-primary text-white animate-pulse" : "gk-btn-gold"
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              {hasAnyMove ? "Finish" : "Submit"}
            </button>
          </div>
        </div>

        <div className="text-center text-[10px] text-emerald-200/80 flex items-center justify-center gap-1">
          <Sparkles className="h-3 w-3" />
          Every 5x Streak awards +1 Free Wild Card!
        </div>
      </div>
    </GameShell>
  );
}
