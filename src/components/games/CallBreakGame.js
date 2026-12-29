"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Eye, X } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  sortHandBySuit,
  getLegalTrickCards,
  determineTrickWinner,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const TOTAL_ROUNDS = 5;
const TURN_SECONDS = 20;

function estimateSmartBid(hand) {
  let bid = 0;
  const spades = hand.filter((c) => c.suit === "spades");
  hand.forEach((c) => {
    if (c.value === 14) bid += 0.9;
    else if (c.value === 13) bid += 0.55;
    else if (c.suit === "spades" && c.value >= 10) bid += 0.7;
  });
  if (spades.length >= 4) bid += 0.8;
  return Math.max(1, Math.min(7, Math.round(bid)));
}

export default function CallBreakGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("BIDDING"); // BIDDING | PLAYING | ROUND_SUMMARY
  const [hands, setHands] = useState([[], [], [], []]);
  const [bids, setBids] = useState([null, null, null, null]);
  const [tricksWon, setTricksWon] = useState([0, 0, 0, 0]);
  const [roundHistory, setRoundHistory] = useState([]); // Array of 4-element round deltas
  const [totalScores, setTotalScores] = useState([0, 0, 0, 0]);
  const [trickCards, setTrickCards] = useState([]);
  const [lastTrick, setLastTrick] = useState([]);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [resolvingTrick, setResolvingTrick] = useState(false);
  const [statusText, setStatusText] = useState("Matching Call Break table...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((roundNum, starterIdx = 0) => {
    const deck = shuffleDeck(createDeck(roundNum * 19));
    const dealt = [
      sortHandBySuit(deck.slice(0, 13)),
      sortHandBySuit(deck.slice(13, 26)),
      sortHandBySuit(deck.slice(26, 39)),
      sortHandBySuit(deck.slice(39, 52)),
    ];
    setHands(dealt);
    setBids([
      null,
      estimateSmartBid(dealt[1]),
      estimateSmartBid(dealt[2]),
      estimateSmartBid(dealt[3]),
    ]);
    setTricksWon([0, 0, 0, 0]);
    setTrickCards([]);
    setLastTrick([]);
    setShowLastTrick(false);
    setRound(roundNum);
    setTurnIndex(starterIdx);
    setTurnTimer(TURN_SECONDS);
    setPhase("BIDDING");
    setResolvingTrick(false);
    setStatusText(`Round ${roundNum}/${TOTAL_ROUNDS}: Check your 13 cards & select your Bid (1-8)`);
    soundFX.cardDeal();
  }, []);

  const handleMatched = useCallback(
    (opps) => {
      deductCoins(game.entryCoins);
      const tablePlayers = [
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
      setPlayers(tablePlayers);
      setTotalScores([0, 0, 0, 0]);
      setRoundHistory([]);
      setResult(null);
      setMatching(false);
      dealRound(1, 0);
    },
    [deductCoins, game.entryCoins, playerName, dealRound]
  );

  const handleSelectBid = (val) => {
    soundFX.chipClick();
    setBids((prev) => [val, prev[1], prev[2], prev[3]]);
    setPhase("PLAYING");
    setTurnTimer(TURN_SECONDS);
    setStatusText(
      turnIndex === 0
        ? "Your turn to lead!"
        : `${players[turnIndex]?.shortName} leads the first trick...`
    );
  };

  const legalUserCards = useMemo(() => {
    if (phase !== "PLAYING" || turnIndex !== 0 || resolvingTrick) return [];
    return getLegalTrickCards({
      hand: hands[0],
      trickCards,
      trumpSuit: "spades",
      mustBeatHighest: true,
      spadesBroken: true,
    });
  }, [phase, turnIndex, resolvingTrick, hands, trickCards]);

  const legalUserIds = useMemo(
    () => new Set(legalUserCards.map((c) => c.id)),
    [legalUserCards]
  );

  const playCardForPlayer = useCallback((pIdx, card) => {
    soundFX.cardSnap();
    setHands((prev) =>
      prev.map((h, i) => (i === pIdx ? h.filter((c) => c.id !== card.id) : h))
    );
    setTrickCards((prev) => {
      const next = [...prev, { playerIndex: pIdx, card }];
      if (next.length === 4) {
        setResolvingTrick(true);
      } else {
        setTurnIndex((pIdx + 1) % 4);
        setTurnTimer(TURN_SECONDS);
      }
      return next;
    });
  }, []);

  // User turn timer (auto-play legal card so table never stalls)
  useEffect(() => {
    if (matching || result || phase !== "PLAYING" || resolvingTrick || turnIndex !== 0) {
      return;
    }
    const t = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1 && legalUserCards.length > 0) {
          playCardForPlayer(0, legalUserCards[0]);
          return TURN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [matching, result, phase, resolvingTrick, turnIndex, legalUserCards, playCardForPlayer]);

  // Resolve completed 4-card trick
  useEffect(() => {
    if (!resolvingTrick || trickCards.length !== 4) return;

    const winnerPlay = determineTrickWinner(trickCards, "spades");
    const winnerIdx = winnerPlay.playerIndex;
    setStatusText(`${players[winnerIdx]?.shortName || "Player"} won the trick!`);

    const timer = setTimeout(() => {
      const nextTricks = tricksWon.map((t, i) => (i === winnerIdx ? t + 1 : t));
      setLastTrick(trickCards);
      setTricksWon(nextTricks);
      setTrickCards([]);
      setResolvingTrick(false);

      if (hands[0].length === 0) {
        const roundDelta = nextTricks.map((won, i) => {
          const bid = bids[i] || 1;
          if (won >= bid) return Number((bid + (won - bid) * 0.1).toFixed(1));
          return -bid;
        });
        const nextTotals = totalScores.map((s, i) =>
          Number((s + roundDelta[i]).toFixed(1))
        );
        setRoundHistory((prev) => [...prev, roundDelta]);
        setTotalScores(nextTotals);

        if (round >= TOTAL_ROUNDS) {
          const ranked = players
            .map((p, i) => ({
              name: p.name,
              score: `${nextTotals[i]} pts`,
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
            title: userWon ? "Call Break Champion!" : `${ranked[0].name} Won`,
            subtitle: `5-Round Final Score: ${nextTotals[0]} points`,
            coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
            scoreboard: ranked,
          });
        } else {
          setPhase("ROUND_SUMMARY");
          setStatusText(`Round ${round} Complete! Check the 5-Round Scorecard.`);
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
    }, 820);

    return () => clearTimeout(timer);
  }, [
    resolvingTrick,
    trickCards,
    players,
    tricksWon,
    hands,
    bids,
    totalScores,
    round,
    game.entryCoins,
    game.prizeCoins,
    recordMatch,
  ]);

  // Opponents turn logic
  useEffect(() => {
    if (
      matching ||
      result ||
      phase !== "PLAYING" ||
      resolvingTrick ||
      turnIndex === 0
    ) {
      return;
    }

    const timer = setTimeout(() => {
      const legal = getLegalTrickCards({
        hand: hands[turnIndex],
        trickCards,
        trumpSuit: "spades",
        mustBeatHighest: true,
        spadesBroken: true,
      });
      if (!legal.length) return;

      let chosen = legal[0];
      if (trickCards.length === 0) {
        const highNonSpade = legal.filter((c) => c.suit !== "spades");
        chosen = (highNonSpade.length ? highNonSpade : legal).sort(
          (a, b) => b.value - a.value
        )[0];
      } else {
        const currentWin = determineTrickWinner(trickCards, "spades").card;
        const winners = legal.filter(
          (c) =>
            (c.suit === "spades" && currentWin.suit !== "spades") ||
            (c.suit === currentWin.suit && c.value > currentWin.value)
        );
        chosen = winners.length
          ? winners.sort((a, b) => a.value - b.value)[0]
          : legal.sort((a, b) => a.value - b.value)[0];
      }
      playCardForPlayer(turnIndex, chosen);
    }, 650);

    return () => clearTimeout(timer);
  }, [matching, result, phase, resolvingTrick, turnIndex, hands, trickCards, playCardForPlayer]);

  const cardOnTable = (pIdx) => trickCards.find((t) => t.playerIndex === pIdx)?.card;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`R${round}/${TOTAL_ROUNDS} • ♠ Trump`}
      result={result}
      onPlayAgain={() => setMatching(true)}
      headerExtra={
        lastTrick.length === 4 ? (
          <button
            onClick={() => setShowLastTrick((v) => !v)}
            className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-2.5 py-1.5 text-[10px] font-bold text-amber-300"
          >
            <Eye className="h-3.5 w-3.5" />
            Last Hand
          </button>
        ) : null
      }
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

      <div className="relative flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-4 gap-3">
        {/* Last Trick Quick Popup */}
        {showLastTrick && lastTrick.length === 4 && (
          <div className="absolute top-3 right-3 z-30 rounded-2xl bg-black/90 border border-amber-400/60 p-3 shadow-2xl animate-deal">
            <div className="flex items-center justify-between gap-4 mb-2">
              <span className="text-[11px] font-black text-amber-300">Previous Trick</span>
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

        {/* Opponents Top Row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {players.slice(1).map((p, idx) => {
            const pIdx = idx + 1;
            const active = phase === "PLAYING" && turnIndex === pIdx && !resolvingTrick;
            return (
              <div
                key={p.id}
                className={`rounded-2xl bg-black/50 border px-2.5 py-2 flex items-center justify-between gap-2 ${
                  active ? "border-amber-400 animate-turn-ring" : "border-white/10"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${p.avatarColor} flex items-center justify-center text-[11px] font-black text-white`}
                  >
                    {p.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{p.shortName}</p>
                    <p className="text-[10px] text-amber-300">
                      Won {tricksWon[pIdx]}/{bids[pIdx] ?? "-"}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-black text-emerald-300">
                  {totalScores[pIdx]}
                </span>
              </div>
            );
          })}
        </div>

        {/* Center Felt / Bidding / 5-Round Scorecard */}
        <div className="flex-1 flex items-center justify-center min-h-[195px]">
          {phase === "BIDDING" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/80 border-2 border-amber-400/60 p-4 text-center animate-deal">
              <h2 className="text-sm sm:text-base font-black text-amber-300">
                Call Your Tricks — Round {round}/{TOTAL_ROUNDS}
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Look at your Spades &amp; Aces below and pick your target hands.
              </p>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
                  <button
                    key={b}
                    onClick={() => handleSelectBid(b)}
                    className="rounded-xl gk-btn-primary py-2 text-base font-black text-white"
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          ) : phase === "ROUND_SUMMARY" ? (
            <div className="w-full max-w-lg rounded-2xl bg-black/85 border-2 border-amber-400/60 p-4 text-center animate-deal overflow-x-auto">
              <h2 className="text-base font-black text-amber-300 mb-2">
                Scorecard After Round {round}/{TOTAL_ROUNDS}
              </h2>
              <table className="w-full text-left text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-white/15 text-slate-400">
                    <th className="py-1.5">Player</th>
                    {roundHistory.map((_, rIdx) => (
                      <th key={rIdx} className="py-1.5 text-center">R{rIdx + 1}</th>
                    ))}
                    <th className="py-1.5 text-right text-amber-300">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p, i) => (
                    <tr
                      key={p.id}
                      className={`border-b border-white/5 ${
                        p.isUser ? "text-amber-200 font-bold" : "text-slate-200"
                      }`}
                    >
                      <td className="py-1.5 truncate max-w-[110px]">{p.shortName}</td>
                      {roundHistory.map((rh, rIdx) => (
                        <td
                          key={rIdx}
                          className={`py-1.5 text-center font-mono ${
                            rh[i] >= 0 ? "text-emerald-300" : "text-rose-400"
                          }`}
                        >
                          {rh[i]}
                        </td>
                      ))}
                      <td className="py-1.5 text-right font-mono font-black text-white">
                        {totalScores[i]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                onClick={() => dealRound(round + 1, round % 4)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl gk-btn-primary px-6 py-2 text-xs sm:text-sm font-black text-white"
              >
                Start Round {round + 1} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-2 w-64 h-48">
              <div className="col-start-2 row-start-1">
                {cardOnTable(2) && (
                  <PlayingCard card={cardOnTable(2)} size="sm" animate="animate-play" />
                )}
              </div>
              <div className="col-start-1 row-start-2">
                {cardOnTable(1) && (
                  <PlayingCard card={cardOnTable(1)} size="sm" animate="animate-play" />
                )}
              </div>
              <div className="col-start-2 row-start-2 flex flex-col items-center justify-center">
                <span className="text-2xl text-white/25 font-black leading-none">♠</span>
                <span className="text-[9px] text-amber-300/70 font-bold">TRUMP</span>
              </div>
              <div className="col-start-3 row-start-2">
                {cardOnTable(3) && (
                  <PlayingCard card={cardOnTable(3)} size="sm" animate="animate-play" />
                )}
              </div>
              <div className="col-start-2 row-start-3">
                {cardOnTable(0) && (
                  <PlayingCard card={cardOnTable(0)} size="sm" animate="animate-play" />
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Stats + Hand */}
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-xl bg-black/50 border border-white/10 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-black text-white">{playerName}</span>
              {phase === "PLAYING" && turnIndex === 0 && !resolvingTrick && (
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
              {lastTrick.length === 4 && (
                <button
                  onClick={() => setShowLastTrick((v) => !v)}
                  className="sm:hidden text-[10px] font-bold text-sky-300 underline"
                >
                  Last Hand
                </button>
              )}
              <span className="text-amber-300 font-bold">
                Won: {tricksWon[0]}/{bids[0] ?? "-"}
              </span>
              <span className="text-emerald-300 font-mono font-black">
                Total: {totalScores[0]}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-4 sm:-space-x-5 pt-1 pb-1 min-h-[92px]">
            {hands[0].map((card) => {
              const canPlay = phase === "PLAYING" && legalUserIds.has(card.id);
              const dim = phase === "PLAYING" && turnIndex === 0 && !canPlay;
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  playable={canPlay}
                  dimmed={dim}
                  onClick={() => canPlay && playCardForPlayer(0, card)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </GameShell>
  );
}
