"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, SkipForward } from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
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
    desc: "Remaining card values (A=1..K=13) add up over 3 rounds. Lowest wins!",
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
const BOARD_SUITS = ["hearts", "spades", "diamonds", "clubs"];

const BS_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7,
  "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const VAL_TO_RANK = {
  1: "A", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7",
  8: "8", 9: "9", 10: "10", 11: "J", 12: "Q", 13: "K",
};

function makeBoardCard(suit, val) {
  return {
    id: `board-${suit}-${val}`,
    suit,
    rank: VAL_TO_RANK[val],
    value: val,
    color: suit === "hearts" || suit === "diamonds" ? "red" : "black",
  };
}

function sortBadamHand(hand) {
  const order = { hearts: 0, spades: 1, diamonds: 2, clubs: 3 };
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

export default function BadamSattiGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(BADAM_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("PLAYING");

  const [hands, setHands] = useState([[], [], [], []]);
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
    setBoard({ hearts: null, spades: null, diamonds: null, clubs: null });
    setRound(rNum);
    setPhase("PLAYING");
    setTurnIndex(starter >= 0 ? starter : 0);
    setTurnTimer(TURN_SECONDS);
    setStatusText(
      starter === 0
        ? `Round ${rNum}: You hold 7♥! Play 7♥ to unlock the board.`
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

  const executePlay = useCallback(
    (pIdx, card) => {
      soundFX.cardSnap();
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
          h.reduce((sum, c) => sum + BS_VAL[c.rank], 0)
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
            `${players[pIdx]?.shortName} cleared Round ${round}! Check cumulative points.`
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

  // Direct board tap support: tap a glowing card slot to drop your matching card!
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
          Math.abs(BS_VAL[b.rank] - 7) +
          suitCount[b.suit] -
          (Math.abs(BS_VAL[a.rank] - 7) + suitCount[a.suit])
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

  const renderOppSeat = (opp, pIdx, align) =>
    opp ? (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={phase === "PLAYING" && turnIndex === pIdx}
        subtitle={`${hands[pIdx]?.length || 0} cards`}
        badgeText={
          activeMode.rounds > 1 || activeMode.pointLimit > 0
            ? `PTS ${totalPenaltyPts[pIdx]}`
            : ""
        }
        badgeTone="amber"
      />
    ) : null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={
        activeMode.pointLimit > 0
          ? `R${round} • Limit ${activeMode.pointLimit} pts`
          : `R${round}/${activeMode.rounds} • Cards ${hands[0]?.length || 0}`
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

      <OvalTable
        feltTheme="green"
        topSeat={renderOppSeat(players[2], 2, "center")}
        leftSeat={renderOppSeat(players[1], 1, "left")}
        rightSeat={renderOppSeat(players[3], 3, "right")}
        center={
          phase === "ROUND_SUMMARY" ? (
            <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-black/88 border border-amber-400/65 p-3 text-center animate-deal">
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
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-1.5 text-xs font-black text-white"
              >
                Round {round + 1} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            /* 4-Suit Visual Card Columns (High 8→K | Center 7 | Low 6→A) */
            <div className="grid grid-cols-4 gap-2 sm:gap-5 items-center justify-items-center scale-[0.86] sm:scale-100">
              {BOARD_SUITS.map((suit) => {
                const row = board[suit];
                const isRed = suit === "hearts" || suit === "diamonds";
                const sym = SUIT_SYMBOLS[suit];
                const isSuitDone = !!row && row.low === 1 && row.high === 13;

                const playableSeven = !row ? findPlayableUserCard(suit, 7) : null;
                const playableHigh =
                  row && row.high < 13
                    ? findPlayableUserCard(suit, row.high + 1)
                    : null;
                const playableLow =
                  row && row.low > 1
                    ? findPlayableUserCard(suit, row.low - 1)
                    : null;

                return (
                  <div key={suit} className="flex flex-col items-center">
                    {/* TOP CARD: High Pile (8 → K) */}
                    <div className="relative z-10">
                      {row && row.high > 7 ? (
                        <PlayingCard
                          key={`${suit}-hi-${row.high}`}
                          card={makeBoardCard(suit, row.high)}
                          size="sm"
                          animate="animate-play"
                          highlight={!!playableHigh}
                          playable={!!playableHigh}
                          onClick={
                            playableHigh
                              ? () => executePlay(0, playableHigh)
                              : undefined
                          }
                          className={
                            row.high > 8
                              ? "shadow-[0_-2px_0_rgba(255,255,255,0.55),0_3px_10px_rgba(0,0,0,0.45)]"
                              : ""
                          }
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={!playableHigh}
                          onClick={() =>
                            playableHigh && executePlay(0, playableHigh)
                          }
                          className={`gk-card-sm rounded-[7px] border border-dashed flex items-start justify-center pt-1 font-black transition ${
                            playableHigh
                              ? "border-amber-400 bg-amber-400/20 text-amber-200 animate-pulse cursor-pointer"
                              : "border-white/15 bg-black/20 text-white/30 cursor-default"
                          }`}
                        >
                          <span className="text-[9px] leading-none">
                            8{sym}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* MIDDLE CARD: 7 Anchor Card */}
                    <div
                      className="relative z-20"
                      style={{ marginTop: "calc(var(--c-sm-h) * -0.52)" }}
                    >
                      {row ? (
                        <PlayingCard
                          key={`${suit}-mid-7`}
                          card={makeBoardCard(suit, 7)}
                          size="sm"
                          animate="animate-play"
                          className="ring-1 ring-amber-400/75"
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={!playableSeven}
                          onClick={() =>
                            playableSeven && executePlay(0, playableSeven)
                          }
                          className={`gk-card-sm rounded-[7px] border-2 border-dashed flex items-start justify-center pt-1 font-black transition ${
                            playableSeven
                              ? "border-amber-400 bg-amber-400/25 text-amber-200 shadow-lg animate-pulse cursor-pointer"
                              : isRed
                              ? "border-rose-400/35 bg-black/30 text-rose-300/65 cursor-default"
                              : "border-white/25 bg-black/30 text-slate-300/65 cursor-default"
                          }`}
                        >
                          <span className="text-[10px] leading-none">
                            7{sym}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* BOTTOM CARD: Low Pile (6 → A) */}
                    <div
                      className="relative z-30"
                      style={{ marginTop: "calc(var(--c-sm-h) * -0.52)" }}
                    >
                      {row && row.low < 7 ? (
                        <PlayingCard
                          key={`${suit}-lo-${row.low}`}
                          card={makeBoardCard(suit, row.low)}
                          size="sm"
                          animate="animate-play"
                          highlight={!!playableLow}
                          playable={!!playableLow}
                          onClick={
                            playableLow
                              ? () => executePlay(0, playableLow)
                              : undefined
                          }
                          className={
                            row.low < 6
                              ? "shadow-[0_2px_0_rgba(255,255,255,0.55),0_4px_10px_rgba(0,0,0,0.45)]"
                              : ""
                          }
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={!playableLow}
                          onClick={() =>
                            playableLow && executePlay(0, playableLow)
                          }
                          className={`gk-card-sm rounded-[7px] border border-dashed flex items-center justify-center font-black transition ${
                            playableLow
                              ? "border-amber-400 bg-amber-400/20 text-amber-200 animate-pulse cursor-pointer"
                              : "border-white/15 bg-black/20 text-white/30 cursor-default"
                          }`}
                        >
                          <span className="text-[9px] leading-none">
                            6{sym}
                          </span>
                        </button>
                      )}
                    </div>

                    {isSuitDone && (
                      <span className="mt-0.5 rounded-full bg-emerald-500 px-1.5 py-[1px] text-[7px] font-black text-slate-950">
                        A–K ✓
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )
        }
        bottomDock={
          <div className="rounded-2xl bg-black/65 border border-white/10 px-2 py-1 flex flex-col">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs px-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">
                  {playerName} ({hands[0]?.length || 0})
                </span>
                {(activeMode.rounds > 1 || activeMode.pointLimit > 0) && (
                  <span className="text-sky-300 font-bold">
                    Pts: {totalPenaltyPts[0]}
                  </span>
                )}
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

              {phase === "PLAYING" && turnIndex === 0 && legalUserCards.length === 0 ? (
                <button
                  onClick={() => handlePass(0)}
                  className="inline-flex items-center gap-1 rounded-lg gk-btn-primary px-3 py-0.5 text-[10px] font-black text-white animate-pulse"
                >
                  <SkipForward className="h-3 w-3" /> Pass Turn
                </button>
              ) : (
                <span className="text-amber-300 font-bold truncate">
                  {turnIndex === 0
                    ? `${legalUserCards.length} valid`
                    : "Waiting..."}
                </span>
              )}
            </div>

            <div className="gk-hand-row">
              {hands[0].map((card) => {
                const valid = legalIds.has(card.id);
                return (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    size="md"
                    playable={valid}
                    dimmed={turnIndex === 0 && !valid}
                    highlight={valid}
                    onClick={() => valid && executePlay(0, card)}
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
