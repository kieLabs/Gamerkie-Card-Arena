"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Eye, Users, X } from "lucide-react";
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

const TARGET_SCORE = 250;
const TURN_SECONDS = 20;

function estimateSpadesBid(hand) {
  let bid = 0;
  const spades = hand.filter((c) => c.suit === "spades");
  hand.forEach((c) => {
    if (c.value === 14) bid += 0.9;
    else if (c.value === 13) bid += 0.55;
    else if (c.suit === "spades" && c.value >= 11) bid += 0.7;
  });
  if (spades.length >= 4) bid += 0.75;
  const rounded = Math.round(bid);
  if (rounded === 0 && spades.length <= 2 && !hand.some((c) => c.value >= 13)) {
    return 0;
  }
  return Math.max(1, Math.min(7, rounded));
}

export default function SpadesGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]); // 0 & 2 = Your Team, 1 & 3 = Opponents
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("BIDDING"); // BIDDING | PLAYING | SUMMARY
  const [cardsRevealed, setCardsRevealed] = useState(false); // For Blind Nil option
  const [userBlindNil, setUserBlindNil] = useState(false);

  const [hands, setHands] = useState([[], [], [], []]);
  const [bids, setBids] = useState([null, null, null, null]);
  const [tricksWon, setTricksWon] = useState([0, 0, 0, 0]);
  const [teamScores, setTeamScores] = useState({
    us: 0,
    them: 0,
    usBags: 0,
    themBags: 0,
  });
  const [spadesBroken, setSpadesBroken] = useState(false);
  const [trickCards, setTrickCards] = useState([]);
  const [lastTrick, setLastTrick] = useState([]);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [resolving, setResolving] = useState(false);
  const [roundNote, setRoundNote] = useState("");
  const [statusText, setStatusText] = useState("Matching 2v2 Spades table...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((rNum, starter = 0) => {
    const deck = shuffleDeck(createDeck(rNum * 23));
    const dealt = [
      sortHandBySuit(deck.slice(0, 13)),
      sortHandBySuit(deck.slice(13, 26)),
      sortHandBySuit(deck.slice(26, 39)),
      sortHandBySuit(deck.slice(39, 52)),
    ];
    setHands(dealt);
    setBids([
      null,
      estimateSpadesBid(dealt[1]),
      estimateSpadesBid(dealt[2]),
      estimateSpadesBid(dealt[3]),
    ]);
    setTricksWon([0, 0, 0, 0]);
    setTrickCards([]);
    setLastTrick([]);
    setShowLastTrick(false);
    setSpadesBroken(false);
    setCardsRevealed(false);
    setUserBlindNil(false);
    setRound(rNum);
    setTurnIndex(starter);
    setTurnTimer(TURN_SECONDS);
    setPhase("BIDDING");
    setResolving(false);
    setRoundNote("");
    setStatusText(`Round ${rNum}: Call Blind Nil (±200) or See Cards to Bid!`);
    soundFX.cardDeal();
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
        { ...opps[1], isPartner: true },
        opps[2],
      ];
      setPlayers(list);
      setTeamScores({ us: 0, them: 0, usBags: 0, themBags: 0 });
      setResult(null);
      setMatching(false);
      dealRound(1, 0);
    },
    [deductCoins, game.entryCoins, playerName, dealRound]
  );

  const handlePickBid = (val, isBlindNil = false) => {
    soundFX.chipClick();
    setCardsRevealed(true);
    setUserBlindNil(isBlindNil);
    setBids((prev) => [val, prev[1], prev[2], prev[3]]);
    setPhase("PLAYING");
    setTurnTimer(TURN_SECONDS);
    setStatusText(
      turnIndex === 0
        ? "Your turn to lead (Spades stay locked until broken)"
        : `${players[turnIndex]?.shortName} leads the first trick...`
    );
  };

  const legalCards = useMemo(() => {
    if (phase !== "PLAYING" || turnIndex !== 0 || resolving) return [];
    return getLegalTrickCards({
      hand: hands[0],
      trickCards,
      trumpSuit: "spades",
      mustBeatHighest: false,
      spadesBroken,
    });
  }, [phase, turnIndex, resolving, hands, trickCards, spadesBroken]);

  const legalIds = useMemo(() => new Set(legalCards.map((c) => c.id)), [legalCards]);

  const playCard = useCallback((pIdx, card) => {
    soundFX.cardSnap();
    if (card.suit === "spades") setSpadesBroken(true);
    setHands((prev) =>
      prev.map((h, i) => (i === pIdx ? h.filter((c) => c.id !== card.id) : h))
    );
    setTrickCards((prev) => {
      const next = [...prev, { playerIndex: pIdx, card }];
      if (next.length === 4) {
        setResolving(true);
      } else {
        setTurnIndex((pIdx + 1) % 4);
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

  const scoreTeam = (indices, bArr, wArr, prevScore, prevBags, blindNilIdx = -1) => {
    let delta = 0;
    let contractBid = 0;
    let contractWon = 0;

    indices.forEach((idx) => {
      if (bArr[idx] === 0) {
        const bonus = idx === blindNilIdx ? 200 : 100;
        delta += wArr[idx] === 0 ? bonus : -bonus;
      } else {
        contractBid += bArr[idx];
        contractWon += wArr[idx];
      }
    });

    let bags = prevBags;
    let bagPenalty = false;
    if (contractBid > 0) {
      if (contractWon >= contractBid) {
        const over = contractWon - contractBid;
        delta += contractBid * 10 + over;
        bags += over;
        if (bags >= 10) {
          delta -= 100;
          bags -= 10;
          bagPenalty = true;
        }
      } else {
        delta -= contractBid * 10;
      }
    }

    return { score: prevScore + delta, delta, bags, bagPenalty };
  };

  // Resolve 4-card trick
  useEffect(() => {
    if (!resolving || trickCards.length !== 4) return;

    const winnerIdx = determineTrickWinner(trickCards, "spades").playerIndex;
    setStatusText(`${players[winnerIdx]?.shortName} won the trick!`);

    const timer = setTimeout(() => {
      const nextTricks = tricksWon.map((t, i) => (i === winnerIdx ? t + 1 : t));
      setLastTrick(trickCards);
      setTricksWon(nextTricks);
      setTrickCards([]);
      setResolving(false);

      if (hands[0].length === 0) {
        const usRes = scoreTeam(
          [0, 2],
          bids,
          nextTricks,
          teamScores.us,
          teamScores.usBags,
          userBlindNil ? 0 : -1
        );
        const themRes = scoreTeam(
          [1, 3],
          bids,
          nextTricks,
          teamScores.them,
          teamScores.themBags
        );
        const updated = {
          us: usRes.score,
          them: themRes.score,
          usBags: usRes.bags,
          themBags: themRes.bags,
        };
        setTeamScores(updated);
        setRoundNote(
          `Your Team: ${usRes.delta >= 0 ? "+" : ""}${usRes.delta} pts${
            usRes.bagPenalty ? " (-100 Bag Penalty)" : ""
          } | Opponents: ${themRes.delta >= 0 ? "+" : ""}${themRes.delta} pts`
        );

        if (
          updated.us >= TARGET_SCORE ||
          updated.them >= TARGET_SCORE ||
          round >= 3
        ) {
          const userWon = updated.us >= updated.them;
          if (userWon) {
            soundFX.winFanfare();
            recordMatch({ won: true, coinDelta: game.prizeCoins });
          } else {
            soundFX.loseTone();
            recordMatch({ won: false, coinDelta: 0 });
          }
          setResult({
            won: userWon,
            title: userWon ? "Spades Partnership Victory!" : "Opponents Won the Match",
            subtitle: `Your Team: ${updated.us} pts vs Opponents: ${updated.them} pts`,
            coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
            scoreboard: [
              {
                name: `${playerName} & ${players[2]?.shortName}`,
                score: `${updated.us} pts`,
                isUser: true,
              },
              {
                name: `${players[1]?.shortName} & ${players[3]?.shortName}`,
                score: `${updated.them} pts`,
              },
            ].sort((a, b) => parseInt(b.score, 10) - parseInt(a.score, 10)),
          });
        } else {
          setPhase("SUMMARY");
          setStatusText(`Round ${round} scored!`);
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
    players,
    tricksWon,
    hands,
    bids,
    teamScores,
    userBlindNil,
    round,
    game.entryCoins,
    game.prizeCoins,
    playerName,
    recordMatch,
  ]);

  // Partner & Opponents tactical turns
  useEffect(() => {
    if (matching || result || phase !== "PLAYING" || resolving || turnIndex === 0) {
      return;
    }

    const timer = setTimeout(() => {
      const legal = getLegalTrickCards({
        hand: hands[turnIndex],
        trickCards,
        trumpSuit: "spades",
        mustBeatHighest: false,
        spadesBroken,
      });
      if (!legal.length) return;

      const isNil = bids[turnIndex] === 0;
      let chosen = legal[0];
      if (isNil) {
        chosen = [...legal].sort((a, b) => a.value - b.value)[0];
      } else if (trickCards.length === 0) {
        chosen = [...legal].sort((a, b) => b.value - a.value)[0];
      } else {
        const currWin = determineTrickWinner(trickCards, "spades");
        const partnerWinning = (currWin.playerIndex + turnIndex) % 2 === 0;
        if (partnerWinning) {
          chosen = [...legal].sort((a, b) => a.value - b.value)[0];
        } else {
          const winners = legal.filter(
            (c) =>
              (c.suit === "spades" && currWin.card.suit !== "spades") ||
              (c.suit === currWin.card.suit && c.value > currWin.card.value)
          );
          chosen = winners.length
            ? winners.sort((a, b) => a.value - b.value)[0]
            : legal.sort((a, b) => a.value - b.value)[0];
        }
      }
      playCard(turnIndex, chosen);
    }, 660);

    return () => clearTimeout(timer);
  }, [matching, result, phase, resolving, turnIndex, hands, trickCards, spadesBroken, bids, playCard]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`R${round} • Target ${TARGET_SCORE}`}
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

        {/* Team Score Strip */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-2xl bg-emerald-950/80 border border-emerald-400/40 px-3 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="h-4 w-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="truncate font-black text-emerald-300">
                  You + {players[2]?.shortName || "Partner"}
                </p>
                <p className="text-[10px] text-slate-300">
                  Won {tricksWon[0] + tricksWon[2]}/{(bids[0] ?? 0) + (bids[2] ?? 0)} • Bags: {teamScores.usBags}/10
                </p>
              </div>
            </div>
            <span className="text-base font-mono font-black text-white">{teamScores.us}</span>
          </div>

          <div className="rounded-2xl bg-rose-950/80 border border-rose-400/40 px-3 py-2 flex items-center justify-between">
            <div className="min-w-0">
              <p className="truncate font-black text-rose-300">
                {players[1]?.shortName || "Opp 1"} &amp; {players[3]?.shortName || "Opp 2"}
              </p>
              <p className="text-[10px] text-slate-300">
                Won {tricksWon[1] + tricksWon[3]}/{(bids[1] ?? 0) + (bids[3] ?? 0)} • Bags: {teamScores.themBags}/10
              </p>
            </div>
            <span className="text-base font-mono font-black text-white">{teamScores.them}</span>
          </div>
        </div>

        {/* Center Arena */}
        <div className="flex-1 flex items-center justify-center min-h-[200px]">
          {phase === "BIDDING" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/85 border-2 border-amber-400/60 p-4 text-center animate-deal">
              <h2 className="text-sm sm:text-base font-black text-amber-300">
                Spades Contract Bid — Round {round}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Partner {players[2]?.shortName} bid{" "}
                <strong className="text-emerald-300">
                  {bids[2] === 0 ? "NIL (0)" : bids[2]}
                </strong>
                .
              </p>

              {!cardsRevealed ? (
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => handlePickBid(0, true)}
                    className="rounded-xl gk-btn-gold py-3 text-xs sm:text-sm font-black"
                  >
                    BLIND NIL (±200)
                  </button>
                  <button
                    onClick={() => {
                      soundFX.cardDeal();
                      setCardsRevealed(true);
                      setStatusText("Cards Revealed! Pick your contract bid (Nil to 8).");
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl gk-btn-primary py-3 text-xs sm:text-sm font-black text-white"
                  >
                    <Eye className="h-4 w-4" />
                    See Cards &amp; Bid
                  </button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-5 gap-2">
                  <button
                    onClick={() => handlePickBid(0, false)}
                    className="rounded-xl gk-btn-gold py-2 text-xs font-black"
                  >
                    NIL (0)
                  </button>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
                    <button
                      key={b}
                      onClick={() => handlePickBid(b, false)}
                      className="rounded-xl gk-btn-primary py-2 text-sm font-black text-white"
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : phase === "SUMMARY" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/85 border-2 border-amber-400/60 p-5 text-center animate-deal">
              <h2 className="text-lg font-black text-amber-300">Round {round} Complete</h2>
              <p className="mt-2 text-xs text-emerald-200 font-semibold">{roundNote}</p>
              <p className="mt-2 text-sm text-white">
                Your Team: <strong>{teamScores.us}</strong> | Opponents:{" "}
                <strong>{teamScores.them}</strong>
              </p>
              <button
                onClick={() => dealRound(round + 1, round % 4)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl gk-btn-primary px-6 py-2.5 text-sm font-black text-white"
              >
                Start Round {round + 1} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-2 w-72 h-52">
              <div className="col-start-2 row-start-1 flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-emerald-300">
                  {players[2]?.shortName} ({tricksWon[2]}/{bids[2] === 0 ? "Nil" : bids[2]})
                </span>
                {cardFor(2) && <PlayingCard card={cardFor(2)} size="sm" animate="animate-play" />}
              </div>
              <div className="col-start-1 row-start-2 flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-rose-300">
                  {players[1]?.shortName} ({tricksWon[1]}/{bids[1] === 0 ? "Nil" : bids[1]})
                </span>
                {cardFor(1) && <PlayingCard card={cardFor(1)} size="sm" animate="animate-play" />}
              </div>
              <div className="col-start-2 row-start-2 text-center">
                <span className="text-2xl text-white/25 block leading-none">♠</span>
                <span className="text-[9px] text-amber-300/80 font-bold">
                  {spadesBroken ? "Spades Broken" : "Spades Locked"}
                </span>
              </div>
              <div className="col-start-3 row-start-2 flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-rose-300">
                  {players[3]?.shortName} ({tricksWon[3]}/{bids[3] === 0 ? "Nil" : bids[3]})
                </span>
                {cardFor(3) && <PlayingCard card={cardFor(3)} size="sm" animate="animate-play" />}
              </div>
              <div className="col-start-2 row-start-3">
                {cardFor(0) && <PlayingCard card={cardFor(0)} size="sm" animate="animate-play" />}
              </div>
            </div>
          )}
        </div>

        {/* User Strip + Hand */}
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-xl bg-black/50 border border-white/10 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-black text-white">{playerName}</span>
              {userBlindNil && (
                <span className="rounded bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[9px] font-black">
                  BLIND NIL
                </span>
              )}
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
              {lastTrick.length === 4 && (
                <button
                  onClick={() => setShowLastTrick((v) => !v)}
                  className="sm:hidden text-[10px] font-bold text-sky-300 underline"
                >
                  Last Hand
                </button>
              )}
              <span className="text-amber-300 font-bold">
                Your Bid: {bids[0] === null ? "-" : bids[0] === 0 ? "NIL" : bids[0]} (Won {tricksWon[0]})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-4 sm:-space-x-5 pt-1 pb-1 min-h-[92px]">
            {hands[0].map((card) => {
              const valid = phase === "PLAYING" && legalIds.has(card.id);
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  faceDown={phase === "BIDDING" && !cardsRevealed}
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
