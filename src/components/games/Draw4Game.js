"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  Clock,
  PlusCircle,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const COLORS = ["red", "blue", "green", "yellow"];
const TURN_SECONDS = 20;

const COLOR_BADGES = {
  red: "bg-rose-600 text-white border-rose-300",
  blue: "bg-sky-600 text-white border-sky-300",
  green: "bg-emerald-600 text-white border-emerald-300",
  yellow: "bg-amber-400 text-slate-950 border-amber-200",
};

function createDraw4Deck() {
  const deck = [];
  let uid = 1;
  COLORS.forEach((color) => {
    deck.push({ id: `d4-${uid++}`, kind: "draw4", color, type: "num", label: "0" });
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⊘", "⇄", "+2"].forEach((lbl) => {
      const type =
        lbl === "⊘" ? "skip" : lbl === "⇄" ? "reverse" : lbl === "+2" ? "draw2" : "num";
      deck.push({ id: `d4-${uid++}`, kind: "draw4", color, type, label: lbl });
      deck.push({ id: `d4-${uid++}`, kind: "draw4", color, type, label: lbl });
    });
  });
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `d4-${uid++}`, kind: "draw4", color: "wild", type: "wild", label: "W" });
    deck.push({ id: `d4-${uid++}`, kind: "draw4", color: "wild", type: "wild4", label: "+4" });
  }
  return shuffleDeck(deck);
}

function canPlayDraw4Card(card, topCard, activeColor) {
  if (!card || !topCard) return false;
  if (card.color === "wild") return true;
  if (card.color === activeColor) return true;
  if (card.label === topCard.label) return true;
  return false;
}

export default function Draw4Game({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]);
  const [hands, setHands] = useState([[], [], [], []]);
  const [drawPile, setDrawPile] = useState([]);
  const [discardPile, setDiscardPile] = useState([]);
  const [activeColor, setActiveColor] = useState("red");
  const [direction, setDirection] = useState(1);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [pendingWildCard, setPendingWildCard] = useState(null);
  const [drawnPlayableCard, setDrawnPlayableCard] = useState(null);
  const [calledLastCard, setCalledLastCard] = useState(false);
  const [statusText, setStatusText] = useState("Matching Draw 4 table...");
  const [result, setResult] = useState(null);

  const startMatch = useCallback(
    (opps) => {
      deductCoins(game.entryCoins);
      const deck = createDraw4Deck();
      const dealt = [
        deck.splice(0, 7),
        deck.splice(0, 7),
        deck.splice(0, 7),
        deck.splice(0, 7),
      ];
      let firstIdx = deck.findIndex((c) => c.color !== "wild" && c.type === "num");
      if (firstIdx < 0) firstIdx = 0;
      const [firstCard] = deck.splice(firstIdx, 1);

      const list = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
        },
        ...opps,
      ];

      setPlayers(list);
      setHands(dealt);
      setDrawPile(deck);
      setDiscardPile([firstCard]);
      setActiveColor(firstCard.color);
      setDirection(1);
      setTurnIndex(0);
      setTurnTimer(TURN_SECONDS);
      setPendingWildCard(null);
      setDrawnPlayableCard(null);
      setCalledLastCard(false);
      setResult(null);
      setStatusText("Your Turn: Match Color, Symbol, or play Wild!");
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins, playerName]
  );

  const handleMatched = useCallback(
    (opps) => {
      setMatching(false);
      startMatch(opps);
    },
    [startMatch]
  );

  const drawCardsSafely = (count, currDraw, currDiscard) => {
    let dPile = [...currDraw];
    let disPile = [...currDiscard];
    const drawn = [];
    for (let i = 0; i < count; i++) {
      if (dPile.length === 0 && disPile.length > 1) {
        const top = disPile.pop();
        dPile = shuffleDeck(disPile);
        disPile = [top];
      }
      if (dPile.length > 0) drawn.push(dPile.pop());
    }
    return { drawn, nextDraw: dPile, nextDiscard: disPile };
  };

  const executePlay = useCallback(
    (pIdx, card, chosenColor = null) => {
      soundFX.cardSnap();
      const nextColor = card.color === "wild" ? chosenColor || "red" : card.color;
      let nextDir = direction;
      let step = 1;
      let penaltyCards = 0;

      if (card.type === "reverse") nextDir = direction * -1;
      else if (card.type === "skip") step = 2;
      else if (card.type === "draw2") {
        penaltyCards = 2;
        step = 2;
      } else if (card.type === "wild4") {
        penaltyCards = 4;
        step = 2;
      }

      let nextHands = hands.map((h, i) =>
        i === pIdx ? h.filter((c) => c.id !== card.id) : [...h]
      );
      let nextDraw = [...drawPile];
      let nextDiscard = [...discardPile, card];
      let forgotLastNote = "";

      // Check LAST CARD callout rule when user drops to 1 card!
      if (pIdx === 0 && nextHands[0].length === 1 && !calledLastCard) {
        const pen = drawCardsSafely(2, nextDraw, nextDiscard);
        nextDraw = pen.nextDraw;
        nextDiscard = pen.nextDiscard;
        nextHands[0] = [...nextHands[0], ...pen.drawn];
        forgotLastNote = " (Forgot LAST CARD call: +2 penalty!)";
        soundFX.loseTone();
      }
      if (pIdx === 0) setCalledLastCard(false);

      // Immediate Winner Check
      if (nextHands[pIdx].length === 0) {
        setHands(nextHands);
        setDiscardPile(nextDiscard);
        setActiveColor(nextColor);
        const userWon = pIdx === 0;
        if (userWon) {
          soundFX.winFanfare();
          recordMatch({ won: true, coinDelta: game.prizeCoins });
        } else {
          soundFX.loseTone();
          recordMatch({ won: false, coinDelta: 0 });
        }
        setResult({
          won: userWon,
          title: userWon ? "You Cleared Your Hand!" : `${players[pIdx]?.name} Won`,
          subtitle: userWon
            ? "First to zero cards in Draw 4 Gamerkie!"
            : "Outplayed on the final stretch.",
          coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
          scoreboard: players
            .map((p, i) => ({
              name: p.name,
              score: `${nextHands[i].length} cards left`,
              raw: nextHands[i].length,
              isUser: p.isUser,
            }))
            .sort((a, b) => a.raw - b.raw),
        });
        return;
      }

      // Apply +2 / +4 to victim
      if (penaltyCards > 0) {
        const victimIdx = (pIdx + nextDir + 4) % 4;
        const pulled = drawCardsSafely(penaltyCards, nextDraw, nextDiscard);
        nextDraw = pulled.nextDraw;
        nextDiscard = pulled.nextDiscard;
        nextHands[victimIdx] = [...nextHands[victimIdx], ...pulled.drawn];
      }

      const nextTurn = (pIdx + nextDir * step + 8) % 4;
      setHands(nextHands);
      setDrawPile(nextDraw);
      setDiscardPile(nextDiscard);
      setActiveColor(nextColor);
      setDirection(nextDir);
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      setDrawnPlayableCard(null);

      const actionMsg =
        card.type === "wild4"
          ? `played Wild +4 (${nextColor.toUpperCase()})!`
          : card.type === "draw2"
          ? "played Draw +2!"
          : card.type === "skip"
          ? "skipped next player!"
          : card.type === "reverse"
          ? "reversed direction!"
          : `played ${card.label}`;

      if (nextTurn === 0) {
        soundFX.turnAlert();
        setStatusText(`${players[pIdx]?.shortName} ${actionMsg}${forgotLastNote} — Your turn!`);
      } else {
        setStatusText(`${players[pIdx]?.shortName} ${actionMsg}${forgotLastNote}`);
      }
    },
    [
      direction,
      hands,
      drawPile,
      discardPile,
      calledLastCard,
      players,
      game.entryCoins,
      game.prizeCoins,
      recordMatch,
    ]
  );

  const handleUserCardClick = (card) => {
    if (turnIndex !== 0 || result || pendingWildCard || drawnPlayableCard) return;
    const topCard = discardPile[discardPile.length - 1];
    if (!canPlayDraw4Card(card, topCard, activeColor)) return;

    if (card.color === "wild") {
      setPendingWildCard(card);
      return;
    }
    executePlay(0, card);
  };

  const handleUserDraw = useCallback(() => {
    if (turnIndex !== 0 || result || pendingWildCard || drawnPlayableCard) return;
    const { drawn, nextDraw, nextDiscard } = drawCardsSafely(1, drawPile, discardPile);
    if (drawn.length === 0) return;

    soundFX.cardDeal();
    const drawnCard = drawn[0];
    setDrawPile(nextDraw);
    setDiscardPile(nextDiscard);
    setHands((prev) => prev.map((h, i) => (i === 0 ? [...h, drawnCard] : h)));
    setCalledLastCard(false);

    const topCard = nextDiscard[nextDiscard.length - 1];
    if (canPlayDraw4Card(drawnCard, topCard, activeColor)) {
      // Authentic Draw-and-Play rule!
      setDrawnPlayableCard(drawnCard);
      setStatusText(`You drew ${drawnCard.label} — Play it now or Keep & Pass!`);
      return;
    }

    const nextTurn = (0 + direction + 4) % 4;
    setTurnIndex(nextTurn);
    setTurnTimer(TURN_SECONDS);
    setStatusText(`No match drawn. ${players[nextTurn]?.shortName}'s turn...`);
  }, [turnIndex, result, pendingWildCard, drawnPlayableCard, drawPile, discardPile, activeColor, direction, players]);

  // User turn timer
  useEffect(() => {
    if (matching || result || turnIndex !== 0 || pendingWildCard) return;
    const t = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) {
          if (drawnPlayableCard) {
            setDrawnPlayableCard(null);
            setTurnIndex((0 + direction + 4) % 4);
          } else {
            handleUserDraw();
          }
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [matching, result, turnIndex, pendingWildCard, drawnPlayableCard, direction, handleUserDraw]);

  // Opponents turn loop
  useEffect(() => {
    if (matching || result || turnIndex === 0 || pendingWildCard) return;

    const timer = setTimeout(() => {
      const topCard = discardPile[discardPile.length - 1];
      const hand = hands[turnIndex] || [];
      const playable = hand.filter((c) => canPlayDraw4Card(c, topCard, activeColor));

      if (playable.length > 0) {
        const nonWild = playable.filter((c) => c.color !== "wild");
        const pick = nonWild.length > 0 ? nonWild[0] : playable[0];

        let chosenColor = "red";
        if (pick.color === "wild") {
          const counts = { red: 0, blue: 0, green: 0, yellow: 0 };
          hand.forEach((c) => {
            if (counts[c.color] !== undefined) counts[c.color]++;
          });
          chosenColor = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
        }
        executePlay(turnIndex, pick, chosenColor);
      } else {
        const { drawn, nextDraw, nextDiscard } = drawCardsSafely(1, drawPile, discardPile);
        soundFX.cardSnap();
        setDrawPile(nextDraw);
        setDiscardPile(nextDiscard);
        setHands((prev) =>
          prev.map((h, i) => (i === turnIndex ? [...h, ...drawn] : h))
        );
        const nextTurn = (turnIndex + direction + 4) % 4;
        setTurnIndex(nextTurn);
        setTurnTimer(TURN_SECONDS);
        setStatusText(
          nextTurn === 0
            ? `${players[turnIndex]?.shortName} drew a card — Your turn!`
            : `${players[turnIndex]?.shortName} drew a card`
        );
        if (nextTurn === 0) soundFX.turnAlert();
      }
    }, 820);

    return () => clearTimeout(timer);
  }, [
    matching,
    result,
    turnIndex,
    pendingWildCard,
    discardPile,
    hands,
    activeColor,
    drawPile,
    direction,
    players,
    executePlay,
  ]);

  const topDiscard = discardPile[discardPile.length - 1] || null;
  const showLastCardBtn = turnIndex === 0 && hands[0]?.length === 2 && !calledLastCard;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Active: ${activeColor.toUpperCase()}`}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-blue p-2.5 sm:p-4 gap-3">
        {/* Opponents */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {players.slice(1).map((opp, idx) => {
            const pIdx = idx + 1;
            const active = turnIndex === pIdx;
            const count = hands[pIdx]?.length || 0;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/50 border px-2.5 py-2 flex items-center justify-between gap-2 ${
                  active ? "border-amber-400 animate-turn-ring" : "border-white/10"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${opp.avatarColor} flex items-center justify-center text-[11px] font-black text-white`}
                  >
                    {opp.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{opp.shortName}</p>
                    <p className="text-[10px] text-slate-300">{count} cards</p>
                  </div>
                </div>
                {count === 1 && (
                  <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white animate-pulse">
                    LAST!
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Center Piles, Wild Picker & Draw-and-Play Prompt */}
        <div className="flex flex-col items-center justify-center gap-3 py-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`rounded-full border px-3.5 py-1 text-xs font-black uppercase tracking-wider shadow ${COLOR_BADGES[activeColor]}`}
            >
              Color: {activeColor}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-black/50 border border-white/15 px-3 py-1 text-xs font-bold text-slate-200">
              {direction === 1 ? (
                <>
                  <RotateCw className="h-3.5 w-3.5 text-emerald-400" /> Clockwise
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5 text-amber-400" /> Reverse
                </>
              )}
            </span>
          </div>

          <div className="flex items-center justify-center gap-7">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-slate-300">
                Draw ({drawPile.length})
              </span>
              <PlayingCard
                faceDown
                size="md"
                onClick={handleUserDraw}
                className={turnIndex === 0 && !drawnPlayableCard ? "ring-2 ring-amber-400" : ""}
              />
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-slate-300">Top Card</span>
              {topDiscard && (
                <PlayingCard card={topDiscard} size="md" animate="animate-play" />
              )}
            </div>
          </div>

          {/* Draw-and-Play Quick Prompt */}
          {drawnPlayableCard && !pendingWildCard && (
            <div className="rounded-2xl bg-black/85 border-2 border-emerald-400 p-3 flex flex-wrap items-center justify-center gap-3 animate-deal">
              <span className="text-xs font-bold text-emerald-300">
                Drawn card ({drawnPlayableCard.label}) is playable!
              </span>
              <button
                onClick={() => {
                  const c = drawnPlayableCard;
                  setDrawnPlayableCard(null);
                  if (c.color === "wild") setPendingWildCard(c);
                  else executePlay(0, c);
                }}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-black text-slate-950"
              >
                Play Now
              </button>
              <button
                onClick={() => {
                  setDrawnPlayableCard(null);
                  const nextTurn = (0 + direction + 4) % 4;
                  setTurnIndex(nextTurn);
                  setTurnTimer(TURN_SECONDS);
                }}
                className="rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-1.5 text-xs font-bold text-white"
              >
                Keep & Pass
              </button>
            </div>
          )}

          {/* Wild Color Picker */}
          {pendingWildCard && (
            <div className="rounded-2xl bg-black/90 border-2 border-amber-400 p-4 text-center animate-deal">
              <p className="text-xs font-black text-amber-300 mb-3">
                Choose the Next Active Color
              </p>
              <div className="grid grid-cols-4 gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      const card = pendingWildCard;
                      setPendingWildCard(null);
                      executePlay(0, card, c);
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-black uppercase ${COLOR_BADGES[c]}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Controls & Hand */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/50 border border-white/10 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">
                {playerName} ({hands[0]?.length || 0} cards)
              </span>
              {turnIndex === 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-black ${
                    turnTimer <= 6
                      ? "bg-rose-600 text-white animate-pulse"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  <Clock className="h-3 w-3" /> {turnTimer}s
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {showLastCardBtn && (
                <button
                  onClick={() => {
                    soundFX.winFanfare();
                    setCalledLastCard(true);
                    setStatusText("LAST CARD Called! Play your second-last card safely.");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg gk-btn-primary px-3 py-1 text-xs font-black text-white animate-bounce"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  CALL LAST!
                </button>
              )}
              {calledLastCard && (
                <span className="rounded-lg bg-emerald-500/20 border border-emerald-400 px-2.5 py-1 text-[10px] font-black text-emerald-300">
                  LAST CALLED ✓
                </span>
              )}
              <button
                onClick={handleUserDraw}
                disabled={turnIndex !== 0 || !!pendingWildCard || !!drawnPlayableCard}
                className="inline-flex items-center gap-1 rounded-lg gk-btn-gold disabled:opacity-35 px-3 py-1 text-xs font-black"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Draw
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 min-h-[96px]">
            {(hands[0] || []).map((card) => {
              const valid =
                turnIndex === 0 &&
                !drawnPlayableCard &&
                canPlayDraw4Card(card, topDiscard, activeColor);
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  playable={valid}
                  dimmed={turnIndex === 0 && !valid}
                  onClick={() => valid && handleUserCardClick(card)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </GameShell>
  );
}
