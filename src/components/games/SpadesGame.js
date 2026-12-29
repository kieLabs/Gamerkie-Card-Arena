"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Users } from "lucide-react";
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
    return 0; // Smart Nil
  }
  return Math.max(1, Math.min(7, rounded));
}

export default function SpadesGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]); // 0 & 2 = Team A (You), 1 & 3 = Team B
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("BIDDING"); // BIDDING | PLAYING | SUMMARY
  const [hands, setHands] = useState([[], [], [], []]);
  const [bids, setBids] = useState([null, null, null, null]);
  const [tricksWon, setTricksWon] = useState([0, 0, 0, 0]);
  const [teamScores, setTeamScores] = useState({ us: 0, them: 0, usBags: 0, themBags: 0 });
  const [spadesBroken, setSpadesBroken] = useState(false);
  const [trickCards, setTrickCards] = useState([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [resolving, setResolving] = useState(false);
  const [statusText, setStatusText] = useState("Matching 2v2 Spades table...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((rNum, starter = 0) => {
    const deck = shuffleDeck(createDeck(rNum * 17));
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
    setSpadesBroken(false);
    setRound(rNum);
    setTurnIndex(starter);
    setPhase("BIDDING");
    setResolving(false);
    setStatusText(`Round ${rNum}: Pick your bid (Nil = 0 for ±100 bonus)`);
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
        opps[0], // Opponent Left
        { ...opps[1], isPartner: true }, // Partner Top
        opps[2], // Opponent Right
      ];
      setPlayers(list);
      setTeamScores({ us: 0, them: 0, usBags: 0, themBags: 0 });
      setResult(null);
      setMatching(false);
      dealRound(1, 0);
    },
    [deductCoins, game.entryCoins, playerName, dealRound]
  );

  const handlePickBid = (val) => {
    soundFX.chipClick();
    setBids((prev) => [val, prev[1], prev[2], prev[3]]);
    setPhase("PLAYING");
    setStatusText(
      turnIndex === 0
        ? "Your turn to lead (Spades stay locked until broken)"
        : `${players[turnIndex]?.shortName} leads...`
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
      if (next.length === 4) setResolving(true);
      else setTurnIndex((pIdx + 1) % 4);
      return next;
    });
  }, []);

  // Score calculation helper for a partnership
  const scoreTeam = (indices, bArr, wArr, prevScore, prevBags) => {
    let delta = 0;
    let contractBid = 0;
    let contractWon = 0;

    indices.forEach((idx) => {
      if (bArr[idx] === 0) {
        delta += wArr[idx] === 0 ? 100 : -100;
      } else {
        contractBid += bArr[idx];
        contractWon += wArr[idx];
      }
    });

    let bags = prevBags;
    if (contractBid > 0) {
      if (contractWon >= contractBid) {
        const over = contractWon - contractBid;
        delta += contractBid * 10 + over;
        bags += over;
        if (bags >= 10) {
          delta -= 100;
          bags -= 10;
        }
      } else {
        delta -= contractBid * 10;
      }
    }

    return { score: prevScore + delta, bags };
  };

  // Resolve 4-card trick
  useEffect(() => {
    if (!resolving || trickCards.length !== 4) return;

    const winnerIdx = determineTrickWinner(trickCards, "spades").playerIndex;
    setStatusText(`${players[winnerIdx]?.shortName} captured the trick`);

    const timer = setTimeout(() => {
      const nextTricks = tricksWon.map((t, i) => (i === winnerIdx ? t + 1 : t));
      setTricksWon(nextTricks);
      setTrickCards([]);
      setResolving(false);

      if (hands[0].length === 0) {
        const usRes = scoreTeam([0, 2], bids, nextTricks, teamScores.us, teamScores.usBags);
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
            title: userWon ? "Partnership Victory!" : "Opponents Won the Match",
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
        if (winnerIdx === 0) {
          soundFX.turnAlert();
          setStatusText("Your turn to lead");
        } else {
          setStatusText(`${players[winnerIdx]?.shortName}'s turn...`);
        }
      }
    }, 820);

    return () => clearTimeout(timer);
  }, [
    resolving,
    trickCards,
    players,
    tricksWon,
    hands,
    bids,
    teamScores,
    round,
    game.entryCoins,
    game.prizeCoins,
    playerName,
    recordMatch,
  ]);

  // Partner & Opponents turn loop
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
    }, 680);

    return () => clearTimeout(timer);
  }, [matching, result, phase, resolving, turnIndex, hands, trickCards, spadesBroken, bids, playCard]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Round ${round} • Target ${TARGET_SCORE}`}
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
        {/* Team Score Strip */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-2xl bg-emerald-950/75 border border-emerald-400/40 px-3.5 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="font-black text-emerald-300">Your Team (You + {players[2]?.shortName || "Partner"})</p>
                <p className="text-[10px] text-slate-300">
                  Tricks: {tricksWon[0] + tricksWon[2]} / {(bids[0] ?? 0) + (bids[2] ?? 0)} • Bags: {teamScores.usBags}
                </p>
              </div>
            </div>
            <span className="text-base font-mono font-black text-white">{teamScores.us}</span>
          </div>

          <div className="rounded-2xl bg-rose-950/75 border border-rose-400/40 px-3.5 py-2 flex items-center justify-between">
            <div>
              <p className="font-black text-rose-300">
                {players[1]?.shortName || "Opp 1"} & {players[3]?.shortName || "Opp 2"}
              </p>
              <p className="text-[10px] text-slate-300">
                Tricks: {tricksWon[1] + tricksWon[3]} / {(bids[1] ?? 0) + (bids[3] ?? 0)} • Bags: {teamScores.themBags}
              </p>
            </div>
            <span className="text-base font-mono font-black text-white">{teamScores.them}</span>
          </div>
        </div>

        {/* Center Arena */}
        <div className="flex-1 flex items-center justify-center min-h-[210px]">
          {phase === "BIDDING" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/80 border border-amber-400/50 p-5 text-center animate-deal">
              <h2 className="text-base font-black text-white">Spades Contract Bid</h2>
              <p className="text-xs text-slate-300 mt-1">
                Your partner {players[2]?.shortName} bid <strong className="text-emerald-300">{bids[2] === 0 ? "NIL" : bids[2]}</strong>.
              </p>
              <div className="mt-4 grid grid-cols-5 gap-2">
                <button
                  onClick={() => handlePickBid(0)}
                  className="rounded-xl gk-btn-gold py-2.5 text-xs font-black"
                >
                  NIL (0)
                </button>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
                  <button
                    key={b}
                    onClick={() => handlePickBid(b)}
                    className="rounded-xl gk-btn-primary py-2.5 text-sm font-black text-white"
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          ) : phase === "SUMMARY" ? (
            <div className="w-full max-w-md rounded-2xl bg-black/80 border border-amber-400/50 p-5 text-center animate-deal">
              <h2 className="text-lg font-black text-amber-300">Round {round} Complete</h2>
              <p className="mt-2 text-sm text-white">
                Your Team: <strong>{teamScores.us}</strong> | Opponents:{" "}
                <strong>{teamScores.them}</strong>
              </p>
              <button
                onClick={() => dealRound(round + 1, round % 4)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl gk-btn-primary px-6 py-2.5 text-sm font-black text-white"
              >
                Next Round <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-2 w-72 h-56">
              <div className="col-start-2 row-start-1 flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-emerald-300">
                  {players[2]?.shortName} ({tricksWon[2]}/{bids[2] === 0 ? "Nil" : bids[2]})
                </span>
                {cardFor(2) && <PlayingCard card={cardFor(2)} size="sm" animate="animate-play" />}
              </div>
              <div className="col-start-1 row-start-2 flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-rose-300">
                  {players[1]?.shortName} ({tricksWon[1]}/{bids[1]})
                </span>
                {cardFor(1) && <PlayingCard card={cardFor(1)} size="sm" animate="animate-play" />}
              </div>
              <div className="col-start-2 row-start-2 text-center">
                <span className="text-2xl text-white/20 block">♠</span>
                <span className="text-[9px] text-amber-300/80 font-bold">
                  {spadesBroken ? "Spades Broken" : "Spades Locked"}
                </span>
              </div>
              <div className="col-start-3 row-start-2 flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-rose-300">
                  {players[3]?.shortName} ({tricksWon[3]}/{bids[3]})
                </span>
                {cardFor(3) && <PlayingCard card={cardFor(3)} size="sm" animate="animate-play" />}
              </div>
              <div className="col-start-2 row-start-3">
                {cardFor(0) && <PlayingCard card={cardFor(0)} size="sm" animate="animate-play" />}
              </div>
            </div>
          )}
        </div>

        {/* User Hand */}
        <div className="flex flex-wrap items-center justify-center -space-x-4 sm:-space-x-5 pt-2 pb-1 min-h-[98px]">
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
    </GameShell>
  );
}
