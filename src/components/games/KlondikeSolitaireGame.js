"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FastForward,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const SOL_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

function createKlondikeBoard() {
  const deck = shuffleDeck(createDeck(Date.now()));
  const tableau = [];
  let idx = 0;
  for (let c = 0; c < 7; c++) {
    const col = [];
    for (let r = 0; r <= c; r++) {
      col.push({ ...deck[idx++], faceUp: r === c });
    }
    tableau.push(col);
  }
  return {
    tableau,
    stock: deck.slice(idx).map((c) => ({ ...c, faceUp: false })),
    waste: [],
    foundations: [[], [], [], []],
  };
}

function canTableauDrop(card, targetCol) {
  if (targetCol.length === 0) return SOL_VAL[card.rank] === 13;
  const top = targetCol[targetCol.length - 1];
  return (
    top.faceUp &&
    card.color !== top.color &&
    SOL_VAL[card.rank] === SOL_VAL[top.rank] - 1
  );
}

function canFoundationDrop(card, fPile) {
  if (fPile.length === 0) return SOL_VAL[card.rank] === 1;
  const top = fPile[fPile.length - 1];
  return card.suit === top.suit && SOL_VAL[card.rank] === SOL_VAL[top.rank] + 1;
}

function findKlondikeHint(board) {
  if (!board) return null;
  const topWaste = board.waste[board.waste.length - 1];

  if (topWaste && board.foundations.some((f) => canFoundationDrop(topWaste, f))) {
    return { type: "waste", cardId: topWaste.id, text: `Hint: Send ${topWaste.rank} from Waste to Foundation!` };
  }
  for (let c = 0; c < 7; c++) {
    const col = board.tableau[c];
    if (!col.length) continue;
    const top = col[col.length - 1];
    if (board.foundations.some((f) => canFoundationDrop(top, f))) {
      return { type: "tableau", cardId: top.id, text: `Hint: Send ${top.rank} (Col ${c + 1}) to Foundation!` };
    }
  }
  for (let c = 0; c < 7; c++) {
    const col = board.tableau[c];
    const firstUp = col.findIndex((card) => card.faceUp);
    if (firstUp === -1) continue;
    const lead = col[firstUp];
    for (let dest = 0; dest < 7; dest++) {
      if (dest === c) continue;
      if (firstUp === 0 && SOL_VAL[lead.rank] === 13 && board.tableau[dest].length === 0) continue;
      if (canTableauDrop(lead, board.tableau[dest])) {
        return { type: "tableau", cardId: lead.id, text: `Hint: Move ${lead.rank} (Col ${c + 1}) → Col ${dest + 1}` };
      }
    }
  }
  if (topWaste) {
    for (let dest = 0; dest < 7; dest++) {
      if (canTableauDrop(topWaste, board.tableau[dest])) {
        return { type: "waste", cardId: topWaste.id, text: `Hint: Place ${topWaste.rank} onto Col ${dest + 1}` };
      }
    }
  }
  if (board.stock.length > 0 || board.waste.length > 0) {
    return { type: "stock", cardId: null, text: "Hint: Draw a new card from the Stock pile!" };
  }
  return { type: "none", cardId: null, text: "No direct moves found — try Undo or New Deal." };
}

export default function KlondikeSolitaireGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [drawCount, setDrawCount] = useState(1);
  const [board, setBoard] = useState(null);
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [hintInfo, setHintInfo] = useState(null);
  const [moves, setMoves] = useState(0);
  const [score, setScore] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [statusText, setStatusText] = useState(
    "Tap a card twice for Auto-Move, or use Hint anytime!"
  );
  const [result, setResult] = useState(null);

  const startFreshDeal = useCallback(
    (newDraw = drawCount) => {
      deductCoins(game.entryCoins);
      setDrawCount(newDraw);
      setBoard(createKlondikeBoard());
      setHistory([]);
      setSelected(null);
      setHintInfo(null);
      setMoves(0);
      setScore(0);
      setElapsed(0);
      setResult(null);
      setStatusText(`Draw ${newDraw} Mode: Build all 4 suit foundations from Ace to King!`);
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins, drawCount]
  );

  useEffect(() => {
    startFreshDeal(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!board || result) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [board, result]);

  const foundationTotal = useMemo(() => {
    if (!board) return 0;
    return board.foundations.reduce((sum, f) => sum + f.length, 0);
  }, [board]);

  const canAutoComplete = useMemo(() => {
    if (!board || result) return false;
    const allFaceUp = board.tableau.every((col) => col.every((c) => c.faceUp));
    return (
      allFaceUp &&
      board.stock.length === 0 &&
      board.waste.length === 0 &&
      foundationTotal < 52
    );
  }, [board, result, foundationTotal]);

  useEffect(() => {
    if (board && !result && foundationTotal === 52) {
      soundFX.winFanfare();
      recordMatch({ won: true, coinDelta: game.prizeCoins });
      setResult({
        won: true,
        title: "Klondike Mastered!",
        subtitle: `Cleared all 52 cards in ${moves} moves (${elapsed}s)!`,
        coinDelta: game.prizeCoins,
        scoreboard: [{ name: playerName, score: `${score + 500} pts`, isUser: true }],
      });
    }
  }, [board, result, foundationTotal, moves, elapsed, score, game.prizeCoins, playerName, recordMatch]);

  const pushState = (nextBoard, pts = 0) => {
    setHistory((prev) => [...prev.slice(-30), { board, moves, score }]);
    setBoard(nextBoard);
    setMoves((m) => m + 1);
    setScore((s) => Math.max(0, s + pts));
    setSelected(null);
    setHintInfo(null);
  };

  const handleUndo = () => {
    if (history.length === 0 || result) return;
    const prev = history[history.length - 1];
    setBoard(prev.board);
    setMoves(prev.moves);
    setScore(prev.score);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
    setHintInfo(null);
    soundFX.cardSnap();
  };

  const handleHint = () => {
    if (!board || result) return;
    soundFX.chipClick();
    const h = findKlondikeHint(board);
    setHintInfo(h);
    if (h?.text) setStatusText(h.text);
  };

  const handleStockTap = () => {
    if (!board || result) return;
    setSelected(null);
    if (board.stock.length > 0) {
      const nextStock = [...board.stock];
      const drawn = [];
      for (let i = 0; i < drawCount && nextStock.length > 0; i++) {
        drawn.push({ ...nextStock.pop(), faceUp: true });
      }
      soundFX.cardSnap();
      pushState({ ...board, stock: nextStock, waste: [...board.waste, ...drawn] }, 0);
    } else if (board.waste.length > 0) {
      const recycled = [...board.waste]
        .reverse()
        .map((c) => ({ ...c, faceUp: false }));
      soundFX.cardDeal();
      pushState({ ...board, stock: recycled, waste: [] }, -15);
    }
  };

  const tryMove = (sel, destType, destIdx) => {
    if (!board) return false;
    const nextTableau = board.tableau.map((c) => [...c]);
    const nextWaste = [...board.waste];
    const nextFoundations = board.foundations.map((f) => [...f]);

    let cards = [];
    if (sel.source === "waste") {
      if (!nextWaste.length) return false;
      cards = [nextWaste[nextWaste.length - 1]];
    } else if (sel.source === "tableau") {
      const col = nextTableau[sel.col];
      if (!col || sel.index >= col.length) return false;
      cards = col.slice(sel.index);
    }
    if (!cards.length) return false;

    let pts = 0;
    if (destType === "foundation") {
      if (cards.length !== 1) return false;
      if (!canFoundationDrop(cards[0], nextFoundations[destIdx])) return false;
      nextFoundations[destIdx].push(cards[0]);
      pts = 100;
    } else if (destType === "tableau") {
      if (sel.source === "tableau" && sel.col === destIdx) return false;
      if (!canTableauDrop(cards[0], nextTableau[destIdx])) return false;
      nextTableau[destIdx].push(...cards);
      pts = sel.source === "waste" ? 25 : 10;
    }

    if (sel.source === "waste") {
      nextWaste.pop();
    } else {
      nextTableau[sel.col] = nextTableau[sel.col].slice(0, sel.index);
      const rem = nextTableau[sel.col];
      if (rem.length > 0 && !rem[rem.length - 1].faceUp) {
        rem[rem.length - 1] = { ...rem[rem.length - 1], faceUp: true };
        pts += 25;
      }
    }

    soundFX.cardSnap();
    pushState(
      {
        ...board,
        tableau: nextTableau,
        waste: nextWaste,
        foundations: nextFoundations,
      },
      pts
    );
    return true;
  };

  const quickAutoMove = (sel) => {
    for (let f = 0; f < 4; f++) {
      if (tryMove(sel, "foundation", f)) return true;
    }
    for (let c = 0; c < 7; c++) {
      if (board.tableau[c].length > 0 && tryMove(sel, "tableau", c)) return true;
    }
    for (let c = 0; c < 7; c++) {
      if (board.tableau[c].length === 0 && tryMove(sel, "tableau", c)) return true;
    }
    return false;
  };

  const handleAutoComplete = () => {
    if (!board || !canAutoComplete) return;
    const allCards = [...board.foundations.flat(), ...board.tableau.flat()];
    const suits = ["spades", "hearts", "clubs", "diamonds"];
    const completedFoundations = suits.map((s) =>
      allCards
        .filter((c) => c.suit === s)
        .sort((a, b) => SOL_VAL[a.rank] - SOL_VAL[b.rank])
    );
    soundFX.winFanfare();
    setBoard({
      tableau: [[], [], [], [], [], [], []],
      stock: [],
      waste: [],
      foundations: completedFoundations,
    });
    setScore((s) => s + (52 - foundationTotal) * 100);
  };

  const mins = Math.floor(elapsed / 60);
  const secs = String(elapsed % 60).padStart(2, "0");
  const visibleWaste = board ? board.waste.slice(-3) : [];

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Moves: ${moves} • ${mins}:${secs}`}
      result={result}
      onPlayAgain={() => startFreshDeal(drawCount)}
      headerExtra={
        <div className="hidden lg:flex items-center gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
          {[1, 3].map((mode) => (
            <button
              key={mode}
              onClick={() => startFreshDeal(mode)}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                drawCount === mode
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Draw {mode}
            </button>
          ))}
        </div>
      }
    >
      {board && (
        <div className="flex-1 flex flex-col rounded-3xl gk-felt-table p-2 sm:p-4 gap-2.5">
          {/* Top Stats Strip */}
          <div className="flex items-center justify-between rounded-2xl bg-black/45 border border-white/10 px-3.5 py-1.5 text-xs">
            <span className="font-bold text-amber-300">Score: {score}</span>
            <span className="font-bold text-emerald-300">
              Foundations: {foundationTotal}/52
            </span>
            <span className="font-mono text-slate-200">
              {mins}:{secs}
            </span>
          </div>

          {/* Stock, Waste & Foundations */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-black/25 rounded-2xl p-2 border border-white/10">
            <div className="flex items-center gap-3">
              <div className={hintInfo?.type === "stock" ? "ring-2 ring-emerald-400 rounded-lg animate-pulse" : ""}>
                {board.stock.length > 0 ? (
                  <PlayingCard faceDown size="sm" onClick={handleStockTap} />
                ) : (
                  <button
                    onClick={handleStockTap}
                    className="w-12 h-[68px] sm:w-14 sm:h-20 rounded-lg border-2 border-dashed border-amber-400/50 bg-black/30 flex items-center justify-center text-amber-300"
                  >
                    <RefreshCw className="h-5 w-5" />
                  </button>
                )}
              </div>

              <div className="flex items-center -space-x-8">
                {visibleWaste.length > 0 ? (
                  visibleWaste.map((c, idx) => {
                    const isTop = idx === visibleWaste.length - 1;
                    return (
                      <PlayingCard
                        key={c.id}
                        card={c}
                        size="sm"
                        selected={isTop && selected?.source === "waste"}
                        playable={isTop}
                        className={
                          isTop && hintInfo?.cardId === c.id
                            ? "ring-2 ring-emerald-400 animate-pulse"
                            : ""
                        }
                        onClick={
                          isTop
                            ? () => {
                                if (selected?.source === "waste") {
                                  if (!quickAutoMove(selected)) setSelected(null);
                                } else {
                                  soundFX.cardSnap();
                                  setSelected({ source: "waste" });
                                }
                              }
                            : undefined
                        }
                      />
                    );
                  })
                ) : (
                  <div className="w-12 h-[68px] sm:w-14 sm:h-20 rounded-lg border-2 border-dashed border-white/15" />
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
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
                    className="w-12 h-[68px] sm:w-14 sm:h-20 rounded-lg border-2 border-dashed border-emerald-400/40 bg-black/25 flex items-center justify-center text-lg text-white/30 hover:border-amber-400"
                  >
                    {symbols[fIdx]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7-Column Compact Tableau */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 flex-1 min-h-[245px] pt-1">
            {board.tableau.map((col, colIdx) => (
              <div
                key={colIdx}
                onClick={() =>
                  col.length === 0 && selected && tryMove(selected, "tableau", colIdx)
                }
                className="flex flex-col items-center min-h-[175px]"
              >
                {col.length === 0 ? (
                  <div className="w-12 h-[68px] sm:w-14 sm:h-20 rounded-lg border-2 border-dashed border-white/20 bg-black/15 flex items-center justify-center text-[10px] font-bold text-white/30 cursor-pointer hover:border-amber-400">
                    K
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    {col.map((card, cardIdx) => {
                      const isSel =
                        selected?.source === "tableau" &&
                        selected.col === colIdx &&
                        cardIdx >= selected.index;
                      return (
                        <div
                          key={card.id}
                          style={{ marginTop: cardIdx === 0 ? 0 : card.faceUp ? -46 : -54 }}
                          className="relative"
                        >
                          <PlayingCard
                            card={card}
                            faceDown={!card.faceUp}
                            size="sm"
                            selected={isSel}
                            playable={card.faceUp}
                            className={
                              hintInfo?.cardId === card.id
                                ? "ring-2 ring-emerald-400 animate-pulse"
                                : ""
                            }
                            onClick={
                              card.faceUp
                                ? (e) => {
                                    e.stopPropagation();
                                    if (
                                      selected?.source === "tableau" &&
                                      selected.col === colIdx &&
                                      selected.index === cardIdx
                                    ) {
                                      if (!quickAutoMove(selected)) setSelected(null);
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

          {/* Bottom Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2">
              <button
                onClick={handleUndo}
                disabled={history.length === 0}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 px-3 py-2 text-xs font-bold text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Undo
              </button>
              <button
                onClick={handleHint}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-black text-white"
              >
                <Lightbulb className="h-3.5 w-3.5" /> Hint
              </button>
              <button
                onClick={() => startFreshDeal(drawCount)}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" /> New Deal
              </button>
            </div>

            {canAutoComplete ? (
              <button
                onClick={handleAutoComplete}
                className="inline-flex items-center gap-1.5 rounded-xl gk-btn-gold px-4 py-2 text-xs font-black animate-pulse"
              >
                <FastForward className="h-4 w-4" /> Auto-Complete!
              </button>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-emerald-200/80">
                <Sparkles className="h-3.5 w-3.5" /> Double-tap any card for instant Auto-Move
              </span>
            )}
          </div>
        </div>
      )}
    </GameShell>
  );
}
