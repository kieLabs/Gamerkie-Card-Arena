"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Crown, Eye, Hand, X } from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import {
  SUITS,
  SUIT_SYMBOLS,
  create325Deck,
  shuffleDeck,
  sortHandBySuit,
  getLegalTrickCards,
  determineTrickWinner,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const GAME325_MODES = [
  {
    id: "classic3",
    name: "3-Round Classic",
    tag: "3R • 5-3-2",
    desc: "Every player gets Target 5, 3, and 2 once with authentic Card Pull/Return.",
    entryCoins: 200,
    prizeCoins: 560,
    opponents: 2,
    rounds: 3,
  },
  {
    id: "pro6",
    name: "6-Round Pro",
    tag: "6R • Champs",
    desc: "Full 6-round Desi Tash battle with double rotation and high coin reward.",
    entryCoins: 350,
    prizeCoins: 980,
    opponents: 2,
    rounds: 6,
  },
  {
    id: "blitz1",
    name: "1-Round Blitz",
    tag: "1R • Fast",
    desc: "Single 10-hand shootout! Pick Hukum on your first 5 cards and dominate.",
    entryCoins: 120,
    prizeCoins: 330,
    opponents: 2,
    rounds: 1,
  },
];

const TURN_SECONDS = 20;
const TARGET_ROTATIONS = [
  [5, 3, 2],
  [2, 5, 3],
  [3, 2, 5],
];

function pickBestTrumpFromFive(fiveCards) {
  const weights = { spades: 0, hearts: 0, diamonds: 0, clubs: 0 };
  fiveCards.forEach((c) => {
    weights[c.suit] += c.value;
  });
  return Object.entries(weights).sort((a, b) => b[1] - a[1])[0][0];
}

function buildExchangePairs(deltas) {
  const winners = [];
  const losers = [];
  deltas.forEach((d, idx) => {
    for (let i = 0; i < d; i++) winners.push(idx);
    for (let i = 0; i < -d; i++) losers.push(idx);
  });
  const count = Math.min(winners.length, losers.length);
  const pairs = [];
  for (let i = 0; i < count; i++) {
    pairs.push({ winnerIdx: winners[i], loserIdx: losers[i] });
  }
  return pairs;
}

export default function Game325({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(GAME325_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("PICK_TRUMP");
  const [pendingDeck, setPendingDeck] = useState([]);
  const [hands, setHands] = useState([[], [], []]);
  const [trumpSuit, setTrumpSuit] = useState("spades");
  const [targets, setTargets] = useState([5, 3, 2]);
  const [tricksWon, setTricksWon] = useState([0, 0, 0]);
  const [totalPoints, setTotalPoints] = useState([0, 0, 0]);

  const [carryDeltas, setCarryDeltas] = useState([0, 0, 0]);
  const [userPullQueue, setUserPullQueue] = useState([]);
  const [activeReturnTarget, setActiveReturnTarget] = useState(null);
  const [justPulledCardId, setJustPulledCardId] = useState(null);
  const [exchangeNotice, setExchangeNotice] = useState("");

  const [trickCards, setTrickCards] = useState([]);
  const [lastTrick, setLastTrick] = useState([]);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [resolving, setResolving] = useState(false);
  const [statusText, setStatusText] = useState("Choose a 3-2-5 mode...");
  const [result, setResult] = useState(null);

  const runCardExchangesAndStartPlay = useCallback(
    (fullHands, chosenTrump, callerIdx, deltas, tablePlayers) => {
      const pairs = buildExchangePairs(deltas);
      const workingHands = fullHands.map((h) => [...h]);
      const userPulls = [];
      const notices = [];

      pairs.forEach(({ winnerIdx, loserIdx }) => {
        if (winnerIdx === 0) {
          userPulls.push(loserIdx);
        } else {
          const loserHand = workingHands[loserIdx];
          if (!loserHand.length) return;
          const randIdx = Math.floor(Math.random() * loserHand.length);
          const [pulled] = loserHand.splice(randIdx, 1);
          workingHands[winnerIdx].push(pulled);

          const returnable = workingHands[winnerIdx].filter(
            (c) => c.id !== pulled.id
          );
          const nonTrumps = returnable.filter((c) => c.suit !== chosenTrump);
          const pool = nonTrumps.length ? nonTrumps : returnable;
          const lowest = [...pool].sort((a, b) => a.value - b.value)[0];
          if (lowest) {
            workingHands[winnerIdx] = workingHands[winnerIdx].filter(
              (c) => c.id !== lowest.id
            );
            workingHands[loserIdx].push(lowest);
            if (loserIdx === 0) {
              notices.push(
                `${tablePlayers[winnerIdx]?.shortName} pulled ${pulled.rank}${SUIT_SYMBOLS[pulled.suit]} & gave ${lowest.rank}${SUIT_SYMBOLS[lowest.suit]}`
              );
            }
          }
        }
      });

      const sortedHands = workingHands.map((h) => sortHandBySuit(h));
      setHands(sortedHands);
      setExchangeNotice(notices.join(" • "));

      if (userPulls.length > 0) {
        setUserPullQueue(userPulls);
        setActiveReturnTarget(null);
        setJustPulledCardId(null);
        setPhase("EXCHANGE_PULL");
        setTurnIndex(callerIdx);
        setStatusText(
          `Bonus Pull! Pick 1 of ${sortedHands[userPulls[0]]?.length || 10} cards from ${tablePlayers[userPulls[0]]?.shortName}`
        );
        soundFX.turnAlert();
      } else {
        setUserPullQueue([]);
        setJustPulledCardId(null);
        setPhase("PLAYING");
        setTurnIndex(callerIdx);
        setTurnTimer(TURN_SECONDS);
        setStatusText(
          callerIdx === 0
            ? `Hukum: ${SUIT_SYMBOLS[chosenTrump]} ${chosenTrump.toUpperCase()} — Your turn to lead!`
            : `${tablePlayers[callerIdx]?.shortName} leads (Hukum: ${SUIT_SYMBOLS[chosenTrump]})`
        );
      }
    },
    []
  );

  const startRound = useCallback(
    (rNum, tablePlayers, prevRoundDeltas, modeObj) => {
      const deck = shuffleDeck(create325Deck());
      const rTargets = TARGET_ROTATIONS[(rNum - 1) % 3];
      const callerIdx = rTargets.indexOf(5);

      const firstFive = [
        sortHandBySuit(deck.slice(0, 5)),
        sortHandBySuit(deck.slice(5, 10)),
        sortHandBySuit(deck.slice(10, 15)),
      ];
      const remainingFifteen = deck.slice(15, 30);

      setRound(rNum);
      setTargets(rTargets);
      setCarryDeltas(prevRoundDeltas);
      setTricksWon([0, 0, 0]);
      setTrickCards([]);
      setLastTrick([]);
      setShowLastTrick(false);
      setResolving(false);
      setJustPulledCardId(null);
      setExchangeNotice("");
      soundFX.cardDeal();

      if (callerIdx === 0) {
        setHands(firstFive);
        setPendingDeck(remainingFifteen);
        setPhase("PICK_TRUMP");
        setTurnIndex(0);
        setStatusText(
          `Round ${rNum}/${modeObj.rounds}: Target 5 — Inspect 5 cards & pick Hukum!`
        );
      } else {
        const chosenTrump = pickBestTrumpFromFive(firstFive[callerIdx]);
        const fullHands = [
          sortHandBySuit([...firstFive[0], ...remainingFifteen.slice(0, 5)]),
          sortHandBySuit([...firstFive[1], ...remainingFifteen.slice(5, 10)]),
          sortHandBySuit([...firstFive[2], ...remainingFifteen.slice(10, 15)]),
        ];
        setTrumpSuit(chosenTrump);
        setPendingDeck([]);
        runCardExchangesAndStartPlay(
          fullHands,
          chosenTrump,
          callerIdx,
          prevRoundDeltas,
          tablePlayers
        );
      }
    },
    [runCardExchangesAndStartPlay]
  );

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
        opponents[0],
        opponents[1],
      ];
      setActiveMode(mode);
      setPlayers(list);
      setTotalPoints([0, 0, 0]);
      setResult(null);
      setSetupOpen(false);
      startRound(1, list, [0, 0, 0], mode);
    },
    [deductCoins, playerName, startRound]
  );

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    const freshOpps = pickLiveOpponents(2);
    handleStartMatch({ mode: activeMode, opponents: freshOpps });
  }, [activeMode, handleStartMatch]);

  const handleSearchTable = useCallback(() => {
    setResult(null);
    setSetupOpen(true);
  }, []);

  const handleUserPickTrump = (suit) => {
    soundFX.chipClick();
    const fullHands = [
      sortHandBySuit([...hands[0], ...pendingDeck.slice(0, 5)]),
      sortHandBySuit([...hands[1], ...pendingDeck.slice(5, 10)]),
      sortHandBySuit([...hands[2], ...pendingDeck.slice(10, 15)]),
    ];
    setTrumpSuit(suit);
    setPendingDeck([]);
    runCardExchangesAndStartPlay(fullHands, suit, 0, carryDeltas, players);
  };

  const handleUserPullFromOpp = (oppCardIdx) => {
    if (phase !== "EXCHANGE_PULL" || userPullQueue.length === 0) return;
    const targetOppIdx = userPullQueue[0];
    const oppHand = [...hands[targetOppIdx]];
    if (!oppHand.length) return;

    const safeIdx = Math.min(oppCardIdx, oppHand.length - 1);
    const [pulled] = oppHand.splice(safeIdx, 1);

    soundFX.cardDeal();
    setHands((prev) =>
      prev.map((h, i) =>
        i === 0
          ? sortHandBySuit([...h, pulled])
          : i === targetOppIdx
          ? oppHand
          : h
      )
    );
    setActiveReturnTarget(targetOppIdx);
    setJustPulledCardId(pulled.id);
    setPhase("EXCHANGE_RETURN");
    setStatusText(
      `Pulled ${pulled.rank}${SUIT_SYMBOLS[pulled.suit]}! Tap any OTHER card to return.`
    );
  };

  const handleUserReturnCard = (card) => {
    if (phase !== "EXCHANGE_RETURN" || activeReturnTarget === null) return;
    if (card.id === justPulledCardId) {
      soundFX.loseTone();
      setStatusText("Rule: You cannot return the exact card you just pulled!");
      return;
    }

    soundFX.cardSnap();
    setHands((prev) =>
      prev.map((h, i) =>
        i === 0
          ? h.filter((c) => c.id !== card.id)
          : i === activeReturnTarget
          ? sortHandBySuit([...h, card])
          : h
      )
    );

    const remainingQueue = userPullQueue.slice(1);
    setUserPullQueue(remainingQueue);
    setActiveReturnTarget(null);
    setJustPulledCardId(null);

    if (remainingQueue.length > 0) {
      setPhase("EXCHANGE_PULL");
      setStatusText(
        `Returned ${card.rank}${SUIT_SYMBOLS[card.suit]}! Pull 1 more card from ${players[remainingQueue[0]]?.shortName}.`
      );
    } else {
      const callerIdx = targets.indexOf(5);
      setPhase("PLAYING");
      setTurnIndex(callerIdx);
      setTurnTimer(TURN_SECONDS);
      setStatusText(
        callerIdx === 0
          ? `Exchange Done! Hukum ${SUIT_SYMBOLS[trumpSuit]} — Your turn to lead!`
          : `Exchange Done! ${players[callerIdx]?.shortName} leads...`
      );
    }
  };

  const legalCards = useMemo(() => {
    if (phase !== "PLAYING" || turnIndex !== 0 || resolving) return [];
    return getLegalTrickCards({
      hand: hands[0],
      trickCards,
      trumpSuit,
      mustBeatHighest: false,
      spadesBroken: true,
    });
  }, [phase, turnIndex, resolving, hands, trickCards, trumpSuit]);

  const legalIds = useMemo(() => new Set(legalCards.map((c) => c.id)), [legalCards]);

  const currentLeader = useMemo(() => {
    if (!trickCards.length) return null;
    return determineTrickWinner(trickCards, trumpSuit);
  }, [trickCards, trumpSuit]);

  const playCard = useCallback((pIdx, card) => {
    soundFX.cardSnap();
    setExchangeNotice("");
    setHands((prev) =>
      prev.map((h, i) => (i === pIdx ? h.filter((c) => c.id !== card.id) : h))
    );
    setTrickCards((prev) => {
      const next = [...prev, { playerIndex: pIdx, card }];
      if (next.length === 3) {
        setResolving(true);
      } else {
        setTurnIndex((pIdx + 1) % 3);
        setTurnTimer(TURN_SECONDS);
      }
      return next;
    });
  }, []);

  const isUserClock =
    !setupOpen && !result && phase === "PLAYING" && !resolving && turnIndex === 0;

  useEffect(() => {
    if (!isUserClock) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClock]);

  useEffect(() => {
    if (!isUserClock || turnTimer > 0) return;
    if (legalCards.length > 0) playCard(0, legalCards[0]);
  }, [isUserClock, turnTimer, legalCards, playCard]);

  useEffect(() => {
    if (!resolving || trickCards.length !== 3) return;
    const winnerIdx = determineTrickWinner(trickCards, trumpSuit).playerIndex;
    setStatusText(`${players[winnerIdx]?.shortName} won the hand!`);

    const timer = setTimeout(() => {
      const nextTricks = tricksWon.map((t, i) => (i === winnerIdx ? t + 1 : t));
      setLastTrick(trickCards);
      setTricksWon(nextTricks);
      setTrickCards([]);
      setResolving(false);

      if (hands[0].length === 0) {
        const roundDelta = nextTricks.map((won, i) => won - targets[i]);
        const nextTotals = totalPoints.map((pts, i) => pts + roundDelta[i]);
        setTotalPoints(nextTotals);
        setCarryDeltas(roundDelta);

        if (round >= activeMode.rounds) {
          const ranked = players
            .map((p, i) => ({
              name: p.name,
              score: `${nextTotals[i] >= 0 ? "+" : ""}${nextTotals[i]} hands`,
              raw: nextTotals[i],
              isUser: p.isUser,
            }))
            .sort((a, b) => b.raw - a.raw);

          const userWon = ranked[0].isUser;
          if (userWon) {
            soundFX.winFanfare();
            recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
          } else {
            soundFX.loseTone();
            recordMatch({ won: false, coinDelta: 0 });
          }

          setResult({
            won: userWon,
            title: userWon ? "3-2-5 Champion!" : `${ranked[0].name} Won`,
            subtitle: `${activeMode.name} Net Score: ${
              nextTotals[0] >= 0 ? "+" : ""
            }${nextTotals[0]} hands`,
            coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
            scoreboard: ranked,
          });
        } else {
          setPhase("SUMMARY");
          setStatusText(
            `Round ${round}/${activeMode.rounds} Complete! Card Pull unlocks next round.`
          );
        }
      } else {
        setTurnIndex(winnerIdx);
        setTurnTimer(TURN_SECONDS);
        if (winnerIdx === 0) {
          soundFX.turnAlert();
          setStatusText("Your turn to lead!");
        } else {
          setStatusText(`${players[winnerIdx]?.shortName}'s turn...`);
        }
      }
    }, 760);

    return () => clearTimeout(timer);
  }, [
    resolving,
    trickCards,
    trumpSuit,
    players,
    tricksWon,
    hands,
    targets,
    totalPoints,
    round,
    activeMode,
    recordMatch,
  ]);

  useEffect(() => {
    if (setupOpen || result || phase !== "PLAYING" || resolving || turnIndex === 0) {
      return;
    }

    const timer = setTimeout(() => {
      const legal = getLegalTrickCards({
        hand: hands[turnIndex],
        trickCards,
        trumpSuit,
        mustBeatHighest: false,
        spadesBroken: true,
      });
      if (!legal.length) return;

      let chosen = legal[0];
      if (trickCards.length === 0) {
        const nonTrump = legal.filter((c) => c.suit !== trumpSuit);
        chosen = (nonTrump.length ? nonTrump : legal).sort(
          (a, b) => b.value - a.value
        )[0];
      } else {
        const currWin = determineTrickWinner(trickCards, trumpSuit).card;
        const winners = legal.filter(
          (c) =>
            (c.suit === trumpSuit && currWin.suit !== trumpSuit) ||
            (c.suit === currWin.suit && c.value > currWin.value)
        );
        chosen = winners.length
          ? winners.sort((a, b) => a.value - b.value)[0]
          : legal.sort((a, b) => a.value - b.value)[0];
      }
      playCard(turnIndex, chosen);
    }, 640);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    phase,
    resolving,
    turnIndex,
    hands,
    trickCards,
    trumpSuit,
    playCard,
  ]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;
  const pullTargetIdx =
    phase === "EXCHANGE_PULL" && userPullQueue.length > 0 ? userPullQueue[0] : -1;
  const pullTargetOpp = pullTargetIdx !== -1 ? players[pullTargetIdx] : null;
  const pullCardCount =
    pullTargetIdx !== -1 ? hands[pullTargetIdx]?.length || 10 : 10;

  const renderOppSeat = (opp, pIdx, align) =>
    opp ? (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={phase === "PLAYING" && turnIndex === pIdx && !resolving}
        isDealer={targets[pIdx] === 5}
        subtitle={`Target: ${targets[pIdx]} • Won: ${tricksWon[pIdx]}`}
        badgeText={`TARGET ${targets[pIdx]} • NET ${
          totalPoints[pIdx] >= 0 ? `+${totalPoints[pIdx]}` : totalPoints[pIdx]
        }`}
        badgeTone={targets[pIdx] === 5 ? "amber" : "emerald"}
      />
    ) : null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`R${round}/${activeMode.rounds} • Hukum ${SUIT_SYMBOLS[trumpSuit]}`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
      headerExtra={
        lastTrick.length === 3 ? (
          <button
            onClick={() => setShowLastTrick((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 px-2 py-1 text-[9px] font-bold text-amber-300"
          >
            <Eye className="h-3 w-3" />
            <span className="hidden sm:inline">Last Hand</span>
          </button>
        ) : null
      }
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={GAME325_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      {showLastTrick && lastTrick.length === 3 && (
        <div className="fixed top-11 right-3 z-40 rounded-xl bg-black/95 border border-amber-400/60 p-2.5 shadow-2xl animate-deal">
          <div className="flex items-center justify-between gap-4 mb-1.5">
            <span className="text-[10px] font-black text-amber-300">Previous Hand</span>
            <button onClick={() => setShowLastTrick(false)} className="text-slate-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {lastTrick.map((t, i) => (
              <div key={i} className="flex flex-col items-center gap-0.5">
                <PlayingCard card={t.card} size="xs" />
                <span className="text-[8px] text-slate-300">
                  {players[t.playerIndex]?.shortName?.slice(0, 6)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <OvalTable
        feltTheme="green"
        topBanner={
          <div className="rounded-full bg-black/65 border border-amber-400/50 px-3 py-0.5 text-[10px] font-black text-amber-300">
            Hukum (Trump): {SUIT_SYMBOLS[trumpSuit]} {trumpSuit.toUpperCase()} • R{round}/{activeMode.rounds}
          </div>
        }
        leftSeat={renderOppSeat(players[1], 1, "left")}
        rightSeat={renderOppSeat(players[2], 2, "right")}
        center={
          <div className="flex flex-col items-center justify-center gap-1.5 w-full">
            {exchangeNotice && phase === "PLAYING" && (
              <div className="rounded-lg bg-rose-950/90 border border-rose-400/50 px-2.5 py-0.5 text-[10px] font-bold text-rose-200 animate-deal text-center">
                {exchangeNotice}
              </div>
            )}

            {phase === "PICK_TRUMP" ? (
              <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-black/88 border border-amber-400/70 p-2.5 text-center animate-deal">
                <p className="text-xs font-black text-amber-300">
                  Choose Hukum (Trump) — Target 5
                </p>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {SUITS.map((suit) => {
                    const isRed = suit === "hearts" || suit === "diamonds";
                    return (
                      <button
                        key={suit}
                        onClick={() => handleUserPickTrump(suit)}
                        className="rounded-xl bg-white hover:bg-amber-100 py-2 flex flex-col items-center justify-center shadow transition hover:scale-105"
                      >
                        <span className={`text-xl ${isRed ? "text-rose-600" : "text-slate-950"}`}>
                          {SUIT_SYMBOLS[suit]}
                        </span>
                        <span className="text-[8px] font-black uppercase text-slate-800">
                          {suit}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : phase === "EXCHANGE_PULL" && pullTargetOpp ? (
              <div className="w-full max-w-md rounded-2xl bg-black/90 border-2 border-emerald-400 p-2.5 text-center animate-deal">
                <p className="inline-flex items-center gap-1 text-emerald-300 text-[11px] font-black">
                  <Hand className="h-3.5 w-3.5" /> Pull 1 of {pullCardCount} cards from{" "}
                  {pullTargetOpp.shortName} ({userPullQueue.length} left)
                </p>
                <div className="mt-2 flex items-center justify-center -space-x-2 overflow-x-auto no-scrollbar py-1">
                  {Array.from({ length: pullCardCount }).map((_, cIdx) => (
                    <PlayingCard
                      key={cIdx}
                      faceDown
                      size="xs"
                      onClick={() => handleUserPullFromOpp(cIdx)}
                      className="hover:-translate-y-2 transition ring-1 ring-emerald-400/60"
                    />
                  ))}
                </div>
              </div>
            ) : phase === "EXCHANGE_RETURN" ? (
              <div className="rounded-2xl bg-black/88 border-2 border-amber-400 px-4 py-2 text-center animate-deal max-w-sm">
                <p className="text-xs font-black text-amber-300">
                  Return 1 Card to {players[activeReturnTarget]?.shortName}
                </p>
                <p className="text-[10px] text-slate-200 mt-0.5">
                  Tap any low card below (cannot return the newly PULLED card).
                </p>
              </div>
            ) : phase === "SUMMARY" ? (
              <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-black/88 border border-amber-400/65 p-3 text-center animate-deal">
                <p className="text-xs sm:text-sm font-black text-amber-300">
                  Round {round}/{activeMode.rounds} Results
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
                      <span>
                        {p.shortName} ({tricksWon[i]}/{targets[i]})
                      </span>
                      <span className="font-mono font-black">
                        {carryDeltas[i] > 0
                          ? `Pull +${carryDeltas[i]}`
                          : carryDeltas[i] < 0
                          ? `Give ${Math.abs(carryDeltas[i])}`
                          : "Even"}
                      </span>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() =>
                    startRound(round + 1, players, carryDeltas, activeMode)
                  }
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-1.5 text-xs font-black text-white"
                >
                  Round {round + 1} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 items-center justify-items-center gap-3 sm:gap-5">
                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] text-slate-300">{players[1]?.shortName}</span>
                  {cardFor(1) ? (
                    <PlayingCard
                      card={cardFor(1)}
                      size="sm"
                      highlight={currentLeader?.playerIndex === 1}
                      animate="animate-play"
                    />
                  ) : (
                    <div className="gk-card-sm rounded-[6px] border border-dashed border-white/15" />
                  )}
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] text-amber-300 font-bold">You</span>
                  {cardFor(0) ? (
                    <PlayingCard
                      card={cardFor(0)}
                      size="sm"
                      highlight={currentLeader?.playerIndex === 0}
                      animate="animate-play"
                    />
                  ) : (
                    <div className="gk-card-sm rounded-[6px] border border-dashed border-amber-400/35" />
                  )}
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] text-slate-300">{players[2]?.shortName}</span>
                  {cardFor(2) ? (
                    <PlayingCard
                      card={cardFor(2)}
                      size="sm"
                      highlight={currentLeader?.playerIndex === 2}
                      animate="animate-play"
                    />
                  ) : (
                    <div className="gk-card-sm rounded-[6px] border border-dashed border-white/15" />
                  )}
                </div>
              </div>
            )}
          </div>
        }
        bottomDock={
          <div className="rounded-2xl bg-black/65 border border-white/10 px-2 py-1 flex flex-col">
            <div className="flex items-center justify-between text-[10px] sm:text-xs px-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-white inline-flex items-center gap-1">
                  {playerName}
                  {targets[0] === 5 && <Crown className="h-3 w-3 text-amber-400" />}
                </span>
                <span className="rounded-full bg-amber-400/20 border border-amber-400/50 px-2 py-[1px] text-[9px] font-black text-amber-300">
                  TARGET: {targets[0]}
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
              <div className="flex items-center gap-2.5">
                <span className="text-amber-300 font-bold">
                  Won {tricksWon[0]}/{targets[0]}
                </span>
                <span className="text-emerald-300 font-mono font-black">
                  Net: {totalPoints[0] >= 0 ? `+${totalPoints[0]}` : totalPoints[0]}
                </span>
              </div>
            </div>

            <div className="gk-hand-row">
              {hands[0].map((card) => {
                const isReturnMode = phase === "EXCHANGE_RETURN";
                const isBlockedReturn = isReturnMode && card.id === justPulledCardId;
                const valid =
                  (isReturnMode && !isBlockedReturn) ||
                  (phase === "PLAYING" && legalIds.has(card.id));
                return (
                  <div key={card.id} className="relative shrink-0">
                    {isBlockedReturn && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 rounded bg-emerald-400 px-1 text-[7px] font-black text-slate-950">
                        PULLED
                      </span>
                    )}
                    <PlayingCard
                      card={card}
                      size="md"
                      playable={valid}
                      dimmed={
                        isBlockedReturn ||
                        (phase === "PLAYING" && turnIndex === 0 && !valid)
                      }
                      highlight={isReturnMode && !isBlockedReturn}
                      onClick={() => {
                        if (isReturnMode) handleUserReturnCard(card);
                        else if (valid) playCard(0, card);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        }
      />
    </GameShell>
  );
}
