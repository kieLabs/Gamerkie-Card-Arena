"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Crown } from "lucide-react";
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
// Rotating targets per round: [User, Opp1, Opp2]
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

export default function Game325({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("PICK_TRUMP"); // PICK_TRUMP | PLAYING | SUMMARY
  const [pendingDeck, setPendingDeck] = useState([]);
  const [hands, setHands] = useState([[], [], []]);
  const [trumpSuit, setTrumpSuit] = useState("spades");
  const [targets, setTargets] = useState([5, 3, 2]);
  const [tricksWon, setTricksWon] = useState([0, 0, 0]);
  const [totalPoints, setTotalPoints] = useState([0, 0, 0]);
  const [trickCards, setTrickCards] = useState([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [resolving, setResolving] = useState(false);
  const [statusText, setStatusText] = useState("Matching 3-2-5 table...");
  const [result, setResult] = useState(null);

  const startRound = useCallback((rNum, tablePlayers) => {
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
    setTricksWon([0, 0, 0]);
    setTrickCards([]);
    setResolving(false);
    soundFX.cardDeal();

    if (callerIdx === 0) {
      // User has target 5 -> inspect first 5 cards & pick Trump
      setHands(firstFive);
      setPendingDeck(remainingFifteen);
      setPhase("PICK_TRUMP");
      setTurnIndex(0);
      setStatusText(`Round ${rNum}/3: Your target is 5 hands — Pick the Trump (Hukum) suit!`);
    } else {
      // Opponent has target 5 -> picks strongest suit and deals full 10 cards
      const chosenTrump = pickBestTrumpFromFive(firstFive[callerIdx]);
      const fullHands = [
        sortHandBySuit([...firstFive[0], ...remainingFifteen.slice(0, 5)]),
        sortHandBySuit([...firstFive[1], ...remainingFifteen.slice(5, 10)]),
        sortHandBySuit([...firstFive[2], ...remainingFifteen.slice(10, 15)]),
      ];
      setTrumpSuit(chosenTrump);
      setHands(fullHands);
      setPendingDeck([]);
      setPhase("PLAYING");
      setTurnIndex(callerIdx);
      setStatusText(
        `${tablePlayers[callerIdx]?.shortName} (Target 5) chose ${SUIT_SYMBOLS[chosenTrump]} ${chosenTrump.toUpperCase()} as Trump!`
      );
    }
  }, []);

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
      startRound(1, list);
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
    setHands(fullHands);
    setPendingDeck([]);
    setPhase("PLAYING");
    setTurnIndex(0);
    setStatusText(`Trump is ${SUIT_SYMBOLS[suit]} ${suit.toUpperCase()} — Your turn to lead!`);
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
    setHands((prev) =>
      prev.map((h, i) => (i === pIdx ? h.filter((c) => c.id !== card.id) : h))
    );
    setTrickCards((prev) => {
      const next = [...prev, { playerIndex: pIdx, card }];
      if (next.length === 3) setResolving(true);
      else setTurnIndex((pIdx + 1) % 3);
      return next;
    });
  }, []);

  // Resolve 3-card trick
  useEffect(() => {
    if (!resolving || trickCards.length !== 3) return;

    const winnerIdx = determineTrickWinner(trickCards, trumpSuit).playerIndex;
    setStatusText(`${players[winnerIdx]?.shortName} won the hand!`);

    const timer = setTimeout(() => {
      const nextTricks = tricksWon.map((t, i) => (i === winnerIdx ? t + 1 : t));
      setTricksWon(nextTricks);
      setTrickCards([]);
      setResolving(false);

      if (hands[0].length === 0) {
        // Round Complete -> Calculate (+/-) relative to 5-3-2 target
        const roundDelta = nextTricks.map((won, i) => won - targets[i]);
        const nextTotals = totalPoints.map((pts, i) => pts + roundDelta[i]);
        setTotalPoints(nextTotals);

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
          setStatusText(`Round ${round} complete! Targets rotate next round.`);
        }
      } else {
        setTurnIndex(winnerIdx);
        if (winnerIdx === 0) {
          soundFX.turnAlert();
          setStatusText("Your turn to lead!");
        } else {
          setStatusText(`${players[winnerIdx]?.shortName}'s turn...`);
        }
      }
    }, 820);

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

  // Opponents turn loop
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
    }, 720);

    return () => clearTimeout(timer);
  }, [matching, result, phase, resolving, turnIndex, hands, trickCards, trumpSuit, playCard]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Round ${round}/3 • Trump ${SUIT_SYMBOLS[trumpSuit]}`}
      result={result}
      onPlayAgain={() => setMatching(true)}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-3 sm:p-5 gap-3">
        {/* Opponents Row */}
        <div className="grid grid-cols-2 gap-3">
          {players.slice(1).map((opp, idx) => {
            const pIdx = idx + 1;
            const active = phase === "PLAYING" && turnIndex === pIdx && !resolving;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/45 border px-3 py-2 flex items-center justify-between gap-2 ${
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
                      Hands: {tricksWon[pIdx]} / Target {targets[pIdx]}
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
        <div className="flex-1 flex items-center justify-center min-h-[200px]">
          {phase === "PICK_TRUMP" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/80 border border-amber-400/50 p-5 text-center animate-deal">
              <h2 className="text-base font-black text-white">
                Choose Hukum (Trump Suit)
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Inspect your first 5 cards below and declare the Trump suit for Round {round}.
              </p>
              <div className="mt-4 grid grid-cols-4 gap-2">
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
          ) : phase === "SUMMARY" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/80 border border-amber-400/50 p-5 text-center animate-deal">
              <h2 className="text-lg font-black text-amber-300">Round {round} Results</h2>
              <div className="mt-3 space-y-1.5 text-xs text-left">
                {players.map((p, i) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                      p.isUser ? "bg-amber-500/20 text-amber-200 font-bold" : "bg-white/5 text-slate-200"
                    }`}
                  >
                    <span>
                      {p.name} (Won {tricksWon[i]} / {targets[i]})
                    </span>
                    <span className="font-mono font-black">
                      Net: {totalPoints[i] >= 0 ? `+${totalPoints[i]}` : totalPoints[i]}
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => startRound(round + 1, players)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl gk-btn-primary px-6 py-2.5 text-sm font-black text-white"
              >
                Start Round {round + 1} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-full bg-black/55 border border-amber-400/40 px-4 py-1 text-xs font-black text-amber-300">
                Active Trump: {SUIT_SYMBOLS[trumpSuit]} {trumpSuit.toUpperCase()}
              </div>
              <div className="grid grid-cols-3 items-center justify-items-center gap-4 min-h-[104px]">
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
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-xl bg-black/45 border border-white/10 px-3.5 py-2 text-xs">
            <span className="font-bold text-white flex items-center gap-1.5">
              {playerName}
              {targets[0] === 5 && <Crown className="h-3.5 w-3.5 text-amber-400" />}
            </span>
            <div className="flex items-center gap-4">
              <span className="text-amber-300 font-bold">
                Hands: {tricksWon[0]} / Target {targets[0]}
              </span>
              <span className="text-emerald-300 font-mono font-black">
                Net: {totalPoints[0] >= 0 ? `+${totalPoints[0]}` : totalPoints[0]}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-3 sm:-space-x-4 pt-1 pb-1 min-h-[96px]">
            {hands[0].map((card) => {
              const valid = phase === "PLAYING" && legalIds.has(card.id);
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  playable={valid}
                  dimmed={phase === "PLAYING" && turnIndex === 0 && !valid}
                  onClick={() => valid && playCard(0, card)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </GameShell>
  );
}
