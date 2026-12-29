"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  FastForward,
  Flag,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Zap,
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

const MATCH_SECONDS = 180;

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

  // 1. Foundation move from Waste
  if (topWaste && board.foundations.some((f) => canStackFoundation(topWaste, f))) {
    return { type: "waste", cardId: topWaste.id, text: `Hint: Send ${topWaste.rank} from Waste to Foundation!` };
  }

  // 2. Foundation move from Tableau top
  for (let c = 0; c < 7; c++) {
    const col = board.tableau[c];
    if (!col.length) continue;
    const top = col[col.length - 1];
    if (board.foundations.some((f) => canStackFoundation(top, f))) {
      return { type: "tableau", cardId: top.id, text: `Hint: Send ${top.rank} (Col ${c + 1}) to Foundation!` };
    }
  }

  // 3. Tableau move that uncovers a face-down card or fills a King column
  for (let c = 0; c < 7; c++) {
    const col = board.tableau[c];
    const firstFaceUp = col.findIndex((card) => card.faceUp);
    if (firstFaceUp === -1) continue;
    const leadCard = col[firstFaceUp];
    for (let dest = 0; dest < 7; dest++) {
      if (dest === c) continue;
      if (firstFaceUp === 0 && SOL_VAL[leadCard.rank] === 13 && board.tableau[dest].length === 0) {
        continue; // Avoid pointless King-to-empty loop
      }
      if (canStackTableau(leadCard, board.tableau[dest])) {
        return {
          type: "tableau",
          cardId: leadCard.id,
          text: `Hint: Move ${leadCard.rank} from Col ${c + 1} to Col ${dest + 1}!`,
        };
      }
    }
  }

  // 4. Waste to Tableau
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

  // 5. Stock draw / recycle
  if (board.stock.length > 0 || board.waste.length > 0) {
    return { type: "stock", cardId: null, text: "Hint: Tap the Stock deck to reveal a fresh card!" };
  }

  return { type: "none", cardId: null, text: "No direct moves left — tap Submit Score to lock your points." };
}

export default function CubeSolitaireGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [rival, setRival] = useState(null);
  const [board, setBoard] = useState({
    tableau: [[], [], [], [], [], [], []],
    stock: [],
    waste: [],
    foundations: [[], [], [], []],
  });
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [hintInfo, setHintInfo] = useState(null);
  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(MATCH_SECONDS);
  const [statusText, setStatusText] = useState("Matching Speed Solitaire rival...");
  const [result, setResult] = useState(null);

  const startRace = useCallback(
    (opp) => {
      deductCoins(game.entryCoins);
      setRival(opp);
      setBoard(dealSolitaireState());
      setHistory([]);
      setSelected(null);
      setHintInfo(null);
      setScore(0);
      setRivalScore(0);
      setCombo(0);
      setTimeLeft(MATCH_SECONDS);
      setResult(null);
      setStatusText("Tap a card twice for instant Auto-Move, or tap Hint anytime!");
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins]
  );

  const handleMatched = useCallback(
    (opps) => {
      setMatching(false);
      startRace(opps[0]);
    },
    [startRace]
  );

  const finishRace = useCallback(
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
        title: userWon ? "Cube Solitaire Winner!" : `${rival?.shortName} Finished Ahead`,
        subtitle: `${reason} • ${finalUserScore} pts vs ${finalRivalScore} pts`,
        coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
        scoreboard: [
          { name: playerName, score: `${finalUserScore} pts`, isUser: true },
          { name: rival?.name || "Challenger", score: `${finalRivalScore} pts` },
        ].sort((a, b) => parseInt(b.score, 10) - parseInt(a.score, 10)),
      });
    },
    [result, rival, game.entryCoins, game.prizeCoins, playerName, recordMatch]
  );

  useEffect(() => {
    if (matching || result) return;
    const timer = setInterval(() => {
      setTimeLeft((t) => (t <= 1 ? 0 : t - 1));
      if (Math.random() < 0.32) {
        setRivalScore((rs) => rs + (Math.random() > 0.62 ? 125 : 40));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [matching, result]);

  useEffect(() => {
    if (!matching && !result && timeLeft === 0) {
      finishRace(score, rivalScore, "Time's Up!");
    }
  }, [timeLeft, matching, result, score, rivalScore, finishRace]);

  const foundationCount = useMemo(
    () => board.foundations.reduce((sum, f) => sum + f.length, 0),
    [board.foundations]
  );

  const canAutoComplete = useMemo(() => {
    if (matching || result || foundationCount >= 52) return false;
    const allFaceUp = board.tableau.every((col) => col.every((c) => c.faceUp));
    return allFaceUp && board.stock.length === 0 && board.waste.length === 0;
  }, [matching, result, foundationCount, board]);

  useEffect(() => {
    if (!matching && !result && foundationCount === 52) {
      const timeBonus = timeLeft * 12;
      finishRace(
        score + timeBonus,
        rivalScore,
        `All 4 Foundations Cleared! (+${timeBonus} Time Bonus)`
      );
    }
  }, [foundationCount, matching, result, score, rivalScore, timeLeft, finishRace]);

  const commitState = (nextBoard, scoreDelta = 0, resetCombo = false) => {
    setHistory((prev) => [...prev.slice(-18), { board, score, combo }]);
    setBoard(nextBoard);
    if (scoreDelta > 0) setScore((s) => s + scoreDelta);
    setCombo((c) => (resetCombo ? 0 : scoreDelta >= 100 ? c + 1 : c));
    setSelected(null);
    setHintInfo(null);
  };

  const handleUndo = () => {
    if (history.length === 0 || result) return;
    const last = history[history.length - 1];
    setBoard(last.board);
    setScore(Math.max(0, last.score - 10));
    setCombo(0);
    setHistory((prev) => prev.slice(0, -1));
    setSelected(null);
    setHintInfo(null);
    soundFX.cardSnap();
  };

  const handleHint = () => {
    if (result) return;
    soundFX.chipClick();
    const h = findSmartSolitaireHint(board);
    setHintInfo(h);
    if (h?.text) setStatusText(h.text);
  };

  const handleAutoComplete = () => {
    if (!canAutoComplete) return;
    const allCards = [...board.foundations.flat(), ...board.tableau.flat()];
    const suits = ["spades", "hearts", "clubs", "diamonds"];
    const completedFoundations = suits.map((s) =>
      allCards
        .filter((c) => c.suit === s)
        .sort((a, b) => SOL_VAL[a.rank] - SOL_VAL[b.rank])
    );
    const remaining = 52 - foundationCount;
    soundFX.winFanfare();
    setBoard({
      tableau: [[], [], [], [], [], [], []],
      stock: [],
      waste: [],
      foundations: completedFoundations,
    });
    setScore((s) => s + remaining * 110);
    setHintInfo(null);
  };

  const handleStockClick = () => {
    if (result) return;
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
      false
    );
    return true;
  };

  const autoMoveSelection = (sel) => {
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

  const mins = Math.floor(timeLeft / 60);
  const secs = String(timeLeft % 60).padStart(2, "0");
  const topWaste = board.waste[board.waste.length - 1] || null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${mins}:${secs} • ${foundationCount}/52`}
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

      <div className="flex-1 flex flex-col rounded-3xl gk-felt-blue p-2 sm:p-4 gap-2.5">
        {/* Top Live Race HUD */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-2xl bg-black/50 border border-amber-400/40 px-2.5 py-1.5 text-center">
            <p className="text-[10px] font-bold text-amber-300 truncate">{playerName}</p>
            <p className="text-base sm:text-lg font-mono font-black text-white">{score}</p>
          </div>
          <div className="rounded-2xl bg-black/50 border border-white/15 px-2.5 py-1.5 flex flex-col items-center justify-center">
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-mono font-black text-emerald-300">
              <Clock className="h-3.5 w-3.5" /> {mins}:{secs}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
              <Zap className="h-3 w-3" /> Combo x{combo + 1}
            </span>
          </div>
          <div className="rounded-2xl bg-black/50 border border-rose-400/40 px-2.5 py-1.5 text-center">
            <p className="truncate text-[10px] font-bold text-rose-300">
              {rival?.shortName || "Challenger"}
            </p>
            <p className="text-base sm:text-lg font-mono font-black text-white">{rivalScore}</p>
          </div>
        </div>

        {/* Stock, Waste & 4 Foundations */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-black/25 rounded-2xl p-2 border border-white/10">
          <div className="flex items-center gap-2.5">
            <div className={hintInfo?.type === "stock" ? "ring-2 ring-emerald-400 rounded-lg animate-pulse" : ""}>
              {board.stock.length > 0 ? (
                <PlayingCard faceDown size="sm" onClick={handleStockClick} />
              ) : (
                <button
                  onClick={handleStockClick}
                  className="w-12 h-[68px] sm:w-14 sm:h-20 rounded-lg border-2 border-dashed border-amber-400/50 bg-black/30 flex items-center justify-center text-amber-300 hover:bg-black/50"
                  title="Recycle Waste"
                >
                  <RotateCcw className="h-5 w-5" />
                </button>
              )}
            </div>

            {topWaste ? (
              <PlayingCard
                card={topWaste}
                size="sm"
                selected={selected?.source === "waste"}
                playable
                className={
                  hintInfo?.cardId === topWaste.id
                    ? "ring-2 ring-emerald-400 animate-pulse"
                    : ""
                }
                onClick={() => {
                  if (selected?.source === "waste") {
                    if (!autoMoveSelection(selected)) setSelected(null);
                  } else {
                    soundFX.cardSnap();
                    setSelected({ source: "waste" });
                  }
                }}
              />
            ) : (
              <div className="w-12 h-[68px] sm:w-14 sm:h-20 rounded-lg border-2 border-dashed border-white/15" />
            )}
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
        <div className="grid grid-cols-7 gap-1 sm:gap-2 flex-1 min-h-[225px] pt-1">
          {board.tableau.map((col, colIdx) => (
            <div
              key={colIdx}
              onClick={() => col.length === 0 && selected && tryMove(selected, "tableau", colIdx)}
              className="flex flex-col items-center min-h-[160px]"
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
                    const isHinted = hintInfo?.cardId === card.id;
                    return (
                      <div
                        key={card.id}
                        style={{ marginTop: cardIdx === 0 ? 0 : card.faceUp ? -48 : -56 }}
                        className="relative"
                      >
                        <PlayingCard
                          card={card}
                          faceDown={!card.faceUp}
                          size="sm"
                          selected={isSel}
                          playable={card.faceUp}
                          className={
                            isHinted ? "ring-2 ring-emerald-400 animate-pulse" : ""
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

        {/* Bottom Pro Controls */}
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
          </div>

          <div className="flex items-center gap-2">
            {canAutoComplete ? (
              <button
                onClick={handleAutoComplete}
                className="inline-flex items-center gap-1 rounded-xl gk-btn-primary px-4 py-2 text-xs font-black text-white animate-pulse"
              >
                <FastForward className="h-3.5 w-3.5" /> Auto-Complete!
              </button>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-amber-200">
                <Sparkles className="h-3.5 w-3.5" /> Double-tap any card for instant Auto-Move
              </span>
            )}
            <button
              onClick={() => finishRace(score, rivalScore, "Submitted Score Early")}
              className="inline-flex items-center gap-1 rounded-xl gk-btn-gold px-3.5 py-2 text-xs font-black"
            >
              <Flag className="h-3.5 w-3.5" /> Submit
            </button>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
