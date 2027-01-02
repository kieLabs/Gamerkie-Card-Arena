"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import { SUIT_SYMBOLS, createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const BADAM_MODES = [
  {
    id: "quick1",
    name: "Quick 1 Round",
    tag: "1R • Fast",
    desc: "Open with 7♥ and clear all 13 cards first to win instantly!",
    entryCoins: 150,
    prizeCoins: 540,
    opponents: 3,
    rounds: 1,
    pointLimit: 0,
  },
  {
    id: "race3",
    name: "3-Round Points",
    tag: "3R • Strategy",
    desc: "Remaining card values (A=10, 2..10, J=11, Q=12, K=13) add up. Lowest wins!",
    entryCoins: 250,
    prizeCoins: 900,
    opponents: 3,
    rounds: 3,
    pointLimit: 0,
  },
  {
    id: "ko50",
    name: "50-Pt Knockout",
    tag: "Survival",
    desc: "Keep your penalty points lowest! Match ends when anyone reaches 50+ pts.",
    entryCoins: 300,
    prizeCoins: 1080,
    opponents: 3,
    rounds: 99,
    pointLimit: 50,
  },
];

const TURN_SECONDS = 20;
const GRID_SUITS = ["spades", "diamonds", "clubs", "hearts"];

const BS_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7,
  "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const BS_PTS = {
  A: 10, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7,
  "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const VAL_TO_RANK = {
  1: "A", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7",
  8: "8", 9: "9", 10: "10", 11: "J", 12: "Q", 13: "K",
};

const ALL_VALS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

function sortBadamHand(hand) {
  const order = { spades: 0, diamonds: 1, clubs: 2, hearts: 3 };
  return [...hand].sort(
    (a, b) => order[a.suit] - order[b.suit] || BS_VAL[a.rank] - BS_VAL[b.rank]
  );
}

function getPlayableBadamCards(hand, board) {
  if (!board.hearts) {
    return hand.filter((c) => c.suit === "hearts" && c.rank === "7");
  }
  return hand.filter((c) => {
    const val = BS_VAL[c.rank];
    const row = board[c.suit];
    if (!row) return val === 7;
    return val === row.low - 1 || val === row.high + 1;
  });
}

// Wooden Opponent Avatar + Nameplate + Purple Card Count Badge (Exact Reference Style)
function WoodOpponentSeat({ player, cardCount, active, timer }) {
  if (!player) return null;
  return (
    <div className="flex flex-col items-center select-none">
      {/* Circular Avatar with Active Green Countdown Overlay */}
      <div
        className={`relative h-9 w-9 sm:h-11 sm:w-11 rounded-full border-2 shadow-lg flex items-center justify-center font-black text-white text-xs sm:text-sm bg-gradient-to-br ${
          player.avatarColor
        } ${
          active
            ? "border-lime-400 ring-2 ring-lime-400/70"
            : "border-[#d8a76e]"
        }`}
      >
        {player.initials}
        {active && (
          <div className="absolute inset-0 rounded-full bg-emerald-500/80 flex items-center justify-center text-white font-black text-sm sm:text-base drop-shadow">
            {timer}
          </div>
        )}
      </div>

      {/* Wooden Nameplate + Slanted Purple Card-Count Pill */}
      <div className="-mt-1.5 flex items-center">
        <div className="rounded-md bg-gradient-to-b from-[#693b20] to-[#4a2612] border border-[#b9824f] px-2 py-[2px] shadow-md max-w-[92px] sm:max-w-[116px]">
          <p className="truncate text-[9px] sm:text-[10px] font-black text-amber-100 leading-tight">
            {player.shortName}
          </p>
        </div>
        <div className="-ml-1 rotate-6 rounded-[4px] bg-gradient-to-b from-fuchsia-500 to-purple-800 border border-fuchsia-200/80 px-1.5 py-[2px] shadow text-[9px] sm:text-[10px] font-black text-white leading-none">
          {cardCount}
        </div>
      </div>
    </div>
  );
}

export default function BadamSattiGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(BADAM_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("PLAYING");

  const [hands, setHands] = useState([[], [], [], []]);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [board, setBoard] = useState({
    hearts: null,
    spades: null,
    diamonds: null,
    clubs: null,
  });
  const [totalPenaltyPts, setTotalPenaltyPts] = useState([0, 0, 0, 0]);
  const [lastRoundPts, setLastRoundPts] = useState([0, 0, 0, 0]);
  const [roundWinnerName, setRoundWinnerName] = useState("");
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [statusText, setStatusText] = useState("Choose a Badam Satti mode...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((rNum, tablePlayers) => {
    const deck = shuffleDeck(createDeck(Date.now() + rNum * 53));
    const dealt = [
      sortBadamHand(deck.slice(0, 13)),
      sortBadamHand(deck.slice(13, 26)),
      sortBadamHand(deck.slice(26, 39)),
      sortBadamHand(deck.slice(39, 52)),
    ];
    const starter = dealt.findIndex((h) =>
      h.some((c) => c.suit === "hearts" && c.rank === "7")
    );

    setHands(dealt);
    setSelectedCardId(null);
    setBoard({ hearts: null, spades: null, diamonds: null, clubs: null });
    setRound(rNum);
    setPhase("PLAYING");
    setTurnIndex(starter >= 0 ? starter : 0);
    setTurnTimer(TURN_SECONDS);
    setStatusText(
      starter === 0
        ? `Round ${rNum}: You hold 7♥! Tap 7♥ and press PLAY.`
        : `Round ${rNum}: ${tablePlayers[starter]?.shortName} opens with 7♥...`
    );
    soundFX.cardDeal();
  }, []);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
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
      setTotalPenaltyPts([0, 0, 0, 0]);
      setLastRoundPts([0, 0, 0, 0]);
      setResult(null);
      setSetupOpen(false);
      dealRound(1, list);
    },
    [deductCoins, playerName, dealRound]
  );

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    const freshOpps = pickLiveOpponents(3);
    handleStartMatch({ mode: activeMode, opponents: freshOpps });
  }, [activeMode, handleStartMatch]);

  const handleSearchTable = useCallback(() => {
    setResult(null);
    setSetupOpen(true);
  }, []);

  const legalUserCards = useMemo(() => {
    if (setupOpen || result || phase !== "PLAYING" || turnIndex !== 0) return [];
    return getPlayableBadamCards(hands[0], board);
  }, [setupOpen, result, phase, turnIndex, hands, board]);

  const legalIds = useMemo(
    () => new Set(legalUserCards.map((c) => c.id)),
    [legalUserCards]
  );

  const userHandPts = useMemo(
    () => (hands[0] || []).reduce((sum, c) => sum + (BS_PTS[c.rank] || 0), 0),
    [hands]
  );

  const selectedCard = useMemo(
    () => legalUserCards.find((c) => c.id === selectedCardId) || null,
    [legalUserCards, selectedCardId]
  );

  const executePlay = useCallback(
    (pIdx, card) => {
      soundFX.cardSnap();
      setSelectedCardId(null);
      const val = BS_VAL[card.rank];

      const nextBoard = { ...board };
      if (!nextBoard[card.suit]) {
        nextBoard[card.suit] = { low: 7, high: 7 };
      } else {
        nextBoard[card.suit] = {
          low: Math.min(nextBoard[card.suit].low, val),
          high: Math.max(nextBoard[card.suit].high, val),
        };
      }

      const nextHands = hands.map((h, i) =>
        i === pIdx ? h.filter((c) => c.id !== card.id) : h
      );

      setBoard(nextBoard);
      setHands(nextHands);

      if (nextHands[pIdx].length === 0) {
        const roundPts = nextHands.map((h) =>
          h.reduce((sum, c) => sum + (BS_PTS[c.rank] || 0), 0)
        );
        const nextTotals = totalPenaltyPts.map((tot, i) => tot + roundPts[i]);
        setLastRoundPts(roundPts);
        setTotalPenaltyPts(nextTotals);
        setRoundWinnerName(players[pIdx]?.name || "Winner");

        const hitPointLimit =
          activeMode.pointLimit > 0 &&
          nextTotals.some((pt) => pt >= activeMode.pointLimit);
        const matchDone = round >= activeMode.rounds || hitPointLimit;

        if (matchDone) {
          const ranked = players
            .map((p, i) => ({
              name: p.name,
              score:
                activeMode.rounds === 1 && activeMode.pointLimit === 0
                  ? nextHands[i].length === 0
                    ? "0 pts (Winner)"
                    : `${roundPts[i]} pts`
                  : `${nextTotals[i]} pts`,
              raw: nextTotals[i],
              isUser: p.isUser,
            }))
            .sort((a, b) => a.raw - b.raw);

          const userWon =
            activeMode.rounds === 1 && activeMode.pointLimit === 0
              ? pIdx === 0
              : ranked[0].isUser;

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
              ? "Badam Satti Champion!"
              : `${ranked[0].name} Won`,
            subtitle: userWon
              ? `Finished #1 in ${activeMode.name} (${nextTotals[0]} pts)!`
              : `Lowest total score won (${ranked[0].score}).`,
            coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
            scoreboard: ranked,
          });
        } else {
          if (pIdx === 0) soundFX.winFanfare();
          else soundFX.chipClick();
          setPhase("ROUND_SUMMARY");
          setStatusText(
            `${players[pIdx]?.shortName} cleared Round ${round}! Check points.`
          );
        }
        return;
      }

      const nextTurn = (pIdx + 1) % 4;
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      if (nextTurn === 0) {
        soundFX.turnAlert();
        setStatusText(
          `${players[pIdx]?.shortName} played ${card.rank}${SUIT_SYMBOLS[card.suit]} — Your turn!`
        );
      } else {
        setStatusText(
          `${players[pIdx]?.shortName} played ${card.rank}${SUIT_SYMBOLS[card.suit]}`
        );
      }
    },
    [board, hands, totalPenaltyPts, players, activeMode, round, recordMatch]
  );

  const findPlayableUserCard = (suit, targetVal) => {
    if (phase !== "PLAYING" || turnIndex !== 0 || result) return null;
    return (
      legalUserCards.find(
        (c) => c.suit === suit && BS_VAL[c.rank] === targetVal
      ) || null
    );
  };

  const handlePass = useCallback(
    (pIdx) => {
      soundFX.chipClick();
      setSelectedCardId(null);
      const nextTurn = (pIdx + 1) % 4;
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      setStatusText(
        nextTurn === 0
          ? `${players[pIdx]?.shortName} passed — Your turn!`
          : `${players[pIdx]?.shortName} passed`
      );
      if (nextTurn === 0) soundFX.turnAlert();
    },
    [players]
  );

  const isUserClock =
    !setupOpen && !result && phase === "PLAYING" && turnIndex === 0;

  useEffect(() => {
    if (!isUserClock) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClock]);

  useEffect(() => {
    if (!isUserClock || turnTimer > 0) return;
    if (legalUserCards.length > 0) executePlay(0, legalUserCards[0]);
    else handlePass(0);
  }, [isUserClock, turnTimer, legalUserCards, executePlay, handlePass]);

  useEffect(() => {
    if (setupOpen || result || phase !== "PLAYING" || turnIndex === 0) return;

    const timer = setTimeout(() => {
      const hand = hands[turnIndex] || [];
      const playable = getPlayableBadamCards(hand, board);
      if (playable.length === 0) {
        handlePass(turnIndex);
        return;
      }
      const suitCount = { hearts: 0, spades: 0, diamonds: 0, clubs: 0 };
      hand.forEach((c) => suitCount[c.suit]++);
      const pick = [...playable].sort(
        (a, b) =>
          (BS_PTS[b.rank] || 0) +
          suitCount[b.suit] * 2 -
          ((BS_PTS[a.rank] || 0) + suitCount[a.suit] * 2)
      )[0];
      executePlay(turnIndex, pick);
    }, 700);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    phase,
    turnIndex,
    hands,
    board,
    executePlay,
    handlePass,
  ]);

  const noPlayableTurn =
    phase === "PLAYING" && turnIndex === 0 && legalUserCards.length === 0;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={
        activeMode.pointLimit > 0
          ? `R${round} • Limit ${activeMode.pointLimit} pts`
          : `R${round}/${activeMode.rounds} • ${userHandPts} pts`
      }
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={BADAM_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      {/* Exact Warm Wooden Round Table Lounge Design */}
      <div
        className="flex-1 min-h-0 w-full rounded-[26px] border-[4px] border-[#3d1e0c] shadow-[inset_0_0_50px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col justify-between px-1.5 sm:px-4 py-1"
        style={{
          background:
            "radial-gradient(ellipse at center, #a96939 0%, #834920 62%, #47220c 100%)",
        }}
      >
        {/* Top Opponent Arc: Left, Top-Center, Right */}
        <div className="shrink-0 w-full max-w-3xl mx-auto grid grid-cols-3 items-end gap-1 pt-0.5">
          <div className="flex justify-start pl-1 sm:pl-4">
            <WoodOpponentSeat
              player={players[1]}
              cardCount={hands[1]?.length || 0}
              active={phase === "PLAYING" && turnIndex === 1}
              timer={turnTimer}
            />
          </div>
          <div className="flex justify-center -mt-1">
            <WoodOpponentSeat
              player={players[2]}
              cardCount={hands[2]?.length || 0}
              active={phase === "PLAYING" && turnIndex === 2}
              timer={turnTimer}
            />
          </div>
          <div className="flex justify-end pr-1 sm:pr-4">
            <WoodOpponentSeat
              player={players[3]}
              cardCount={hands[3]?.length || 0}
              active={phase === "PLAYING" && turnIndex === 3}
              timer={turnTimer}
            />
          </div>
        </div>

        {/* Center Deep-Green 4x13 Playing Card Felt Board */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center my-0.5">
          {phase === "ROUND_SUMMARY" ? (
            <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-[#2a1409]/95 border-2 border-[#d49a5d] p-3 text-center animate-deal shadow-2xl">
              <p className="text-xs sm:text-sm font-black text-amber-300">
                Round {round} Cleared by {roundWinnerName}!
              </p>
              <div className="mt-2 space-y-1 text-[10px] sm:text-xs text-left">
                {players.map((p, i) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-lg px-2 py-1 ${
                      p.isUser
                        ? "bg-amber-500/20 text-amber-200 font-bold"
                        : "bg-white/5 text-slate-200"
                    }`}
                  >
                    <span>{p.shortName}</span>
                    <span className="font-mono font-black">
                      +{lastRoundPts[i]} (Tot: {totalPenaltyPts[i]})
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => dealRound(round + 1, players)}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-lime-400 to-emerald-600 px-5 py-1.5 text-xs font-black text-slate-950 shadow-lg"
              >
                Round {round + 1} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="relative w-full max-w-[660px] rounded-xl border-y-[3px] border-x-[2px] border-[#3c210e] bg-gradient-to-b from-[#0b4b25] via-[#176e38] to-[#2e8d44] px-1 sm:px-2 py-1 shadow-[inset_0_0_24px_rgba(0,0,0,0.45),0_6px_18px_rgba(0,0,0,0.45)]">
              {/* Top "pts." Header Row (10, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13) */}
              <div className="grid grid-cols-13 gap-[2px] sm:gap-[3px] mb-[2px]">
                {ALL_VALS.map((v) => {
                  const rank = VAL_TO_RANK[v];
                  const showPtsTag = v === 1 || v === 7 || v === 13;
                  return (
                    <div
                      key={v}
                      className="flex flex-col items-center justify-end leading-none"
                    >
                      {showPtsTag && (
                        <span className="text-[6px] sm:text-[7px] font-bold text-emerald-200/75 leading-none">
                          pts.
                        </span>
                      )}
                      <span className="text-[7px] sm:text-[9px] font-black text-emerald-100 leading-tight">
                        {BS_PTS[rank]}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* 4 Suit Rows x 13 Real Card Slots */}
              <div className="space-y-[2px] sm:space-y-[3px]">
                {GRID_SUITS.map((suit) => {
                  const row = board[suit];
                  const isRed = suit === "hearts" || suit === "diamonds";
                  const sym = SUIT_SYMBOLS[suit];

                  return (
                    <div
                      key={suit}
                      className="grid grid-cols-13 gap-[2px] sm:gap-[3px]"
                    >
                      {ALL_VALS.map((v) => {
                        const rank = VAL_TO_RANK[v];
                        const placed = !!row && v >= row.low && v <= row.high;
                        const isFrontierSlot =
                          (!row &&
                            v === 7 &&
                            (suit === "hearts" || !!board.hearts)) ||
                          (!!row && (v === row.low - 1 || v === row.high + 1));
                        const matchUserCard = !placed
                          ? findPlayableUserCard(suit, v)
                          : null;

                        if (placed) {
                          return (
                            <div
                              key={v}
                              className={`h-[26px] sm:h-[34px] rounded-[4px] bg-gradient-to-b from-white to-slate-100 border border-slate-300 shadow-sm flex flex-col items-start justify-between p-[2px] leading-none font-black select-none animate-play ${
                                isRed ? "text-rose-600" : "text-slate-900"
                              }`}
                            >
                              <span className="text-[8px] sm:text-[10px] tracking-tighter leading-none">
                                {rank}
                              </span>
                              <span className="self-end text-[9px] sm:text-[11px] leading-none">
                                {sym}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={v}
                            type="button"
                            disabled={!matchUserCard}
                            onClick={() =>
                              matchUserCard && executePlay(0, matchUserCard)
                            }
                            className={`h-[26px] sm:h-[34px] rounded-[4px] border flex flex-col items-start justify-between p-[2px] leading-none font-black transition select-none ${
                              matchUserCard
                                ? "border-lime-300 bg-[#0c4d24] text-white ring-1 ring-lime-300/80 shadow-md cursor-pointer hover:brightness-110"
                                : isFrontierSlot
                                ? "border-emerald-300/45 bg-[#0a4420]/90 text-emerald-100/90 cursor-default"
                                : "border-emerald-200/15 bg-[#19743b]/55 text-emerald-100/35 cursor-default"
                            }`}
                          >
                            <span className="text-[8px] sm:text-[10px] tracking-tighter leading-none">
                              {rank}
                            </span>
                            <span
                              className={`self-end text-[8px] sm:text-[10px] leading-none ${
                                matchUserCard
                                  ? "text-lime-300"
                                  : isFrontierSlot
                                  ? isRed
                                    ? "text-rose-300/80"
                                    : "text-emerald-200/80"
                                  : isRed
                                  ? "text-rose-300/30"
                                  : "text-emerald-200/30"
                              }`}
                            >
                              {sym}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Exact Reference "NO PLAYABLE CARDS" Wooden Banner */}
              {noPlayableTurn && (
                <div className="pointer-events-none absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 rounded-lg bg-gradient-to-b from-[#4a2613] to-[#2e1508] border-2 border-[#a56f3f] px-4 py-0.5 shadow-xl animate-deal">
                  <span className="text-[9px] sm:text-[11px] font-black tracking-wider text-amber-100 uppercase whitespace-nowrap">
                    NO PLAYABLE CARDS
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Section: User Hand + CANCEL/PLAY or PASS + Wooden Player Plaque */}
        <div className="shrink-0 w-full max-w-3xl mx-auto flex flex-col items-center gap-1">
          {/* Single-Line User Cards Row */}
          <div className="gk-hand-row !pt-2 !pb-0">
            {hands[0].map((card) => {
              const valid = legalIds.has(card.id);
              const isSelected = selectedCardId === card.id;
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  selected={isSelected}
                  playable={valid}
                  dimmed={turnIndex === 0 && !valid}
                  highlight={valid && !isSelected}
                  onClick={() => {
                    if (!valid) return;
                    if (isSelected) {
                      // Second tap plays immediately!
                      executePlay(0, card);
                    } else {
                      soundFX.cardSnap();
                      setSelectedCardId(card.id);
                    }
                  }}
                />
              );
            })}
          </div>

          {/* Exact Action Row + Wooden Player Plaque */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 px-1">
            {/* Left/Center Wooden Player Plaque (Green pts. box + Avatar + Timer + Purple Card Stack) */}
            <div className="mx-auto sm:mx-0 flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#6d3e21] to-[#492511] border-2 border-[#c28b57] px-2 py-1 shadow-lg">
              {/* Green pts. Tile */}
              <div className="rounded-md bg-gradient-to-b from-[#2f7b2a] to-[#1e571b] border-2 border-[#efe3c8] px-2 py-0.5 text-center leading-none shadow-inner min-w-[38px]">
                <span className="block text-xs sm:text-sm font-black text-white">
                  {userHandPts}
                </span>
                <span className="block text-[7px] font-bold text-lime-200">
                  pts.
                </span>
              </div>

              {/* Circular Avatar + Live Green Timer */}
              <div
                className={`relative h-8 w-8 rounded-full bg-gradient-to-br from-amber-400 to-rose-600 border-2 flex items-center justify-center text-[10px] font-black text-slate-950 shadow ${
                  isUserClock
                    ? "border-lime-400 ring-2 ring-lime-400/70"
                    : "border-[#e5ba82]"
                }`}
              >
                {playerName.slice(0, 2).toUpperCase()}
                {isUserClock && (
                  <div className="absolute inset-0 rounded-full bg-emerald-500/85 flex items-center justify-center text-white text-xs font-black">
                    {turnTimer}
                  </div>
                )}
              </div>

              <div className="leading-tight">
                <p className="text-[10px] sm:text-xs font-black text-amber-100 max-w-[90px] truncate">
                  {playerName}
                </p>
                {(activeMode.rounds > 1 || activeMode.pointLimit > 0) && (
                  <p className="text-[8px] font-bold text-amber-300">
                    Tot: {totalPenaltyPts[0]} pts
                  </p>
                )}
              </div>

              {/* Purple Card Count Stack */}
              <div className="rotate-6 rounded-[5px] bg-gradient-to-b from-fuchsia-500 to-purple-800 border border-fuchsia-200 px-2 py-1 shadow text-[10px] sm:text-xs font-black text-white leading-none">
                {hands[0]?.length || 0}
              </div>
            </div>

            {/* Right: Exact CANCEL + PLAY (or PASS) Buttons */}
            <div className="mx-auto sm:mx-0 flex items-center gap-2">
              {noPlayableTurn ? (
                <button
                  onClick={() => handlePass(0)}
                  className="rounded-xl bg-gradient-to-b from-[#49b3c4] to-[#287b8c] hover:brightness-110 border-2 border-[#d4f2f7] px-6 py-1.5 text-xs sm:text-sm font-black tracking-wide text-white shadow-lg active:scale-95 transition"
                >
                  PASS
                </button>
              ) : selectedCard ? (
                <>
                  <button
                    onClick={() => {
                      soundFX.chipClick();
                      setSelectedCardId(null);
                    }}
                    className="rounded-xl bg-gradient-to-b from-[#a79c8e] to-[#746b5f] hover:brightness-110 border-2 border-[#efe6d8] px-4 py-1.5 text-xs font-black text-white shadow-lg active:scale-95 transition"
                  >
                    CANCEL
                  </button>
                  <button
                    onClick={() => executePlay(0, selectedCard)}
                    className="rounded-xl bg-gradient-to-b from-[#a3d936] to-[#5a9614] hover:brightness-110 border-2 border-[#eef9c9] px-5 py-1.5 text-xs font-black text-white shadow-lg active:scale-95 transition"
                  >
                    PLAY
                  </button>
                </>
              ) : (
                <span className="rounded-full bg-black/45 border border-amber-300/35 px-3 py-1 text-[10px] font-bold text-amber-100">
                  {turnIndex === 0
                    ? `Tap any highlighted card (${legalUserCards.length})`
                    : `${players[turnIndex]?.shortName || "Opponent"}'s turn...`}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
