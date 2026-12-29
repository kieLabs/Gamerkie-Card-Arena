"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Crown, Eye, Hand, X } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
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

const TOTAL_ROUNDS = 3;
const TURN_SECONDS = 20;
const ROUND_TARGETS = [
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

// Convert round deltas (sum === 0) into { winnerIdx, loserIdx } pull pairs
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

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  // phase: PICK_TRUMP | EXCHANGE_PULL | EXCHANGE_RETURN | PLAYING | SUMMARY
  const [phase, setPhase] = useState("PICK_TRUMP");
  const [pendingDeck, setPendingDeck] = useState([]);
  const [hands, setHands] = useState([[], [], []]);
  const [trumpSuit, setTrumpSuit] = useState("spades");
  const [targets, setTargets] = useState([5, 3, 2]);
  const [tricksWon, setTricksWon] = useState([0, 0, 0]);
  const [totalPoints, setTotalPoints] = useState([0, 0, 0]);

  // Card Pull/Return Exchange State between rounds
  const [carryDeltas, setCarryDeltas] = useState([0, 0, 0]);
  const [userPullQueue, setUserPullQueue] = useState([]); // Array of loserIdx for user to pull from
  const [activeReturnTarget, setActiveReturnTarget] = useState(null);
  const [exchangeNotice, setExchangeNotice] = useState("");

  const [trickCards, setTrickCards] = useState([]);
  const [lastTrick, setLastTrick] = useState([]);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [resolving, setResolving] = useState(false);
  const [statusText, setStatusText] = useState("Matching 3-2-5 table...");
  const [result, setResult] = useState(null);

  // Process automatic AI exchanges and trigger interactive Pull/Return if User won extra hands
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
          // Opponent pulls 1 random card from loser & returns lowest non-trump card
          const loserHand = workingHands[loserIdx];
          if (loserHand.length === 0) return;
          const randIdx = Math.floor(Math.random() * loserHand.length);
          const [pulled] = loserHand.splice(randIdx, 1);
          workingHands[winnerIdx].push(pulled);

          const nonTrumps = workingHands[winnerIdx].filter(
            (c) => c.suit !== chosenTrump
          );
          const pool = nonTrumps.length ? nonTrumps : workingHands[winnerIdx];
          const lowest = [...pool].sort((a, b) => a.value - b.value)[0];
          workingHands[winnerIdx] = workingHands[winnerIdx].filter(
            (c) => c.id !== lowest.id
          );
          workingHands[loserIdx].push(lowest);

          if (loserIdx === 0) {
            notices.push(
              `${tablePlayers[winnerIdx]?.shortName} pulled ${pulled.rank}${SUIT_SYMBOLS[pulled.suit]} & returned ${lowest.rank}${SUIT_SYMBOLS[lowest.suit]}`
            );
          }
        }
      });

      const sortedHands = workingHands.map((h) => sortHandBySuit(h));
      setHands(sortedHands);
      setExchangeNotice(notices.join(" • "));

      if (userPulls.length > 0) {
        setUserPullQueue(userPulls);
        setActiveReturnTarget(null);
        setPhase("EXCHANGE_PULL");
        setTurnIndex(callerIdx);
        setStatusText(
          `Bonus Pull! Tap a card from ${tablePlayers[userPulls[0]]?.shortName} (${userPulls.length} pull${
            userPulls.length > 1 ? "s" : ""
          } earned)`
        );
        soundFX.turnAlert();
      } else {
        setUserPullQueue([]);
        setPhase("PLAYING");
        setTurnIndex(callerIdx);
        setTurnTimer(TURN_SECONDS);
        setStatusText(
          callerIdx === 0
            ? `Trump is ${SUIT_SYMBOLS[chosenTrump]} ${chosenTrump.toUpperCase()} — Your turn to lead!`
            : `${tablePlayers[callerIdx]?.shortName} leads (Trump: ${SUIT_SYMBOLS[chosenTrump]})`
        );
      }
    },
    []
  );

  const startRound = useCallback(
    (rNum, tablePlayers, prevRoundDeltas = [0, 0, 0]) => {
      const deck = shuffleDeck(create325Deck());
      const rTargets = ROUND_TARGETS[rNum - 1];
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
      setExchangeNotice("");
      soundFX.cardDeal();

      if (callerIdx === 0) {
        setHands(firstFive);
        setPendingDeck(remainingFifteen);
        setPhase("PICK_TRUMP");
        setTurnIndex(0);
        setStatusText(
          `Round ${rNum}/3: Target 5 hands — Inspect 5 cards & pick Hukum (Trump)!`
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

  const handleMatched = useCallback(
    (opps) => {
      deductCoins(game.entryCoins);
      const list = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
        },
        opps[0],
        opps[1],
      ];
      setPlayers(list);
      setTotalPoints([0, 0, 0]);
      setResult(null);
      setMatching(false);
      startRound(1, list, [0, 0, 0]);
    },
    [deductCoins, game.entryCoins, playerName, startRound]
  );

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

  // Interactive Pull from Deficit Opponent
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
    setPhase("EXCHANGE_RETURN");
    setStatusText(
      `Pulled ${pulled.rank}${SUIT_SYMBOLS[pulled.suit]}! Now tap 1 unwanted card from your hand to return to ${players[targetOppIdx]?.shortName}.`
    );
  };

  // Interactive Return Card to Opponent
  const handleUserReturnCard = (card) => {
    if (phase !== "EXCHANGE_RETURN" || activeReturnTarget === null) return;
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
          ? `Exchange Complete! Trump ${SUIT_SYMBOLS[trumpSuit]} — Your turn to lead!`
          : `Exchange Complete! ${players[callerIdx]?.shortName} leads...`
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

  // User turn timer
  useEffect(() => {
    if (matching || result || phase !== "PLAYING" || resolving || turnIndex !== 0) {
      return;
    }
    const t = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1 && legalCards.length > 0) {
          playCard(0, legalCards[0]);
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [matching, result, phase, resolving, turnIndex, legalCards, playCard]);

  // Resolve 3-card trick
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

        if (round >= TOTAL_ROUNDS) {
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
            recordMatch({ won: true, coinDelta: game.prizeCoins });
          } else {
            soundFX.loseTone();
            recordMatch({ won: false, coinDelta: 0 });
          }

          setResult({
            won: userWon,
            title: userWon ? "3-2-5 Champion!" : `${ranked[0].name} Won`,
            subtitle: `3-Round Net Score: ${nextTotals[0] >= 0 ? "+" : ""}${nextTotals[0]} hands`,
            coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
            scoreboard: ranked,
          });
        } else {
          setPhase("SUMMARY");
          setStatusText(
            `Round ${round} Complete! Extra hands unlock Card Pull in Round ${round + 1}.`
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
    }, 800);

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
    game.entryCoins,
    game.prizeCoins,
    recordMatch,
  ]);

  // Opponents smooth turns
  useEffect(() => {
    if (matching || result || phase !== "PLAYING" || resolving || turnIndex === 0) {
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
        chosen = (nonTrump.length ? nonTrump : legal).sort((a, b) => b.value - a.value)[0];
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
    }, 680);

    return () => clearTimeout(timer);
  }, [matching, result, phase, resolving, turnIndex, hands, trickCards, trumpSuit, playCard]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;
  const pullTargetOpp =
    phase === "EXCHANGE_PULL" && userPullQueue.length > 0
      ? players[userPullQueue[0]]
      : null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`R${round}/3 • Hukum ${SUIT_SYMBOLS[trumpSuit]}`}
      result={result}
      onPlayAgain={() => setMatching(true)}
      headerExtra={
        lastTrick.length === 3 ? (
          <button
            onClick={() => setShowLastTrick((v) => !v)}
            className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-2.5 py-1.5 text-[10px] font-bold text-amber-300"
          >
            <Eye className="h-3.5 w-3.5" /> Last Hand
          </button>
        ) : null
      }
    >
      {matching && (
        <MatchmakingModal
          game={game}
          opponentCount={2}
          playerName={playerName}
          onMatched={handleMatched}
          onCancel={() => window.history.back()}
        />
      )}

      <div className="relative flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-4 gap-3">
        {/* Last Trick Popup */}
        {showLastTrick && lastTrick.length === 3 && (
          <div className="absolute top-3 right-3 z-30 rounded-2xl bg-black/90 border border-amber-400/60 p-3 shadow-2xl animate-deal">
            <div className="flex items-center justify-between gap-4 mb-2">
              <span className="text-[11px] font-black text-amber-300">Previous Hand</span>
              <button onClick={() => setShowLastTrick(false)} className="text-slate-400 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              {lastTrick.map((t, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <PlayingCard card={t.card} size="xs" />
                  <span className="text-[9px] text-slate-300">
                    {players[t.playerIndex]?.shortName?.slice(0, 6)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Opponents Row */}
        <div className="grid grid-cols-2 gap-3">
          {players.slice(1).map((opp, idx) => {
            const pIdx = idx + 1;
            const active = phase === "PLAYING" && turnIndex === pIdx && !resolving;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/50 border px-3 py-2 flex items-center justify-between gap-2 ${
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
                    <p className="truncate text-xs font-bold text-white flex items-center gap-1">
                      {opp.shortName}
                      {targets[pIdx] === 5 && <Crown className="h-3 w-3 text-amber-400" />}
                    </p>
                    <p className="text-[10px] text-amber-300">
                      Won {tricksWon[pIdx]} / Target {targets[pIdx]}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-black text-emerald-300">
                  {totalPoints[pIdx] >= 0 ? `+${totalPoints[pIdx]}` : totalPoints[pIdx]}
                </span>
              </div>
            );
          })}
        </div>

        {/* Center Arena */}
        <div className="flex-1 flex flex-col items-center justify-center min-h-[195px] gap-2.5">
          {exchangeNotice && phase === "PLAYING" && (
            <div className="rounded-xl bg-rose-950/90 border border-rose-400/50 px-4 py-1.5 text-[11px] font-bold text-rose-200 animate-deal">
              Card Exchange: {exchangeNotice}
            </div>
          )}

          {phase === "PICK_TRUMP" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/85 border-2 border-amber-400/60 p-4 text-center animate-deal">
              <h2 className="text-sm sm:text-base font-black text-amber-300">
                Choose Hukum (Trump Suit) — Round {round}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Inspect your first 5 cards below and select the Trump suit.
              </p>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {SUITS.map((suit) => {
                  const isRed = suit === "hearts" || suit === "diamonds";
                  return (
                    <button
                      key={suit}
                      onClick={() => handleUserPickTrump(suit)}
                      className="rounded-xl bg-white hover:bg-amber-100 py-3 flex flex-col items-center justify-center shadow-lg transition hover:scale-105"
                    >
                      <span className={`text-2xl ${isRed ? "text-rose-600" : "text-slate-950"}`}>
                        {SUIT_SYMBOLS[suit]}
                      </span>
                      <span className="text-[10px] font-black uppercase text-slate-800 mt-0.5">
                        {suit}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : phase === "EXCHANGE_PULL" && pullTargetOpp ? (
            <div className="w-full max-w-lg rounded-2xl bg-black/85 border-2 border-emerald-400 p-4 text-center animate-deal">
              <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-black uppercase">
                <Hand className="h-4 w-4" /> Bonus Card Pull ({userPullQueue.length} left)
              </div>
              <p className="text-xs text-slate-200 mt-1">
                You beat your target last round! Tap any face-down card from{" "}
                <strong className="text-amber-300">{pullTargetOpp.shortName}</strong> to pull it:
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                {Array.from({ length: Math.min(8, hands[userPullQueue[0]]?.length || 6) }).map(
                  (_, cIdx) => (
                    <PlayingCard
                      key={cIdx}
                      faceDown
                      size="xs"
                      onClick={() => handleUserPullFromOpp(cIdx)}
                      className="hover:-translate-y-2 transition ring-1 ring-emerald-400/50"
                    />
                  )
                )}
              </div>
            </div>
          ) : phase === "EXCHANGE_RETURN" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/85 border-2 border-amber-400 p-4 text-center animate-deal">
              <h2 className="text-sm font-black text-amber-300">
                Return 1 Card to {players[activeReturnTarget]?.shortName}
              </h2>
              <p className="text-xs text-slate-200 mt-1">
                Tap any low / unwanted card from your hand below to return it (Trump is{" "}
                {SUIT_SYMBOLS[trumpSuit]}).
              </p>
            </div>
          ) : phase === "SUMMARY" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/85 border-2 border-amber-400/60 p-4 text-center animate-deal">
              <h2 className="text-base font-black text-amber-300">Round {round} Results</h2>
              <div className="mt-3 space-y-1.5 text-xs text-left">
                {players.map((p, i) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                      p.isUser
                        ? "bg-amber-500/20 text-amber-200 font-bold"
                        : "bg-white/5 text-slate-200"
                    }`}
                  >
                    <span>
                      {p.name} ({tricksWon[i]}/{targets[i]} hands)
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
                onClick={() => startRound(round + 1, players, carryDeltas)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl gk-btn-primary px-6 py-2 text-xs sm:text-sm font-black text-white"
              >
                Start Round {round + 1} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2.5">
              <div className="rounded-full bg-black/60 border border-amber-400/50 px-4 py-1 text-xs font-black text-amber-300">
                Hukum (Trump): {SUIT_SYMBOLS[trumpSuit]} {trumpSuit.toUpperCase()}
              </div>
              <div className="grid grid-cols-3 items-center justify-items-center gap-4 min-h-[100px]">
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] text-slate-300">{players[1]?.shortName}</span>
                  {cardFor(1) ? (
                    <PlayingCard card={cardFor(1)} size="md" animate="animate-play" />
                  ) : (
                    <div className="w-14 h-20 rounded-lg border border-dashed border-white/15" />
                  )}
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] text-amber-300 font-bold">You</span>
                  {cardFor(0) ? (
                    <PlayingCard card={cardFor(0)} size="md" animate="animate-play" />
                  ) : (
                    <div className="w-14 h-20 rounded-lg border border-dashed border-amber-400/30" />
                  )}
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] text-slate-300">{players[2]?.shortName}</span>
                  {cardFor(2) ? (
                    <PlayingCard card={cardFor(2)} size="md" animate="animate-play" />
                  ) : (
                    <div className="w-14 h-20 rounded-lg border border-dashed border-white/15" />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Stats & Hand */}
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-xl bg-black/50 border border-white/10 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white flex items-center gap-1">
                {playerName}
                {targets[0] === 5 && <Crown className="h-3.5 w-3.5 text-amber-400" />}
              </span>
              {phase === "PLAYING" && turnIndex === 0 && !resolving && (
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
            <div className="flex items-center gap-3">
              {lastTrick.length === 3 && (
                <button
                  onClick={() => setShowLastTrick((v) => !v)}
                  className="sm:hidden text-[10px] font-bold text-sky-300 underline"
                >
                  Last Hand
                </button>
              )}
              <span className="text-amber-300 font-bold">
                Won {tricksWon[0]}/{targets[0]}
              </span>
              <span className="text-emerald-300 font-mono font-black">
                Net: {totalPoints[0] >= 0 ? `+${totalPoints[0]}` : totalPoints[0]}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-3 sm:-space-x-4 pt-1 pb-1 min-h-[92px]">
            {hands[0].map((card) => {
              const isReturnMode = phase === "EXCHANGE_RETURN";
              const valid = isReturnMode || (phase === "PLAYING" && legalIds.has(card.id));
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  playable={valid}
                  dimmed={phase === "PLAYING" && turnIndex === 0 && !valid}
                  className={isReturnMode ? "ring-2 ring-amber-400" : ""}
                  onClick={() => {
                    if (isReturnMode) handleUserReturnCard(card);
                    else if (valid) playCard(0, card);
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </GameShell>
  );
}
