"use client";

import { useCallback, useEffect, useState } from "react";
import { RotateCw, RotateCcw, PlusCircle } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const COLORS = ["red", "blue", "green", "yellow"];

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
  const [direction, setDirection] = useState(1); // 1 clockwise, -1 counter
  const [turnIndex, setTurnIndex] = useState(0);
  const [pendingWildCard, setPendingWildCard] = useState(null);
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
      // Start with a non-wild card
      let firstIdx = deck.findIndex((c) => c.color !== "wild");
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
      setPendingWildCard(null);
      setResult(null);
      setStatusText("Your turn: Match color, symbol, or play Wild!");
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

      if (card.type === "reverse") {
        nextDir = direction * -1;
      } else if (card.type === "skip") {
        step = 2;
      } else if (card.type === "draw2") {
        penaltyCards = 2;
        step = 2;
      } else if (card.type === "wild4") {
        penaltyCards = 4;
        step = 2;
      }

      const nextHands = hands.map((h, i) =>
        i === pIdx ? h.filter((c) => c.id !== card.id) : [...h]
      );

      let nextDraw = [...drawPile];
      let nextDiscard = [...discardPile, card];

      // Check immediate winner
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
          title: userWon ? "You Emptied Your Hand!" : `${players[pIdx]?.name} Won`,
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

      // Apply +2 / +4 penalty to next player in direction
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

      const actionMsg =
        card.type === "wild4"
          ? `played Wild +4 (${nextColor.toUpperCase()})!`
          : card.type === "draw2"
          ? "played Draw +2!"
          : card.type === "skip"
          ? "skipped the next seat!"
          : card.type === "reverse"
          ? "reversed turn order!"
          : `played ${card.label}`;

      if (nextTurn === 0) {
        setStatusText(`${players[pIdx]?.shortName} ${actionMsg} — Your turn!`);
        soundFX.turnAlert();
      } else {
        setStatusText(`${players[pIdx]?.shortName} ${actionMsg}`);
      }
    },
    [direction, hands, drawPile, discardPile, players, game.entryCoins, game.prizeCoins, recordMatch]
  );

  const handleUserCardClick = (card) => {
    if (turnIndex !== 0 || result || pendingWildCard) return;
    const topCard = discardPile[discardPile.length - 1];
    if (!canPlayDraw4Card(card, topCard, activeColor)) return;

    if (card.color === "wild") {
      setPendingWildCard(card);
      return;
    }
    executePlay(0, card);
  };

  const handleUserDraw = () => {
    if (turnIndex !== 0 || result || pendingWildCard) return;
    const { drawn, nextDraw, nextDiscard } = drawCardsSafely(1, drawPile, discardPile);
    soundFX.cardDeal();
    setDrawPile(nextDraw);
    setDiscardPile(nextDiscard);
    setHands((prev) => prev.map((h, i) => (i === 0 ? [...h, ...drawn] : h)));
    const nextTurn = (0 + direction + 4) % 4;
    setTurnIndex(nextTurn);
    setStatusText(`You drew a card. ${players[nextTurn]?.shortName}'s turn...`);
  };

  // Opponents turn loop
  useEffect(() => {
    if (matching || result || turnIndex === 0 || pendingWildCard) return;

    const timer = setTimeout(() => {
      const topCard = discardPile[discardPile.length - 1];
      const hand = hands[turnIndex] || [];
      const playable = hand.filter((c) => canPlayDraw4Card(c, topCard, activeColor));

      if (playable.length > 0) {
        // Prefer non-wild action/number first, save wilds
        const nonWild = playable.filter((c) => c.color !== "wild");
        const pick = nonWild.length > 0 ? nonWild[0] : playable[0];

        // Choose dominant color if playing a wild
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
        setStatusText(
          nextTurn === 0
            ? `${players[turnIndex]?.shortName} drew a card — Your turn!`
            : `${players[turnIndex]?.shortName} drew a card`
        );
        if (nextTurn === 0) soundFX.turnAlert();
      }
    }, 850);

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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-blue p-3 sm:p-5 gap-4">
        {/* Opponents */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {players.slice(1).map((opp, idx) => {
            const pIdx = idx + 1;
            const active = turnIndex === pIdx;
            const count = hands[pIdx]?.length || 0;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/45 border px-2.5 py-2 flex items-center justify-between gap-2 ${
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

        {/* Center Piles & Active Color */}
        <div className="flex flex-col items-center justify-center gap-4 py-3">
          <div className="flex items-center gap-3">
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

          <div className="flex items-center justify-center gap-8">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-slate-300">
                Draw ({drawPile.length})
              </span>
              <PlayingCard
                faceDown
                size="lg"
                onClick={handleUserDraw}
                className={turnIndex === 0 ? "ring-2 ring-amber-400" : ""}
              />
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-slate-300">Top Card</span>
              {topDiscard && (
                <PlayingCard card={topDiscard} size="lg" animate="animate-play" />
              )}
            </div>
          </div>

          {/* Wild Color Picker Overlay */}
          {pendingWildCard && (
            <div className="rounded-2xl bg-black/85 border border-amber-400/60 p-4 text-center animate-deal">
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

        {/* User Hand */}
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-black/45 border border-white/10 px-3.5 py-2 text-xs">
            <span className="font-bold text-white">
              {playerName} ({hands[0]?.length || 0} cards)
            </span>
            <button
              onClick={handleUserDraw}
              disabled={turnIndex !== 0 || !!pendingWildCard}
              className="inline-flex items-center gap-1 rounded-lg gk-btn-gold disabled:opacity-40 px-3 py-1 text-xs font-black"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Draw Card
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 min-h-[100px]">
            {(hands[0] || []).map((card) => {
              const valid =
                turnIndex === 0 && canPlayDraw4Card(card, topDiscard, activeColor);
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
