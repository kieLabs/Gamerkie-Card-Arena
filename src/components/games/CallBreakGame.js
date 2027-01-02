"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Award, Clock, Eye, X } from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import HandRankingModal from "@/components/HandRankingModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  sortHandBySuit,
  getLegalTrickCards,
  determineTrickWinner,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const CALL_BREAK_MODES = [
  {
    id: "classic4",
    name: "4 Rounds Classic",
    tag: "4R • Popular",
    desc: "Standard 4-round Call Break with Spades trump & over-trump rules.",
    entryCoins: 200,
    prizeCoins: 720,
    opponents: 3,
    rounds: 4,
  },
  {
    id: "pro5",
    name: "5 Rounds Pro",
    tag: "5R • Pro",
    desc: "Full 5-round championship match with bigger coin prize pool.",
    entryCoins: 300,
    prizeCoins: 1080,
    opponents: 3,
    rounds: 5,
  },
  {
    id: "blitz1",
    name: "1 Round Blitz",
    tag: "1R • Instant",
    desc: "Single-round shootout! Bid sharp and dominate 13 tricks.",
    entryCoins: 100,
    prizeCoins: 360,
    opponents: 3,
    rounds: 1,
  },
];

const TURN_SECONDS = 20;

function estimateSmartBid(hand) {
  let bid = 0;
  const spades = hand.filter((c) => c.suit === "spades");
  hand.forEach((c) => {
    if (c.value === 14) bid += 0.92;
    else if (c.value === 13) bid += 0.55;
    else if (c.suit === "spades" && c.value >= 10) bid += 0.72;
  });
  if (spades.length >= 4) bid += 0.85;
  return Math.max(1, Math.min(8, Math.round(bid)));
}

export default function CallBreakGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [showHandRanks, setShowHandRanks] = useState(false);
  const [activeMode, setActiveMode] = useState(CALL_BREAK_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [roundStarter, setRoundStarter] = useState(0);
  const [phase, setPhase] = useState("BIDDING");

  const [hands, setHands] = useState([[], [], [], []]);
  const [bids, setBids] = useState([null, null, null, null]);
  const [biddingIdx, setBiddingIdx] = useState(0);
  const [tricksWon, setTricksWon] = useState([0, 0, 0, 0]);
  const [totalTricksWon, setTotalTricksWon] = useState([0, 0, 0, 0]);
  const [roundHistory, setRoundHistory] = useState([]);
  const [totalScores, setTotalScores] = useState([0, 0, 0, 0]);

  const [trickCards, setTrickCards] = useState([]);
  const [lastTrick, setLastTrick] = useState([]);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [resolvingTrick, setResolvingTrick] = useState(false);
  const [statusText, setStatusText] = useState("Choose a Call Break mode...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((roundNum, starterIdx, modeObj, tablePlayers) => {
    const deck = shuffleDeck(createDeck(roundNum * 29));
    const dealt = [
      sortHandBySuit(deck.slice(0, 13)),
      sortHandBySuit(deck.slice(13, 26)),
      sortHandBySuit(deck.slice(26, 39)),
      sortHandBySuit(deck.slice(39, 52)),
    ];
    setHands(dealt);
    setBids([null, null, null, null]);
    setTricksWon([0, 0, 0, 0]);
    setTrickCards([]);
    setLastTrick([]);
    setShowLastTrick(false);
    setRound(roundNum);
    setRoundStarter(starterIdx);
    setBiddingIdx(starterIdx);
    setTurnIndex(starterIdx);
    setTurnTimer(TURN_SECONDS);
    setPhase("BIDDING");
    setResolvingTrick(false);
    setStatusText(
      starterIdx === 0
        ? `Round ${roundNum}/${modeObj.rounds}: Your turn to call your Bid (1-8)`
        : `Round ${roundNum}/${modeObj.rounds}: ${tablePlayers[starterIdx]?.shortName} is calling bid...`
    );
    soundFX.cardDeal();
  }, []);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      const tablePlayers = [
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
      setPlayers(tablePlayers);
      setTotalScores([0, 0, 0, 0]);
      setTotalTricksWon([0, 0, 0, 0]);
      setRoundHistory([]);
      setResult(null);
      setSetupOpen(false);
      dealRound(1, 0, mode, tablePlayers);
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

  const submitBid = useCallback(
    (pIdx, val) => {
      soundFX.chipClick();
      const nextBids = bids.map((b, i) => (i === pIdx ? val : b));
      setBids(nextBids);

      const allDone = nextBids.every((b) => b !== null);
      if (allDone) {
        setPhase("PLAYING");
        setTurnIndex(roundStarter);
        setTurnTimer(TURN_SECONDS);
        if (roundStarter === 0) {
          soundFX.turnAlert();
          setStatusText("All bids locked! Your turn to lead.");
        } else {
          setStatusText(
            `All bids locked! ${players[roundStarter]?.shortName} leads first...`
          );
        }
      } else {
        const nextBidder = (pIdx + 1) % 4;
        setBiddingIdx(nextBidder);
        setTurnTimer(TURN_SECONDS);
        if (nextBidder === 0) {
          soundFX.turnAlert();
          setStatusText("Your turn to call your Bid (1-8)!");
        } else {
          setStatusText(`${players[nextBidder]?.shortName} is calling bid...`);
        }
      }
    },
    [bids, roundStarter, players]
  );

  useEffect(() => {
    if (setupOpen || result || phase !== "BIDDING" || biddingIdx === 0) return;
    if (bids[biddingIdx] !== null) return;

    const t = setTimeout(() => {
      const smartVal = estimateSmartBid(hands[biddingIdx] || []);
      submitBid(biddingIdx, smartVal);
    }, 520);
    return () => clearTimeout(t);
  }, [setupOpen, result, phase, biddingIdx, bids, hands, submitBid]);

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

  const currentTrickLeader = useMemo(() => {
    if (!trickCards.length) return null;
    return determineTrickWinner(trickCards, "spades");
  }, [trickCards]);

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

  const isUserClockActive =
    !setupOpen &&
    !result &&
    !resolvingTrick &&
    ((phase === "BIDDING" && biddingIdx === 0 && bids[0] === null) ||
      (phase === "PLAYING" && turnIndex === 0));

  useEffect(() => {
    if (!isUserClockActive) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClockActive]);

  useEffect(() => {
    if (!isUserClockActive || turnTimer > 0) return;
    if (phase === "BIDDING" && biddingIdx === 0) {
      submitBid(0, estimateSmartBid(hands[0] || []));
    } else if (
      phase === "PLAYING" &&
      turnIndex === 0 &&
      legalUserCards.length > 0
    ) {
      playCardForPlayer(0, legalUserCards[0]);
    }
  }, [
    isUserClockActive,
    turnTimer,
    phase,
    biddingIdx,
    turnIndex,
    hands,
    legalUserCards,
    submitBid,
    playCardForPlayer,
  ]);

  useEffect(() => {
    if (!resolvingTrick || trickCards.length !== 4) return;

    const winnerPlay = determineTrickWinner(trickCards, "spades");
    const winnerIdx = winnerPlay.playerIndex;
    setStatusText(`${players[winnerIdx]?.shortName} won the trick!`);

    const timer = setTimeout(() => {
      const nextTricks = tricksWon.map((t, i) => (i === winnerIdx ? t + 1 : t));
      const nextAllTricks = totalTricksWon.map((t, i) =>
        i === winnerIdx ? t + 1 : t
      );
      setLastTrick(trickCards);
      setTricksWon(nextTricks);
      setTotalTricksWon(nextAllTricks);
      setTrickCards([]);
      setResolvingTrick(false);

      if (hands[0].length === 0) {
        const roundDelta = nextTricks.map((won, i) => {
          const bid = bids[i] || 1;
          if (won >= bid) return Number((bid + (won - bid) * 0.1).toFixed(1));
          return -bid;
        });
        const nextHistory = [...roundHistory, roundDelta];
        const nextTotals = totalScores.map((s, i) =>
          Number((s + roundDelta[i]).toFixed(1))
        );
        setRoundHistory(nextHistory);
        setTotalScores(nextTotals);

        if (round >= activeMode.rounds) {
          const ranked = players
            .map((p, i) => ({
              name: p.name,
              score: `${nextTotals[i]} pts (${nextAllTricks[i]}T)`,
              rawScore: nextTotals[i],
              rawTricks: nextAllTricks[i],
              bestRound: Math.max(...nextHistory.map((r) => r[i])),
              isUser: p.isUser,
            }))
            .sort(
              (a, b) =>
                b.rawScore - a.rawScore ||
                b.rawTricks - a.rawTricks ||
                b.bestRound - a.bestRound
            );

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
            title: userWon ? "Call Break Champion!" : `${ranked[0].name} Won`,
            subtitle: `${activeMode.name} Final Score: ${nextTotals[0]} pts`,
            coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
            scoreboard: ranked,
          });
        } else {
          setPhase("ROUND_SUMMARY");
          setStatusText(`Round ${round}/${activeMode.rounds} Complete!`);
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
    }, 780);

    return () => clearTimeout(timer);
  }, [
    resolvingTrick,
    trickCards,
    players,
    tricksWon,
    totalTricksWon,
    hands,
    bids,
    roundHistory,
    totalScores,
    round,
    activeMode,
    recordMatch,
  ]);

  useEffect(() => {
    if (
      setupOpen ||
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
    }, 620);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    phase,
    resolvingTrick,
    turnIndex,
    hands,
    trickCards,
    playCardForPlayer,
  ]);

  const cardOnTable = (pIdx) =>
    trickCards.find((t) => t.playerIndex === pIdx)?.card;

  const renderOppSeat = (opp, pIdx, align) => {
    if (!opp) return null;
    const bidVal = bids[pIdx];
    return (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={
          (phase === "BIDDING" && biddingIdx === pIdx) ||
          (phase === "PLAYING" && turnIndex === pIdx && !resolvingTrick)
        }
        subtitle={`Bid: ${bidVal ?? "..."} • Won: ${tricksWon[pIdx]}`}
        badgeText={
          bidVal !== null
            ? `BID ${bidVal} • TOT ${totalScores[pIdx]}`
            : "BIDDING..."
        }
        badgeTone={bidVal !== null ? "amber" : "sky"}
      />
    );
  };

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`R${round}/${activeMode.rounds} • ♠ Trump`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
      headerExtra={
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              soundFX.chipClick();
              setShowHandRanks(true);
            }}
            title="Winning Cards Hand Ranking"
            className="h-7 px-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/50 text-amber-200 inline-flex items-center gap-1 text-[9px] font-black transition"
          >
            <Award className="h-3 w-3 text-amber-300" />
            <span className="hidden sm:inline">Hand Ranking</span>
          </button>

          {lastTrick.length === 4 && (
            <button
              onClick={() => setShowLastTrick((v) => !v)}
              className="h-7 px-2 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[9px] font-bold text-amber-300"
            >
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Last Hand</span>
            </button>
          )}
        </div>
      }
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={CALL_BREAK_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <HandRankingModal
        open={showHandRanks}
        onClose={() => setShowHandRanks(false)}
        showCallBreakTab
      />

      {showLastTrick && lastTrick.length === 4 && (
        <div className="fixed top-11 right-3 z-40 rounded-xl bg-black/95 border border-amber-400/60 p-2.5 shadow-2xl animate-deal">
          <div className="flex items-center justify-between gap-4 mb-1.5">
            <span className="text-[10px] font-black text-amber-300">
              Previous Trick
            </span>
            <button
              onClick={() => setShowLastTrick(false)}
              className="text-slate-400 hover:text-white"
            >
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
        topSeat={renderOppSeat(players[2], 2, "center")}
        leftSeat={renderOppSeat(players[1], 1, "left")}
        rightSeat={renderOppSeat(players[3], 3, "right")}
        center={
          phase === "BIDDING" ? (
            biddingIdx === 0 && bids[0] === null ? (
              <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-black/85 border border-amber-400/70 p-2.5 sm:p-3 text-center animate-deal">
                <p className="text-[11px] sm:text-xs font-black text-amber-300">
                  Call Your Bid — Round {round}/{activeMode.rounds}
                </p>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
                    <button
                      key={b}
                      onClick={() => submitBid(0, b)}
                      className="rounded-lg gk-btn-primary py-1.5 text-xs sm:text-sm font-black text-white"
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-full bg-black/75 border border-amber-400/50 px-4 py-1.5 text-xs font-bold text-amber-200 animate-pulse">
                {players[biddingIdx]?.shortName} is calling bid...
              </div>
            )
          ) : phase === "ROUND_SUMMARY" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/88 border border-amber-400/60 p-2.5 sm:p-3.5 text-center animate-deal">
              <h2 className="text-xs sm:text-sm font-black text-amber-300 mb-1.5">
                Scorecard — Round {round}/{activeMode.rounds}
              </h2>
              <table className="w-full text-left text-[10px] border-collapse">
                <thead>
                  <tr className="border-b border-white/15 text-slate-400">
                    <th className="py-1">Player</th>
                    {roundHistory.map((_, rIdx) => (
                      <th key={rIdx} className="py-1 text-center">
                        R{rIdx + 1}
                      </th>
                    ))}
                    <th className="py-1 text-right text-amber-300">Tot</th>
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
                      <td className="py-1 truncate max-w-[90px]">
                        {p.shortName}
                      </td>
                      {roundHistory.map((rh, rIdx) => (
                        <td
                          key={rIdx}
                          className={`py-1 text-center font-mono ${
                            rh[i] >= 0 ? "text-emerald-300" : "text-rose-400"
                          }`}
                        >
                          {rh[i]}
                        </td>
                      ))}
                      <td className="py-1 text-right font-mono font-black text-white">
                        {totalScores[i]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                onClick={() =>
                  dealRound(round + 1, round % 4, activeMode, players)
                }
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-1.5 text-xs font-black text-white"
              >
                Start Round {round + 1} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-1 w-44 sm:w-56">
              <div className="col-start-2 row-start-1 min-h-[44px] flex items-center">
                {cardOnTable(2) && (
                  <PlayingCard
                    card={cardOnTable(2)}
                    size="sm"
                    highlight={currentTrickLeader?.playerIndex === 2}
                    animate="animate-play"
                  />
                )}
              </div>
              <div className="col-start-1 row-start-2 min-h-[44px] flex items-center">
                {cardOnTable(1) && (
                  <PlayingCard
                    card={cardOnTable(1)}
                    size="sm"
                    highlight={currentTrickLeader?.playerIndex === 1}
                    animate="animate-play"
                  />
                )}
              </div>
              <div className="col-start-2 row-start-2 flex flex-col items-center justify-center">
                <span className="text-xl sm:text-2xl text-white/25 font-black leading-none">
                  ♠
                </span>
                <span className="text-[7px] sm:text-[8px] text-amber-300/75 font-bold">
                  TRUMP
                </span>
              </div>
              <div className="col-start-3 row-start-2 min-h-[44px] flex items-center">
                {cardOnTable(3) && (
                  <PlayingCard
                    card={cardOnTable(3)}
                    size="sm"
                    highlight={currentTrickLeader?.playerIndex === 3}
                    animate="animate-play"
                  />
                )}
              </div>
              <div className="col-start-2 row-start-3 min-h-[44px] flex items-center">
                {cardOnTable(0) && (
                  <PlayingCard
                    card={cardOnTable(0)}
                    size="sm"
                    highlight={currentTrickLeader?.playerIndex === 0}
                    animate="animate-play"
                  />
                )}
              </div>
            </div>
          )
        }
        bottomDock={
          <div className="rounded-2xl bg-black/65 border border-white/10 px-2 py-1 flex flex-col">
            <div className="flex items-center justify-between text-[10px] sm:text-xs px-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">{playerName}</span>
                <span className="rounded-full bg-amber-400/20 border border-amber-400/50 px-2 py-[1px] text-[9px] font-black text-amber-300">
                  BID: {bids[0] ?? "-"}
                </span>
                {isUserClockActive && (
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
                  Won: {tricksWon[0]}/{bids[0] ?? "-"}
                </span>
                <span className="text-emerald-300 font-mono font-black">
                  Tot: {totalScores[0]}
                </span>
              </div>
            </div>

            <div className="gk-hand-row">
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
        }
      />
    </GameShell>
  );
}
