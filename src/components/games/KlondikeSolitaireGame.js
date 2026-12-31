"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FastForward,
  Lightbulb,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const KLONDIKE_MODES = [
  {
    id: "draw1",
    name: "Draw 1 Classic",
    tag: "Solo • Relaxed",
    desc: "Flip 1 card at a time with unlimited stock recycles & Smart Hints.",
    entryCoins: 100,
    prizeCoins: 260,
    opponents: 0,
    drawCount: 1,
    maxRecycles: 99,
    vegas: false,
  },
  {
    id: "draw3",
    name: "Draw 3 Pro",
    tag: "Solo • Skill",
    desc: "Classic 3-card turn challenge with higher coin reward on completion.",
    entryCoins: 150,
    prizeCoins: 420,
    opponents: 0,
    drawCount: 3,
    maxRecycles: 99,
    vegas: false,
  },
  {
    id: "vegas",
    name: "Vegas Rules",
    tag: "-$52 Buy-in",
    desc: "Authentic Vegas scoring (+$5 per foundation card, max 3 stock passes).",
    entryCoins: 200,
    prizeCoins: 580,
    opponents: 0,
    drawCount: 3,
    maxRecycles: 2,
    vegas: true,
  },
];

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

function findKlondikeHint(board, recyclesLeft) {
  if (!board) return null;
  const topWaste = board.waste[board.waste.length - 1];

  if (topWaste && board.foundations.some((f) => canFoundationDrop(topWaste, f))) {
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
    if (board.foundations.some((f) => canFoundationDrop(top, f))) {
      return {
        type: "tableau",
        cardId: top.id,
        text: `Hint: Send ${top.rank} (Col ${c + 1}) to Foundation!`,
      };
    }
  }
  for (let c = 0; c < 7; c++) {
    const col = board.tableau[c];
    const firstUp = col.findIndex((card) => card.faceUp);
    if (firstUp === -1) continue;
    const lead = col[firstUp];
    for (let dest = 0; dest < 7; dest++) {
      if (dest === c) continue;
      if (
        firstUp === 0 &&
        SOL_VAL[lead.rank] === 13 &&
        board.tableau[dest].length === 0
      ) {
        continue;
      }
      if (canTableauDrop(lead, board.tableau[dest])) {
        return {
          type: "tableau",
          cardId: lead.id,
          text: `Hint: Move ${lead.rank} (Col ${c + 1}) → Col ${dest + 1}`,
        };
      }
    }
  }
  if (topWaste) {
    for (let dest = 0; dest < 7; dest++) {
      if (canTableauDrop(topWaste, board.tableau[dest])) {
        return {
          type: "waste",
          cardId: topWaste.id,
          text: `Hint: Place ${topWaste.rank} onto Col ${dest + 1}`,
        };
      }
    }
  }
  if (board.stock.length > 0 || (board.waste.length > 0 && recyclesLeft > 0)) {
    return { type: "stock", cardId: null, text: "Hint: Draw from the Stock pile!" };
  }
  return { type: "none", cardId: null, text: "No direct moves — try Undo or New Deal." };
}

function getColumnOverlap(colLength, isFaceUp) {
  if (colLength >= 11) return isFaceUp ? -40 : -46;
  if (colLength >= 8) return isFaceUp ? -36 : -42;
  return isFaceUp ? -32 : -38;
}

export default function KlondikeSolitaireGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(KLONDIKE_MODES[0]);
  const [board, setBoard] = useState(null);
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [lastMovedInfo, setLastMovedInfo] = useState(null);
  const [hintInfo, setHintInfo] = useState(null);
  const [autoCompleting, setAutoCompleting] = useState(false);

  const [recyclesUsed, setRecyclesUsed] = useState(0);
  const [moves, setMoves] = useState(0);
  const [score, setScore] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [statusText, setStatusText] = useState("Choose a Klondike mode...");
  const [result, setResult] = useState(null);

  const startDealForMode = useCallback(
    (modeObj, chargeEntry = true) => {
      if (chargeEntry) deductCoins(modeObj.entryCoins);
      setActiveMode(modeObj);
      setBoard(createKlondikeBoard());
      setHistory([]);
      setSelected(null);
      setLastMovedInfo(null);
      setHintInfo(null);
      setAutoCompleting(false);
      setRecyclesUsed(0);
      setMoves(0);
      setScore(modeObj.vegas ? -52 : 0);
      setElapsed(0);
      setResult(null);
      setSetupOpen(false);
      setStatusText(
        `${modeObj.name}: Double-tap any card for Auto-Move, or tap Hint!`
      );
      soundFX.cardDeal();
    },
    [deductCoins]
  );

  const handleStartMatch = useCallback(
    ({ mode }) => {
      startDealForMode(mode, true);
    },
    [startDealForMode]
  );

  useEffect(() => {
    if (setupOpen || !board || result) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [setupOpen, board, result]);

  const foundationTotal = useMemo(() => {
    if (!board) return 0;
    return board.foundations.reduce((sum, f) => sum + f.length, 0);
  }, [board]);

  const canAutoComplete = useMemo(() => {
    if (!board || result || autoCompleting || foundationTotal >= 52) return false;
    const allFaceUp = board.tableau.every((col) => col.every((c) => c.faceUp));
    return allFaceUp && board.stock.length === 0 && board.waste.length === 0;
  }, [board, result, autoCompleting, foundationTotal]);

  // Step-by-Step Animated Auto-Complete!
  useEffect(() => {
    if (!autoCompleting || !board || result) return;
    const timer = setTimeout(() => {
      const nextTableau = board.tableau.map((c) => [...c]);
      const nextFoundations = board.foundations.map((f) => [...f]);
      let moved = false;

      for (let c = 0; c < 7 && !moved; c++) {
        const col = nextTableau[c];
        if (!col.length) continue;
        const top = col[col.length - 1];
        for (let f = 0; f < 4; f++) {
          if (canFoundationDrop(top, nextFoundations[f])) {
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
        setScore((s) => s + (activeMode.vegas ? 5 : 100));
        setMoves((m) => m + 1);
      } else {
        setAutoCompleting(false);
      }
    }, 70);

    return () => clearTimeout(timer);
  }, [autoCompleting, board, result, activeMode.vegas]);

  // Win Check
  useEffect(() => {
    if (board && !result && foundationTotal === 52) {
      setAutoCompleting(false);
      soundFX.winFanfare();
      recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
      setResult({
        won: true,
        title: "Klondike Mastered!",
        subtitle: `Cleared all 52 cards in ${moves} moves (${elapsed}s)!`,
        coinDelta: activeMode.prizeCoins,
        scoreboard: [
          {
            name: playerName,
            score: activeMode.vegas ? `$${score}` : `${score + 500} pts`,
            isUser: true,
          },
        ],
      });
    }
  }, [
    board,
    result,
    foundationTotal,
    moves,
    elapsed,
    score,
    activeMode,
    playerName,
    recordMatch,
  ]);

  const pushState = (nextBoard, pts = 0, moveTag = null) => {
    setHistory((prev) => [
      ...prev.slice(-30),
      { board, moves, score, recyclesUsed },
    ]);
    setBoard(nextBoard);
    setMoves((m) => m + 1);
    setScore((s) => (activeMode.vegas ? s + pts : Math.max(0, s + pts)));
    setSelected(null);
    setHintInfo(null);
    setLastMovedInfo(moveTag);
  };

  const handleUndo = () => {
    if (history.length === 0 || result || autoCompleting) return;
    const prev = history[history.length - 1];
    setBoard(prev.board);
    setMoves(prev.moves);
    setScore(prev.score);
    setRecyclesUsed(prev.recyclesUsed);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
    setHintInfo(null);
    setLastMovedInfo(null);
    soundFX.cardSnap();
  };

  const handleHint = () => {
    if (!board || result || autoCompleting) return;
    soundFX.chipClick();
    const h = findKlondikeHint(board, activeMode.maxRecycles - recyclesUsed);
    setHintInfo(h);
    if (h?.text) setStatusText(h.text);
  };

  const handleStockTap = () => {
    if (!board || result || autoCompleting) return;
    setSelected(null);
    if (board.stock.length > 0) {
      const nextStock = [...board.stock];
      const drawn = [];
      for (let i = 0; i < activeMode.drawCount && nextStock.length > 0; i++) {
        drawn.push({ ...nextStock.pop(), faceUp: true });
      }
      soundFX.cardSnap();
      pushState({ ...board, stock: nextStock, waste: [...board.waste, ...drawn] }, 0);
    } else if (board.waste.length > 0) {
      if (recyclesUsed >= activeMode.maxRecycles) {
        soundFX.loseTone();
        setStatusText("Vegas Pass Limit reached! Finish moves or start a New Deal.");
        return;
      }
      const recycled = [...board.waste]
        .reverse()
        .map((c) => ({ ...c, faceUp: false }));
      soundFX.cardDeal();
      setRecyclesUsed((r) => r + 1);
      pushState(
        { ...board, stock: recycled, waste: [] },
        activeMode.vegas ? 0 : -15
      );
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
      pts = activeMode.vegas ? 5 : 100;
    } else if (destType === "tableau") {
      if (sel.source === "tableau" && sel.col === destIdx) return false;
      if (!canTableauDrop(cards[0], nextTableau[destIdx])) return false;
      nextTableau[destIdx].push(...cards);
      pts = activeMode.vegas ? 0 : sel.source === "waste" ? 25 : 10;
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
        if (!activeMode.vegas) pts += 25;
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
      pts,
      {
        cardId: cards[0].id,
        fromCol: sel.source === "tableau" ? sel.col : -1,
        toCol: destType === "tableau" ? destIdx : -1,
      }
    );
    return true;
  };

  // Ping-Pong Free Quick Auto-Move
  const quickAutoMove = (sel) => {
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

  const mins = Math.floor(elapsed / 60);
  const secs = String(elapsed % 60).padStart(2, "0");
  const visibleWaste = board ? board.waste.slice(-3) : [];
  const recyclesLeft = Math.max(0, activeMode.maxRecycles - recyclesUsed);

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${activeMode.name} • ${mins}:${secs}`}
      result={result}
      onPlayAgain={() => setSetupOpen(true)}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={KLONDIKE_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      {board && (
        <div className="flex-1 min-h-0 flex flex-col justify-between rounded-2xl gk-felt-table p-1.5 sm:p-2.5 gap-1.5 overflow-hidden">
          {/* Compact Top Stats */}
          <div className="shrink-0 flex items-center justify-between rounded-xl bg-black/45 border border-white/10 px-2.5 py-1 text-[10px] sm:text-xs">
            <span className="font-black text-amber-300">
              {activeMode.vegas ? `Vegas: $${score}` : `Score: ${score}`}
            </span>
            <span className="font-bold text-emerald-300">
              Foundations: {foundationTotal}/52
            </span>
            <span className="font-mono text-slate-200">
              M:{moves} • {mins}:{secs}
            </span>
          </div>

          {/* Stock, Waste & 4 Foundations */}
          <div className="shrink-0 flex items-center justify-between gap-2 rounded-xl bg-black/25 border border-white/10 px-2 py-1">
            <div className="flex items-center gap-2.5">
              <div
                className={
                  hintInfo?.type === "stock"
                    ? "ring-2 ring-emerald-400 rounded-md animate-pulse"
                    : ""
                }
              >
                {board.stock.length > 0 ? (
                  <PlayingCard faceDown size="sm" onClick={handleStockTap} />
                ) : (
                  <button
                    onClick={handleStockTap}
                    disabled={recyclesLeft <= 0}
                    className="gk-card-sm rounded-[6px] border border-dashed border-amber-400/55 bg-black/35 disabled:opacity-30 flex flex-col items-center justify-center text-amber-300"
                    title="Recycle Stock"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {activeMode.vegas && (
                      <span className="text-[7px] font-black">{recyclesLeft}</span>
                    )}
                  </button>
                )}
              </div>

              <div className="flex items-center -space-x-6 sm:-space-x-7">
                {visibleWaste.length > 0 ? (
                  visibleWaste.map((c, idx) => {
                    const isTop = idx === visibleWaste.length - 1;
                    return (
                      <PlayingCard
                        key={c.id}
                        card={c}
                        size="sm"
                        selected={isTop && selected?.source === "waste"}
                        highlight={isTop && hintInfo?.cardId === c.id}
                        playable={isTop}
                        onClick={
                          isTop && !autoCompleting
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
                  <div className="gk-card-sm rounded-[6px] border border-dashed border-white/20" />
                )}
              </div>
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

          {/* 7-Column Dynamically Compressed Tableau */}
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
              <button
                onClick={() => startDealForMode(activeMode, false)}
                disabled={autoCompleting}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[10px] font-bold text-white"
              >
                <RefreshCw className="h-3 w-3" /> Redraw
              </button>
            </div>

            {canAutoComplete ? (
              <button
                onClick={() => setAutoCompleting(true)}
                className="inline-flex items-center gap-1 rounded-lg gk-btn-gold px-3 py-1 text-[10px] font-black animate-pulse"
              >
                <FastForward className="h-3.5 w-3.5" /> Auto-Complete!
              </button>
            ) : (
              <span className="text-[9px] text-emerald-200/80 hidden sm:inline">
                Double-tap any card for instant Auto-Move
              </span>
            )}
          </div>
        </div>
      )}
    </GameShell>
  );
}
