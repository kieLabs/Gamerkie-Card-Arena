"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  BellRing,
  Clock,
  PlusCircle,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const DRAW4_MODES = [
  {
    id: "classic",
    name: "Classic 7-Card",
    tag: "4 Players",
    desc: "Match Color or Symbol, shout LAST, and catch rivals!",
    entryCoins: 150,
    prizeCoins: 540,
    opponents: 3,
    startCards: 7,
    allowStack: false,
  },
  {
    id: "stacking",
    name: "Stacking +2/+4",
    tag: "Chain Combo",
    desc: "Stack +2 on +2 and +4 on +4 to pass huge card penalties!",
    entryCoins: 250,
    prizeCoins: 900,
    opponents: 3,
    startCards: 7,
    allowStack: true,
  },
  {
    id: "turbo",
    name: "Turbo 5-Card",
    tag: "Fast Blitz",
    desc: "Start with 5 cards + Stacking enabled for lightning wins.",
    entryCoins: 120,
    prizeCoins: 430,
    opponents: 3,
    startCards: 5,
    allowStack: true,
  },
];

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

function canPlayDraw4Card(card, topCard, activeColor, pendingStack) {
  if (!card || !topCard) return false;
  if (pendingStack && pendingStack.count > 0) {
    if (pendingStack.type === "draw2") {
      return card.type === "draw2" || card.type === "wild4";
    }
    return card.type === "wild4";
  }
  if (card.color === "wild") return true;
  if (card.color === activeColor) return true;
  if (card.label === topCard.label) return true;
  return false;
}

export default function Draw4Game({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(DRAW4_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [hands, setHands] = useState([[], [], [], []]);
  const [drawPile, setDrawPile] = useState([]);
  const [discardPile, setDiscardPile] = useState([]);
  const [activeColor, setActiveColor] = useState("red");
  const [direction, setDirection] = useState(1);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [pendingStack, setPendingStack] = useState({ count: 0, type: null });
  const [pendingWildCard, setPendingWildCard] = useState(null);
  const [drawnPlayableCard, setDrawnPlayableCard] = useState(null);
  const [calledLastCard, setCalledLastCard] = useState(false);
  const [vulnerableOppIdx, setVulnerableOppIdx] = useState(null);
  const [statusText, setStatusText] = useState("Choose a Draw 4 mode...");
  const [result, setResult] = useState(null);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      const deck = createDraw4Deck();
      const dealt = [
        deck.splice(0, mode.startCards),
        deck.splice(0, mode.startCards),
        deck.splice(0, mode.startCards),
        deck.splice(0, mode.startCards),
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
        ...opponents,
      ];

      setActiveMode(mode);
      setPlayers(list);
      setHands(dealt);
      setDrawPile(deck);
      setDiscardPile([firstCard]);
      setActiveColor(firstCard.color);
      setDirection(1);
      setTurnIndex(0);
      setTurnTimer(TURN_SECONDS);
      setPendingStack({ count: 0, type: null });
      setPendingWildCard(null);
      setDrawnPlayableCard(null);
      setCalledLastCard(false);
      setVulnerableOppIdx(null);
      setResult(null);
      setSetupOpen(false);
      setStatusText("Your Turn: Match Color, Symbol, or play Wild!");
      soundFX.cardDeal();
    },
    [deductCoins, playerName]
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

  // Catch Opponent Who Forgot to Call LAST!
  const handleCatchOpponent = () => {
    if (vulnerableOppIdx === null || result) return;
    const victim = vulnerableOppIdx;
    const { drawn, nextDraw, nextDiscard } = drawCardsSafely(2, drawPile, discardPile);
    soundFX.winFanfare();
    setDrawPile(nextDraw);
    setDiscardPile(nextDiscard);
    setHands((prev) =>
      prev.map((h, i) => (i === victim ? [...h, ...drawn] : h))
    );
    setVulnerableOppIdx(null);
    setStatusText(
      `CAUGHT! ${players[victim]?.shortName} forgot LAST CARD & drew +2 penalty cards!`
    );
  };

  // Accept Pending +2 / +4 Stack Penalty
  const handleAcceptStackPenalty = useCallback(
    (pIdx) => {
      if (pendingStack.count <= 0) return;
      const takeCount = pendingStack.count;
      const { drawn, nextDraw, nextDiscard } = drawCardsSafely(
        takeCount,
        drawPile,
        discardPile
      );
      soundFX.loseTone();
      setDrawPile(nextDraw);
      setDiscardPile(nextDiscard);
      setHands((prev) =>
        prev.map((h, i) => (i === pIdx ? [...h, ...drawn] : h))
      );
      setPendingStack({ count: 0, type: null });
      setCalledLastCard(false);

      const nextTurn = (pIdx + direction + 4) % 4;
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      setStatusText(
        `${players[pIdx]?.shortName} took +${takeCount} stack! ${
          nextTurn === 0 ? "Your turn!" : `${players[nextTurn]?.shortName}'s turn`
        }`
      );
      if (nextTurn === 0) soundFX.turnAlert();
    },
    [pendingStack, drawPile, discardPile, direction, players]
  );

  const executePlay = useCallback(
    (pIdx, card, chosenColor = null) => {
      soundFX.cardSnap();
      const nextColor = card.color === "wild" ? chosenColor || "red" : card.color;
      let nextDir = direction;
      let step = 1;
      let immediatePenalty = 0;
      let nextStack = { count: 0, type: null };

      if (card.type === "reverse") {
        nextDir = direction * -1;
      } else if (card.type === "skip") {
        step = 2;
      } else if (card.type === "draw2") {
        if (activeMode.allowStack) {
          nextStack = { count: pendingStack.count + 2, type: "draw2" };
          step = 1;
        } else {
          immediatePenalty = 2;
          step = 2;
        }
      } else if (card.type === "wild4") {
        if (activeMode.allowStack) {
          nextStack = { count: pendingStack.count + 4, type: "wild4" };
          step = 1;
        } else {
          immediatePenalty = 4;
          step = 2;
        }
      }

      let nextHands = hands.map((h, i) =>
        i === pIdx ? h.filter((c) => c.id !== card.id) : [...h]
      );
      let nextDraw = [...drawPile];
      let nextDiscard = [...discardPile, card];
      let extraNote = "";

      // User forgot LAST CARD check
      if (pIdx === 0 && nextHands[0].length === 1 && !calledLastCard) {
        const pen = drawCardsSafely(2, nextDraw, nextDiscard);
        nextDraw = pen.nextDraw;
        nextDiscard = pen.nextDiscard;
        nextHands[0] = [...nextHands[0], ...pen.drawn];
        extraNote = " (Forgot LAST: +2!)";
        soundFX.loseTone();
      }
      if (pIdx === 0) setCalledLastCard(false);

      // Opponent LAST CARD vulnerability check (35% chance rival forgets!)
      if (pIdx !== 0 && nextHands[pIdx].length === 1 && Math.random() < 0.38) {
        setVulnerableOppIdx(pIdx);
      } else {
        setVulnerableOppIdx(null);
      }

      // Immediate Win Check
      if (nextHands[pIdx].length === 0) {
        setHands(nextHands);
        setDiscardPile(nextDiscard);
        setActiveColor(nextColor);
        const userWon = pIdx === 0;
        if (userWon) {
          soundFX.winFanfare();
          recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
        } else {
          soundFX.loseTone();
          recordMatch({ won: false, coinDelta: 0 });
        }
        setResult({
          won: userWon,
          title: userWon ? "You Cleared Your Hand!" : `${players[pIdx]?.name} Won`,
          subtitle: userWon
            ? `First to zero cards in ${activeMode.name}!`
            : "Outplayed on the final stretch.",
          coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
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

      // Classic mode immediate +2 / +4
      if (immediatePenalty > 0) {
        const victimIdx = (pIdx + nextDir + 4) % 4;
        const pulled = drawCardsSafely(immediatePenalty, nextDraw, nextDiscard);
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
      setPendingStack(nextStack);
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      setDrawnPlayableCard(null);

      const actionMsg =
        nextStack.count > 0
          ? `stacked +${nextStack.count} (${nextColor.toUpperCase()})!`
          : card.type === "wild4"
          ? `played +4 (${nextColor.toUpperCase()})!`
          : card.type === "draw2"
          ? "played +2!"
          : card.type === "skip"
          ? "skipped next!"
          : card.type === "reverse"
          ? "reversed!"
          : `played ${card.label}`;

      if (nextTurn === 0) {
        soundFX.turnAlert();
        setStatusText(
          `${players[pIdx]?.shortName} ${actionMsg}${extraNote} — Your turn!`
        );
      } else {
        setStatusText(`${players[pIdx]?.shortName} ${actionMsg}${extraNote}`);
      }
    },
    [
      direction,
      activeMode,
      pendingStack,
      hands,
      drawPile,
      discardPile,
      calledLastCard,
      players,
      recordMatch,
    ]
  );

  const handleUserCardClick = (card) => {
    if (turnIndex !== 0 || result || pendingWildCard || drawnPlayableCard) return;
    const topCard = discardPile[discardPile.length - 1];
    if (!canPlayDraw4Card(card, topCard, activeColor, pendingStack)) return;

    if (card.color === "wild") {
      setPendingWildCard(card);
      return;
    }
    executePlay(0, card);
  };

  const handleUserDraw = useCallback(() => {
    if (turnIndex !== 0 || result || pendingWildCard || drawnPlayableCard) return;
    if (pendingStack.count > 0) {
      handleAcceptStackPenalty(0);
      return;
    }
    const { drawn, nextDraw, nextDiscard } = drawCardsSafely(1, drawPile, discardPile);
    if (!drawn.length) return;

    soundFX.cardDeal();
    const drawnCard = drawn[0];
    setDrawPile(nextDraw);
    setDiscardPile(nextDiscard);
    setHands((prev) => prev.map((h, i) => (i === 0 ? [...h, drawnCard] : h)));
    setCalledLastCard(false);

    const topCard = nextDiscard[nextDiscard.length - 1];
    if (canPlayDraw4Card(drawnCard, topCard, activeColor, { count: 0, type: null })) {
      setDrawnPlayableCard(drawnCard);
      setStatusText(`Drew ${drawnCard.label} — Play Now or Keep & Pass!`);
      return;
    }

    const nextTurn = (0 + direction + 4) % 4;
    setTurnIndex(nextTurn);
    setTurnTimer(TURN_SECONDS);
    setStatusText(`No match. ${players[nextTurn]?.shortName}'s turn...`);
  }, [
    turnIndex,
    result,
    pendingWildCard,
    drawnPlayableCard,
    pendingStack,
    drawPile,
    discardPile,
    activeColor,
    direction,
    players,
    handleAcceptStackPenalty,
  ]);

  // Clean React User Turn Timer
  const isUserClock =
    !setupOpen && !result && turnIndex === 0 && !pendingWildCard;

  useEffect(() => {
    if (!isUserClock) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClock]);

  useEffect(() => {
    if (!isUserClock || turnTimer > 0) return;
    if (drawnPlayableCard) {
      setDrawnPlayableCard(null);
      setTurnIndex((0 + direction + 4) % 4);
      setTurnTimer(TURN_SECONDS);
    } else {
      handleUserDraw();
    }
  }, [isUserClock, turnTimer, drawnPlayableCard, direction, handleUserDraw]);

  // Opponents Turn Loop
  useEffect(() => {
    if (setupOpen || result || turnIndex === 0 || pendingWildCard) return;

    const timer = setTimeout(() => {
      const topCard = discardPile[discardPile.length - 1];
      const hand = hands[turnIndex] || [];
      const playable = hand.filter((c) =>
        canPlayDraw4Card(c, topCard, activeColor, pendingStack)
      );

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
      } else if (pendingStack.count > 0) {
        handleAcceptStackPenalty(turnIndex);
      } else {
        const { drawn, nextDraw, nextDiscard } = drawCardsSafely(
          1,
          drawPile,
          discardPile
        );
        soundFX.cardSnap();
        setDrawPile(nextDraw);
        setDiscardPile(nextDiscard);
        setHands((prev) =>
          prev.map((h, i) => (i === turnIndex ? [...h, ...drawn] : h))
        );
        const nextTurn = (turnIndex + direction + 4) % 4;
        setTurnIndex(nextTurn);
        setTurnTimer(TURN_SECONDS);
        if (nextTurn === 0) {
          soundFX.turnAlert();
          setStatusText(`${players[turnIndex]?.shortName} drew — Your turn!`);
        } else {
          setStatusText(`${players[turnIndex]?.shortName} drew a card`);
        }
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    turnIndex,
    pendingWildCard,
    discardPile,
    hands,
    activeColor,
    pendingStack,
    drawPile,
    direction,
    players,
    executePlay,
    handleAcceptStackPenalty,
  ]);

  const topDiscard = discardPile[discardPile.length - 1] || null;
  const showLastCardBtn =
    turnIndex === 0 && hands[0]?.length === 2 && !calledLastCard;

  const renderOppSeat = (opp, pIdx, align) => {
    if (!opp) return null;
    const cnt = hands[pIdx]?.length || 0;
    return (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={turnIndex === pIdx}
        subtitle={`${cnt} cards`}
        badgeText={
          vulnerableOppIdx === pIdx
            ? "FORGOT LAST!"
            : cnt === 1
            ? "LAST CARD"
            : ""
        }
        badgeTone={vulnerableOppIdx === pIdx ? "rose" : "amber"}
      />
    );
  };

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${activeMode.name} • ${activeColor.toUpperCase()}`}
      result={result}
      onPlayAgain={() => setSetupOpen(true)}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={DRAW4_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <OvalTable
        feltTheme="blue"
        topSeat={renderOppSeat(players[2], 2, "center")}
        leftSeat={renderOppSeat(players[1], 1, "left")}
        rightSeat={renderOppSeat(players[3], 3, "right")}
        center={
          <div className="flex flex-col items-center gap-1.5">
            {/* Active Color + Direction + Pending Stack */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${COLOR_BADGES[activeColor]}`}
              >
                {activeColor}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-black/55 border border-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                {direction === 1 ? (
                  <>
                    <RotateCw className="h-3 w-3 text-emerald-400" /> CW
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3 w-3 text-amber-400" /> CCW
                  </>
                )}
              </span>
              {pendingStack.count > 0 && (
                <span className="rounded-full bg-rose-600 border border-amber-300 px-2.5 py-0.5 text-[10px] font-black text-white animate-pulse">
                  STACK +{pendingStack.count}
                </span>
              )}
            </div>

            {/* Draw & Discard Center Piles */}
            <div className="flex items-center justify-center gap-5">
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-bold text-slate-300">
                  Draw ({drawPile.length})
                </span>
                <PlayingCard
                  faceDown
                  size="sm"
                  onClick={handleUserDraw}
                  className={
                    turnIndex === 0 && !drawnPlayableCard
                      ? "ring-2 ring-amber-400"
                      : ""
                  }
                />
              </div>

              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-bold text-slate-300">Top</span>
                {topDiscard && (
                  <PlayingCard card={topDiscard} size="sm" animate="animate-play" />
                )}
              </div>
            </div>

            {/* Catch Opponent Button */}
            {vulnerableOppIdx !== null && (
              <button
                onClick={handleCatchOpponent}
                className="inline-flex items-center gap-1 rounded-full gk-btn-primary px-3.5 py-1 text-[10px] font-black text-white animate-bounce shadow-lg"
              >
                <AlertOctagon className="h-3.5 w-3.5" />
                CATCH {players[vulnerableOppIdx]?.shortName} (+2)!
              </button>
            )}

            {/* Draw-and-Play Instant Prompt */}
            {drawnPlayableCard && !pendingWildCard && (
              <div className="rounded-xl bg-black/88 border border-emerald-400 px-3 py-1.5 flex items-center gap-2 animate-deal">
                <span className="text-[10px] font-bold text-emerald-300">
                  Play {drawnPlayableCard.label}?
                </span>
                <button
                  onClick={() => {
                    const c = drawnPlayableCard;
                    setDrawnPlayableCard(null);
                    if (c.color === "wild") setPendingWildCard(c);
                    else executePlay(0, c);
                  }}
                  className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-black text-slate-950"
                >
                  Play
                </button>
                <button
                  onClick={() => {
                    setDrawnPlayableCard(null);
                    setTurnIndex((0 + direction + 4) % 4);
                    setTurnTimer(TURN_SECONDS);
                  }}
                  className="rounded-lg bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  Keep
                </button>
              </div>
            )}

            {/* Wild Color Picker */}
            {pendingWildCard && (
              <div className="rounded-xl bg-black/92 border border-amber-400 p-2 text-center animate-deal">
                <p className="text-[10px] font-black text-amber-300 mb-1.5">
                  Pick Active Color
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        const card = pendingWildCard;
                        setPendingWildCard(null);
                        executePlay(0, card, c);
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase ${COLOR_BADGES[c]}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        }
        bottomDock={
          <div className="rounded-2xl bg-black/70 border border-white/15 px-2 py-1.5 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs px-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">
                  {playerName} ({hands[0]?.length || 0})
                </span>
                {isUserClock && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-[1px] text-[9px] font-mono font-black ${
                      turnTimer <= 6
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-amber-400/20 text-amber-300"
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" /> {turnTimer}s
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {showLastCardBtn && (
                  <button
                    onClick={() => {
                      soundFX.winFanfare();
                      setCalledLastCard(true);
                      setStatusText("LAST CARD Called! Play safely.");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg gk-btn-primary px-2.5 py-1 text-[10px] font-black text-white animate-bounce"
                  >
                    <BellRing className="h-3 w-3" /> CALL LAST!
                  </button>
                )}
                {calledLastCard && (
                  <span className="rounded-lg bg-emerald-500/20 border border-emerald-400 px-2 py-0.5 text-[9px] font-black text-emerald-300">
                    LAST ✓
                  </span>
                )}
                <button
                  onClick={handleUserDraw}
                  disabled={
                    turnIndex !== 0 || !!pendingWildCard || !!drawnPlayableCard
                  }
                  className="inline-flex items-center gap-1 rounded-lg gk-btn-gold disabled:opacity-30 px-2.5 py-1 text-[10px] font-black"
                >
                  <PlusCircle className="h-3 w-3" />
                  {pendingStack.count > 0 ? `Take +${pendingStack.count}` : "Draw"}
                </button>
              </div>
            </div>

            {/* Single-Line Hand Fan */}
            <div className="gk-hand-row">
              {(hands[0] || []).map((card) => {
                const valid =
                  turnIndex === 0 &&
                  !drawnPlayableCard &&
                  canPlayDraw4Card(card, topDiscard, activeColor, pendingStack);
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
        }
      />
    </GameShell>
  );
}
