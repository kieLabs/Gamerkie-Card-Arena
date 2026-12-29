"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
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
  const [totalScores, setTotalScores] = useState([0, 0, 0, 0]);
  const [trickCards, setTrickCards] = useState([]); // [{ playerIndex, card }]
  const [turnIndex, setTurnIndex] = useState(0);
  const [resolvingTrick, setResolvingTrick] = useState(false);
  const [statusText, setStatusText] = useState("Matching Call Break table...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((roundNum, starterIdx = 0) => {
    const deck = shuffleDeck(createDeck(roundNum));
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
    setRound(roundNum);
    setTurnIndex(starterIdx);
    setPhase("BIDDING");
    setResolvingTrick(false);
    setStatusText(`Round ${roundNum}/${TOTAL_ROUNDS}: Choose your bid (1 to 8 tricks)`);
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
    setStatusText(turnIndex === 0 ? "Your turn to lead a card" : `${players[turnIndex]?.name} is leading...`);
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
      }
      return next;
    });
  }, []);

  // Resolve completed 4-card trick
  useEffect(() => {
    if (!resolvingTrick || trickCards.length !== 4) return;

    const winnerPlay = determineTrickWinner(trickCards, "spades");
    const winnerIdx = winnerPlay.playerIndex;
    setStatusText(`${players[winnerIdx]?.shortName || "Player"} won the trick!`);

    const timer = setTimeout(() => {
      const nextTricks = tricksWon.map((t, i) => (i === winnerIdx ? t + 1 : t));
      setTricksWon(nextTricks);
      setTrickCards([]);
      setResolvingTrick(false);

      const cardsLeft = hands[0].length;
      if (cardsLeft === 0) {
        // Compute Round Scores
        const roundDelta = nextTricks.map((won, i) => {
          const bid = bids[i] || 1;
          if (won >= bid) return Number((bid + (won - bid) * 0.1).toFixed(1));
          return -bid;
        });
        const nextTotals = totalScores.map((s, i) =>
          Number((s + roundDelta[i]).toFixed(1))
        );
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
            subtitle: `Final 5-Round Score: ${nextTotals[0]} points`,
            coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
            scoreboard: ranked,
          });
        } else {
          setPhase("ROUND_SUMMARY");
          setStatusText(`Round ${round} complete! Ready for Round ${round + 1}.`);
        }
      } else {
        setTurnIndex(winnerIdx);
        setStatusText(
          winnerIdx === 0
            ? "Your turn to lead!"
            : `${players[winnerIdx]?.shortName}'s turn...`
        );
        if (winnerIdx === 0) soundFX.turnAlert();
      }
    }, 850);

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

  // Opponents turn loop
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
      const hand = hands[turnIndex];
      const legal = getLegalTrickCards({
        hand,
        trickCards,
        trumpSuit: "spades",
        mustBeatHighest: true,
        spadesBroken: true,
      });
      if (legal.length === 0) return;

      // Smart tactical pick: win cheaply if possible, else shed lowest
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
        if (winners.length > 0) {
          chosen = winners.sort((a, b) => a.value - b.value)[0];
        } else {
          chosen = legal.sort((a, b) => a.value - b.value)[0];
        }
      }
      playCardForPlayer(turnIndex, chosen);
    }, 680);

    return () => clearTimeout(timer);
  }, [matching, result, phase, resolvingTrick, turnIndex, hands, trickCards, playCardForPlayer]);

  const cardOnTable = (pIdx) => trickCards.find((t) => t.playerIndex === pIdx)?.card;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Round ${round}/${TOTAL_ROUNDS} • ♠ Trump`}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-3 sm:p-5 gap-3">
        {/* Opponents Top Row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {players.slice(1).map((p, idx) => {
            const pIdx = idx + 1;
            const active = phase === "PLAYING" && turnIndex === pIdx && !resolvingTrick;
            return (
              <div
                key={p.id}
                className={`rounded-2xl bg-black/45 border px-2.5 py-2 flex items-center justify-between gap-2 ${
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

        {/* Center Trick Felt / Bidding Box */}
        <div className="flex-1 flex items-center justify-center min-h-[200px]">
          {phase === "BIDDING" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/75 border border-amber-400/50 p-5 text-center animate-deal">
              <h2 className="text-base font-black text-white">
                Call Your Tricks (Round {round})
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Inspect your hand below and pick how many hands you can win.
              </p>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
                  <button
                    key={b}
                    onClick={() => handleSelectBid(b)}
                    className="rounded-xl gk-btn-primary py-2.5 text-base font-black text-white"
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          ) : phase === "ROUND_SUMMARY" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/80 border border-amber-400/50 p-5 text-center animate-deal">
              <h2 className="text-lg font-black text-amber-300">
                Round {round} Standings
              </h2>
              <div className="mt-3 space-y-1.5 text-left text-xs">
                {players.map((p, i) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                      p.isUser ? "bg-amber-500/20 text-amber-200 font-bold" : "bg-white/5 text-slate-200"
                    }`}
                  >
                    <span>
                      {p.name} (Won {tricksWon[i]}/{bids[i]})
                    </span>
                    <span className="font-mono font-black">{totalScores[i]} pts</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => dealRound(round + 1, round % 4)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl gk-btn-primary px-6 py-2.5 text-sm font-black text-white"
              >
                Start Round {round + 1}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-2 w-64 h-52">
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
              <div className="col-start-2 row-start-2 flex items-center justify-center">
                <span className="text-2xl text-white/20 font-black">♠</span>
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
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-xl bg-black/45 border border-white/10 px-3.5 py-2 text-xs">
            <span className="font-bold text-white">{playerName} (You)</span>
            <div className="flex items-center gap-4">
              <span className="text-amber-300 font-bold">
                Tricks: {tricksWon[0]} / {bids[0] ?? "-"}
              </span>
              <span className="text-emerald-300 font-mono font-black">
                Total: {totalScores[0]}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-4 sm:-space-x-5 pt-2 pb-1 min-h-[96px]">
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
