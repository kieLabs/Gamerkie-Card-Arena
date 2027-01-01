"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  FastForward,
  Flag,
  Lightbulb,
  RotateCcw,
  Target,
  Zap,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const CUBE_MODES = [
  {
    id: "duel3m",
    name: "3-Min Duel",
    tag: "1v1 • 3:00",
    desc: "Head-to-head speed Solitaire! Build combos & clear foundations fast.",
    entryCoins: 200,
    prizeCoins: 380,
    opponents: 1,
    seconds: 180,
    soloTarget: 0,
  },
  {
    id: "blitz2m",
    name: "2-Min Blitz",
    tag: "1v1 • Fast",
    desc: "High-adrenaline 2-minute Solitaire sprint with bigger coin prize.",
    entryCoins: 300,
    prizeCoins: 580,
    opponents: 1,
    seconds: 120,
    soloTarget: 0,
  },
  {
    id: "solo",
    name: "Solo Speed",
    tag: "Target 2200",
    desc: "Solo challenge! Reach 2,200+ points or sweep all 52 cards to win.",
    entryCoins: 150,
    prizeCoins: 320,
    opponents: 0,
    seconds: 240,
    soloTarget: 2200,
  },
];

const SOL_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

function dealSolitaireState() {
  const deck = shuffleDeck(createDeck(Date.now()));
  const tableau = [];
  let cursor = 0;
  for (let col = 0; col < 7; col++) {
    const pile = [];
    for (let row = 0; row <= col; row++) {
      pile.push({ ...deck[cursor++], faceUp: row === col });
    }
    tableau.push(pile);
  }
  const stock = deck.slice(cursor).map((c) => ({ ...c, faceUp: false }));
  return {
    tableau,
    stock,
    waste: [],
    foundations: [[], [], [], []],
  };
}

function canStackTableau(movingCard, targetPile) {
  if (targetPile.length === 0) return SOL_VAL[movingCard.rank] === 13;
  const top = targetPile[targetPile.length - 1];
  if (!top.faceUp) return false;
  return (
    movingCard.color !== top.color &&
    SOL_VAL[movingCard.rank] === SOL_VAL[top.rank] - 1
  );
}

function canStackFoundation(card, fPile) {
  if (fPile.length === 0) return SOL_VAL[card.rank] === 1;
  const top = fPile[fPile.length - 1];
  return card.suit === top.suit && SOL_VAL[card.rank] === SOL_VAL[top.rank] + 1;
}

function findSmartSolitaireHint(board) {
  if (!board) return null;
  const topWaste = board.waste[board.waste.length - 1];

  if (topWaste && board.foundations.some((f) => canStackFoundation(topWaste, f))) {
    return {
      type: "waste",
      cardId: topWaste.id,
      text: `Hint: Send ${topWaste.rank} from Waste to Foundation!`,
    };
  }

  for (let c = 0; c < 7; c++) {
    const col = board.tableau[c];
    if (!col.length) continue;
    const top = col[col.length - 1];
    if (board.foundations.some((f) => canStackFoundation(top, f))) {
      return {
        type: "tableau",
        cardId: top.id,
        text: `Hint: Send ${top.rank} (Col ${c + 1}) to Foundation!`,
      };
    }
  }

  for (let c = 0; c < 7; c++) {
    const col = board.tableau[c];
    const firstFaceUp = col.findIndex((card) => card.faceUp);
    if (firstFaceUp === -1) continue;
    const leadCard = col[firstFaceUp];
    for (let dest = 0; dest < 7; dest++) {
      if (dest === c) continue;
      if (
        firstFaceUp === 0 &&
        SOL_VAL[leadCard.rank] === 13 &&
        board.tableau[dest].length === 0
      ) {
        continue;
      }
      if (canStackTableau(leadCard, board.tableau[dest])) {
        return {
          type: "tableau",
          cardId: leadCard.id,
          text: `Hint: Move ${leadCard.rank} (Col ${c + 1}) to Col ${dest + 1}!`,
        };
      }
    }
  }

  if (topWaste) {
    for (let dest = 0; dest < 7; dest++) {
      if (canStackTableau(topWaste, board.tableau[dest])) {
        return {
          type: "waste",
          cardId: topWaste.id,
          text: `Hint: Move ${topWaste.rank} from Waste to Col ${dest + 1}!`,
        };
      }
    }
  }

  if (board.stock.length > 0 || board.waste.length > 0) {
    return {
      type: "stock",
      cardId: null,
      text: "Hint: Tap the Stock deck for a fresh card!",
    };
  }

  return {
    type: "none",
    cardId: null,
    text: "No moves left — tap Submit to lock your score!",
  };
}

function getColumnOverlap(colLength, isFaceUp) {
  if (colLength >= 11) return isFaceUp ? -40 : -46;
  if (colLength >= 8) return isFaceUp ? -36 : -42;
  return isFaceUp ? -32 : -38;
}

export default function CubeSolitaireGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(CUBE_MODES[0]);
  const [rival, setRival] = useState(null);
  const [board, setBoard] = useState({
    tableau: [[], [], [], [], [], [], []],
    stock: [],
    waste: [],
    foundations: [[], [], [], []],
  });
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [lastMovedInfo, setLastMovedInfo] = useState(null);
  const [hintInfo, setHintInfo] = useState(null);
  const [autoCompleting, setAutoCompleting] = useState(false);

  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(180);
  const [statusText, setStatusText] = useState("Choose a Cube Solitaire mode...");
  const [result, setResult] = useState(null);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      setActiveMode(mode);
      setRival(opponents[0] || null);
      setBoard(dealSolitaireState());
      setHistory([]);
      setSelected(null);
      setLastMovedInfo(null);
      setHintInfo(null);
      setAutoCompleting(false);
      setScore(0);
      setRivalScore(0);
      setCombo(0);
      setTimeLeft(mode.seconds);
      setResult(null);
      setSetupOpen(false);
      setStatusText("Double-tap any card for Smart Auto-Move, or tap Hint!");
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

  const finishRace = useCallback(
    (finalUserScore, finalRivalScore, reason, clearedAll = false) => {
      if (result) return;
      setAutoCompleting(false);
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
            ? "Solo Speed Mastered!"
            : "Cube Solitaire Winner!"
          : isSolo
          ? "Target Missed"
          : `${rival?.shortName} Finished Ahead`,
        subtitle: isSolo
          ? `${reason} • Score: ${finalUserScore} / Goal ${activeMode.soloTarget}`
          : `${reason} • ${finalUserScore} pts vs ${finalRivalScore} pts`,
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

  useEffect(() => {
    if (setupOpen || result) return;
    const timer = setInterval(() => {
      setTimeLeft((t) => (t > 0 ? t - 1 : 0));
      if (activeMode.opponents > 0) {
        setRivalScore((rs) => {
          const r = Math.random();
          if (r < 0.14) return rs + 120;
          if (r < 0.3) return rs + 35;
          return rs;
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [setupOpen, result, activeMode.opponents]);

  useEffect(() => {
    if (!setupOpen && !result && timeLeft === 0) {
      finishRace(score, rivalScore, "Time's Up!");
    }
  }, [timeLeft, setupOpen, result, score, rivalScore, finishRace]);

  const foundationCount = useMemo(
    () => board.foundations.reduce((sum, f) => sum + f.length, 0),
    [board.foundations]
  );

  const canAutoComplete = useMemo(() => {
    if (setupOpen || result || autoCompleting || foundationCount >= 52) return false;
    const allFaceUp = board.tableau.every((col) => col.every((c) => c.faceUp));
    return allFaceUp && board.stock.length === 0 && board.waste.length === 0;
  }, [setupOpen, result, autoCompleting, foundationCount, board]);

  useEffect(() => {
    if (!autoCompleting || result) return;
    const timer = setTimeout(() => {
      const nextTableau = board.tableau.map((c) => [...c]);
      const nextFoundations = board.foundations.map((f) => [...f]);
      let moved = false;

      for (let c = 0; c < 7 && !moved; c++) {
        const col = nextTableau[c];
        if (!col.length) continue;
        const top = col[col.length - 1];
        for (let f = 0; f < 4; f++) {
          if (canStackFoundation(top, nextFoundations[f])) {
            nextTableau[c].pop();
            nextFoundations[f].push(top);
            moved = true;
            break;
          }
        }
      }

      if (moved) {
        soundFX.cardSnap();
        setBoard((prev) => ({
          ...prev,
          tableau: nextTableau,
          foundations: nextFoundations,
        }));
        setScore((s) => s + 115);
      } else {
        setAutoCompleting(false);
      }
    }, 75);

    return () => clearTimeout(timer);
  }, [autoCompleting, result, board]);

  useEffect(() => {
    if (!setupOpen && !result && foundationCount === 52) {
      const timeBonus = timeLeft * 12;
      finishRace(
        score + timeBonus,
        rivalScore,
        `All 4 Foundations Cleared! (+${timeBonus} Time Bonus)`,
        true
      );
    }
  }, [foundationCount, setupOpen, result, score, rivalScore, timeLeft, finishRace]);

  const commitState = (nextBoard, scoreDelta = 0, resetCombo = false, moveTag = null) => {
    setHistory((prev) => [...prev.slice(-20), { board, score, combo }]);
    setBoard(nextBoard);
    if (scoreDelta > 0) setScore((s) => s + scoreDelta);
    setCombo((c) => (resetCombo ? 0 : scoreDelta >= 100 ? c + 1 : c));
    setSelected(null);
    setHintInfo(null);
    setLastMovedInfo(moveTag);
  };

  const handleUndo = () => {
    if (history.length === 0 || result || autoCompleting) return;
    const last = history[history.length - 1];
    setBoard(last.board);
    setScore(Math.max(0, last.score - 10));
    setCombo(0);
    setHistory((prev) => prev.slice(0, -1));
    setSelected(null);
    setHintInfo(null);
    setLastMovedInfo(null);
    soundFX.cardSnap();
  };

  const handleHint = () => {
    if (result || autoCompleting) return;
    soundFX.chipClick();
    const h = findSmartSolitaireHint(board);
    setHintInfo(h);
    if (h?.text) setStatusText(h.text);
  };

  const handleStockClick = () => {
    if (result || autoCompleting) return;
    setSelected(null);
    if (board.stock.length > 0) {
      const nextStock = [...board.stock];
      const drawn = { ...nextStock.pop(), faceUp: true };
      soundFX.cardSnap();
      commitState({ ...board, stock: nextStock, waste: [...board.waste, drawn] }, 0, true);
    } else if (board.waste.length > 0) {
      const recycled = [...board.waste]
        .reverse()
        .map((c) => ({ ...c, faceUp: false }));
      soundFX.cardDeal();
      commitState({ ...board, stock: recycled, waste: [] }, 0, true);
    }
  };

  const tryMove = (sel, targetType, targetIdx) => {
    const nextTableau = board.tableau.map((col) => [...col]);
    const nextWaste = [...board.waste];
    const nextFoundations = board.foundations.map((f) => [...f]);

    let movingCards = [];
    if (sel.source === "waste") {
      if (!nextWaste.length) return false;
      movingCards = [nextWaste[nextWaste.length - 1]];
    } else if (sel.source === "tableau") {
      const col = nextTableau[sel.col];
      if (!col || sel.index >= col.length) return false;
      movingCards = col.slice(sel.index);
    }
    if (!movingCards.length) return false;

    let points = 0;
    if (targetType === "foundation") {
      if (movingCards.length !== 1) return false;
      if (!canStackFoundation(movingCards[0], nextFoundations[targetIdx])) return false;
      nextFoundations[targetIdx].push(movingCards[0]);
      points = 100 + combo * 20;
    } else if (targetType === "tableau") {
      if (sel.source === "tableau" && sel.col === targetIdx) return false;
      if (!canStackTableau(movingCards[0], nextTableau[targetIdx])) return false;
      nextTableau[targetIdx].push(...movingCards);
      points = sel.source === "waste" ? 35 : 15;
    } else {
      return false;
    }

    if (sel.source === "waste") {
      nextWaste.pop();
    } else {
      nextTableau[sel.col] = nextTableau[sel.col].slice(0, sel.index);
      const rem = nextTableau[sel.col];
      if (rem.length > 0 && !rem[rem.length - 1].faceUp) {
        rem[rem.length - 1] = { ...rem[rem.length - 1], faceUp: true };
        points += 35;
      }
    }

    soundFX.cardSnap();
    commitState(
      {
        ...board,
        tableau: nextTableau,
        waste: nextWaste,
        foundations: nextFoundations,
      },
      points,
      false,
      {
        cardId: movingCards[0].id,
        fromCol: sel.source === "tableau" ? sel.col : -1,
        toCol: targetType === "tableau" ? targetIdx : -1,
      }
    );
    return true;
  };

  const autoMoveSelection = (sel) => {
    for (let f = 0; f < 4; f++) {
      if (tryMove(sel, "foundation", f)) return true;
    }

    const movingCard =
      sel.source === "waste"
        ? board.waste[board.waste.length - 1]
        : board.tableau[sel.col]?.[sel.index];
    if (!movingCard) return false;

    const isBaseKing =
      sel.source === "tableau" && sel.index === 0 && SOL_VAL[movingCard.rank] === 13;

    for (let c = 0; c < 7; c++) {
      if (board.tableau[c].length === 0) continue;
      if (
        lastMovedInfo &&
        lastMovedInfo.cardId === movingCard.id &&
        lastMovedInfo.fromCol === c
      ) {
        continue;
      }
      if (tryMove(sel, "tableau", c)) return true;
    }

    if (!isBaseKing) {
      for (let c = 0; c < 7; c++) {
        if (board.tableau[c].length === 0 && tryMove(sel, "tableau", c)) return true;
      }
    }

    return false;
  };

  const mins = Math.floor(timeLeft / 60);
  const secs = String(timeLeft % 60).padStart(2, "0");
  const topWaste = board.waste[board.waste.length - 1] || null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${mins}:${secs} • ${foundationCount}/52`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={CUBE_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <div className="flex-1 min-h-0 flex flex-col justify-between rounded-2xl gk-felt-blue p-1.5 sm:p-2.5 gap-1.5 overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-black/50 border border-white/10 px-2 py-1 text-[10px] sm:text-xs">
          <div className="flex items-center gap-2">
            <span className="font-black text-amber-300">
              {playerName}: <strong className="text-white font-mono">{score}</strong>
            </span>
            <span className="inline-flex items-center gap-0.5 font-mono font-black text-emerald-300">
              <Clock className="h-3 w-3" /> {mins}:{secs}
            </span>
            <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
              <Zap className="h-3 w-3" /> x{combo + 1}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {activeMode.opponents === 0 ? (
              <span className="inline-flex items-center gap-1 font-bold text-sky-300">
                <Target className="h-3 w-3" /> Goal: {activeMode.soloTarget}
              </span>
            ) : (
              <span className="font-bold text-rose-300">
                {rival?.shortName || "Rival"}:{" "}
                <strong className="text-white font-mono">{rivalScore}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="shrink-0 flex items-center justify-between gap-2 rounded-xl bg-black/25 border border-white/10 px-2 py-1">
          <div className="flex items-center gap-2">
            <div
              className={
                hintInfo?.type === "stock"
                  ? "ring-2 ring-emerald-400 rounded-md animate-pulse"
                  : ""
              }
            >
              {board.stock.length > 0 ? (
                <PlayingCard faceDown size="sm" onClick={handleStockClick} />
              ) : (
                <button
                  onClick={handleStockClick}
                  className="gk-card-sm rounded-[6px] border border-dashed border-amber-400/55 bg-black/35 flex items-center justify-center text-amber-300"
                  title="Recycle Waste"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
            </div>

            {topWaste ? (
              <PlayingCard
                card={topWaste}
                size="sm"
                selected={selected?.source === "waste"}
                highlight={hintInfo?.cardId === topWaste.id}
                playable
                onClick={() => {
                  if (autoCompleting) return;
                  if (selected?.source === "waste") {
                    if (!autoMoveSelection(selected)) setSelected(null);
                  } else {
                    soundFX.cardSnap();
                    setSelected({ source: "waste" });
                  }
                }}
              />
            ) : (
              <div className="gk-card-sm rounded-[6px] border border-dashed border-white/20" />
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {board.foundations.map((fPile, fIdx) => {
              const top = fPile[fPile.length - 1];
              const symbols = ["♠", "♥", "♣", "♦"];
              return top ? (
                <PlayingCard
                  key={fIdx}
                  card={top}
                  size="sm"
                  onClick={() => selected && tryMove(selected, "foundation", fIdx)}
                />
              ) : (
                <button
                  key={fIdx}
                  onClick={() => selected && tryMove(selected, "foundation", fIdx)}
                  className="gk-card-sm rounded-[6px] border border-dashed border-emerald-400/45 bg-black/25 flex items-center justify-center text-sm text-white/30 hover:border-amber-400"
                >
                  {symbols[fIdx]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-7 gap-1 sm:gap-1.5 overflow-hidden pt-0.5">
          {board.tableau.map((col, colIdx) => (
            <div
              key={colIdx}
              onClick={() =>
                !autoCompleting &&
                col.length === 0 &&
                selected &&
                tryMove(selected, "tableau", colIdx)
              }
              className="flex flex-col items-center min-h-0 overflow-hidden"
            >
              {col.length === 0 ? (
                <div className="gk-card-sm rounded-[6px] border border-dashed border-white/20 bg-black/15 flex items-center justify-center text-[9px] font-bold text-white/30 cursor-pointer hover:border-amber-400">
                  K
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  {col.map((card, cardIdx) => {
                    const isSel =
                      selected?.source === "tableau" &&
                      selected.col === colIdx &&
                      cardIdx >= selected.index;
                    const overlap =
                      cardIdx === 0 ? 0 : getColumnOverlap(col.length, card.faceUp);
                    return (
                      <div
                        key={card.id}
                        style={{ marginTop: overlap }}
                        className="relative"
                      >
                        <PlayingCard
                          card={card}
                          faceDown={!card.faceUp}
                          size="sm"
                          selected={isSel}
                          highlight={hintInfo?.cardId === card.id}
                          playable={card.faceUp}
                          onClick={
                            card.faceUp && !autoCompleting
                              ? (e) => {
                                  e.stopPropagation();
                                  if (
                                    selected?.source === "tableau" &&
                                    selected.col === colIdx &&
                                    selected.index === cardIdx
                                  ) {
                                    if (!autoMoveSelection(selected)) setSelected(null);
                                    return;
                                  }
                                  if (selected && tryMove(selected, "tableau", colIdx)) {
                                    return;
                                  }
                                  soundFX.cardSnap();
                                  setSelected({
                                    source: "tableau",
                                    col: colIdx,
                                    index: cardIdx,
                                  });
                                }
                              : undefined
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="shrink-0 flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleUndo}
              disabled={history.length === 0 || autoCompleting}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 px-2.5 py-1 text-[10px] font-bold text-white"
            >
              <RotateCcw className="h-3 w-3" /> Undo
            </button>
            <button
              onClick={handleHint}
              disabled={autoCompleting}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 px-2.5 py-1 text-[10px] font-black text-white"
            >
              <Lightbulb className="h-3 w-3" /> Hint
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {canAutoComplete && (
              <button
                onClick={() => setAutoCompleting(true)}
                className="inline-flex items-center gap-1 rounded-lg gk-btn-primary px-3 py-1 text-[10px] font-black text-white animate-pulse"
              >
                <FastForward className="h-3 w-3" /> Auto-Complete!
              </button>
            )}
            <button
              onClick={() => finishRace(score, rivalScore, "Submitted Score")}
              className="inline-flex items-center gap-1 rounded-lg gk-btn-gold px-3 py-1 text-[10px] font-black"
            >
              <Flag className="h-3 w-3" /> Submit
            </button>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
