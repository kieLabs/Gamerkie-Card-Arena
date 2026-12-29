"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, Eye, Sparkles, Users, X } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import {
  SUIT_SYMBOLS,
  createDeck,
  shuffleDeck,
  sortHandBySuit,
  getLegalTrickCards,
  determineTrickWinner,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const TURN_SECONDS = 20;
const ALL_TENS = [
  { suit: "spades", label: "10♠" },
  { suit: "hearts", label: "10♥" },
  { suit: "clubs", label: "10♣" },
  { suit: "diamonds", label: "10♦" },
];

export default function DehlaPakadGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]);
  const [hands, setHands] = useState([[], [], [], []]);
  const [trumpSuit, setTrumpSuit] = useState(null);
  const [trickCards, setTrickCards] = useState([]);
  const [lastTrick, setLastTrick] = useState([]);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [resolving, setResolving] = useState(false);

  // Track owner of each of the 4 Dehlas: { spades: null|'us'|'them', ... }
  const [tenOwners, setTenOwners] = useState({
    spades: null,
    hearts: null,
    clubs: null,
    diamonds: null,
  });
  const [teamStats, setTeamStats] = useState({
    usTens: 0,
    themTens: 0,
    usTricks: 0,
    themTricks: 0,
  });
  const [statusText, setStatusText] = useState("Matching Dehla Pakad (Mindi) table...");
  const [result, setResult] = useState(null);

  const startDeal = useCallback(
    (opps) => {
      deductCoins(game.entryCoins);
      const deck = shuffleDeck(createDeck(Date.now()));
      const dealt = [
        sortHandBySuit(deck.slice(0, 13)),
        sortHandBySuit(deck.slice(13, 26)),
        sortHandBySuit(deck.slice(26, 39)),
        sortHandBySuit(deck.slice(39, 52)),
      ];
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
      setHands(dealt);
      setTrumpSuit(null);
      setTrickCards([]);
      setLastTrick([]);
      setShowLastTrick(false);
      setTurnIndex(0);
      setTurnTimer(TURN_SECONDS);
      setResolving(false);
      setTenOwners({ spades: null, hearts: null, clubs: null, diamonds: null });
      setTeamStats({ usTens: 0, themTens: 0, usTricks: 0, themTricks: 0 });
      setResult(null);
      setStatusText("Capture 10s (Dehlas)! First suit cut reveals Hukum (Trump).");
      soundFX.cardDeal();
    },
    [deductCoins, game.entryCoins, playerName]
  );

  const handleMatched = useCallback(
    (opps) => {
      setMatching(false);
      startDeal(opps);
    },
    [startDeal]
  );

  const legalCards = useMemo(() => {
    if (matching || result || turnIndex !== 0 || resolving) return [];
    return getLegalTrickCards({
      hand: hands[0],
      trickCards,
      trumpSuit,
      mustBeatHighest: false,
      spadesBroken: true,
    });
  }, [matching, result, turnIndex, resolving, hands, trickCards, trumpSuit]);

  const legalIds = useMemo(() => new Set(legalCards.map((c) => c.id)), [legalCards]);

  const playCard = useCallback(
    (pIdx, card) => {
      soundFX.cardSnap();

      // Dynamic Mindi Cut-Trump Declaration
      if (!trumpSuit && trickCards.length > 0) {
        const leadSuit = trickCards[0].card.suit;
        if (card.suit !== leadSuit) {
          setTrumpSuit(card.suit);
          setStatusText(
            `HUKUM DECLARED! ${players[pIdx]?.shortName} cut with ${SUIT_SYMBOLS[card.suit]} ${card.suit.toUpperCase()}!`
          );
          soundFX.chipClick();
        }
      }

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
    },
    [trumpSuit, trickCards, players]
  );

  // User turn timer
  useEffect(() => {
    if (matching || result || resolving || turnIndex !== 0) return;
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
  }, [matching, result, resolving, turnIndex, legalCards, playCard]);

  // Resolve 4-card trick & update visual 4-Dehla ownership
  useEffect(() => {
    if (!resolving || trickCards.length !== 4) return;

    const winnerIdx = determineTrickWinner(trickCards, trumpSuit).playerIndex;
    const isUs = winnerIdx === 0 || winnerIdx === 2;
    const capturedTenCards = trickCards
      .filter((t) => t.card.rank === "10")
      .map((t) => t.card);

    if (capturedTenCards.length > 0) {
      soundFX.winFanfare();
      setStatusText(
        `${players[winnerIdx]?.shortName} captured ${capturedTenCards
          .map((c) => `10${SUIT_SYMBOLS[c.suit]}`)
          .join(", ")}!`
      );
    } else {
      setStatusText(`${players[winnerIdx]?.shortName} won the trick`);
    }

    const timer = setTimeout(() => {
      if (capturedTenCards.length > 0) {
        setTenOwners((prev) => {
          const updated = { ...prev };
          capturedTenCards.forEach((c) => {
            updated[c.suit] = isUs ? "us" : "them";
          });
          return updated;
        });
      }

      const nextStats = {
        usTens: teamStats.usTens + (isUs ? capturedTenCards.length : 0),
        themTens: teamStats.themTens + (!isUs ? capturedTenCards.length : 0),
        usTricks: teamStats.usTricks + (isUs ? 1 : 0),
        themTricks: teamStats.themTricks + (!isUs ? 1 : 0),
      };
      setLastTrick(trickCards);
      setTeamStats(nextStats);
      setTrickCards([]);
      setResolving(false);

      if (hands[0].length === 0) {
        let userWon = false;
        let title = "";
        let subtitle = "";

        if (nextStats.usTens === 4) {
          userWon = true;
          title = "MINDI KOT! 4/4 Dehlas!";
          subtitle = "Total Sweep! Your partnership captured all four 10s!";
        } else if (nextStats.themTens === 4) {
          userWon = false;
          title = "Opponents Scored Mindi Kot";
          subtitle = "Opponents captured all 4 Dehlas this round.";
        } else if (nextStats.usTens > nextStats.themTens) {
          userWon = true;
          title = "Dehla Pakad Victory!";
          subtitle = `Your Team captured ${nextStats.usTens} Dehlas vs ${nextStats.themTens}.`;
        } else if (nextStats.themTens > nextStats.usTens) {
          userWon = false;
          title = "Opponents Won Dehlas";
          subtitle = `Opponents captured ${nextStats.themTens} Dehlas vs your ${nextStats.usTens}.`;
        } else {
          userWon = nextStats.usTricks > nextStats.themTricks;
          title = userWon ? "2-2 Dehlas — Won on Tricks!" : "2-2 Dehlas — Lost on Tricks";
          subtitle = `Tricks Tie-Breaker: Your Team ${nextStats.usTricks} vs ${nextStats.themTricks}`;
        }

        const bonus = nextStats.usTens === 4 ? game.prizeCoins + 150 : game.prizeCoins;
        if (userWon) {
          soundFX.winFanfare();
          recordMatch({ won: true, coinDelta: bonus });
        } else {
          soundFX.loseTone();
          recordMatch({ won: false, coinDelta: 0 });
        }

        setResult({
          won: userWon,
          title,
          subtitle,
          coinDelta: userWon ? bonus : -game.entryCoins,
          scoreboard: [
            {
              name: `${playerName} & ${players[2]?.shortName}`,
              score: `${nextStats.usTens} Dehlas (${nextStats.usTricks} tricks)`,
              isUser: true,
            },
            {
              name: `${players[1]?.shortName} & ${players[3]?.shortName}`,
              score: `${nextStats.themTens} Dehlas (${nextStats.themTricks} tricks)`,
            },
          ],
        });
      } else {
        setTurnIndex(winnerIdx);
        setTurnTimer(TURN_SECONDS);
        if (winnerIdx === 0) {
          soundFX.turnAlert();
          setStatusText("Your turn to lead!");
        }
      }
    }, 820);

    return () => clearTimeout(timer);
  }, [
    resolving,
    trickCards,
    trumpSuit,
    players,
    teamStats,
    hands,
    game.entryCoins,
    game.prizeCoins,
    playerName,
    recordMatch,
  ]);

  // Partner & Opponents smart Mindi turns
  useEffect(() => {
    if (matching || result || resolving || turnIndex === 0) return;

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
        const aces = legal.filter((c) => c.value === 14);
        const nonTens = legal.filter((c) => c.rank !== "10");
        chosen = aces.length
          ? aces[0]
          : (nonTens.length ? nonTens : legal).sort((a, b) => a.value - b.value)[0];
      } else {
        const currWin = determineTrickWinner(trickCards, trumpSuit);
        const partnerWinning = (currWin.playerIndex + turnIndex) % 2 === 0;
        const tenCard = legal.find((c) => c.rank === "10");

        if (partnerWinning && tenCard) {
          chosen = tenCard;
        } else if (partnerWinning) {
          chosen = [...legal].sort((a, b) => a.value - b.value)[0];
        } else {
          const hasTenOnTable = trickCards.some((t) => t.card.rank === "10");
          const winners = legal.filter(
            (c) =>
              (trumpSuit && c.suit === trumpSuit && currWin.card.suit !== trumpSuit) ||
              (c.suit === currWin.card.suit && c.value > currWin.card.value)
          );
          if (winners.length > 0 && (hasTenOnTable || Math.random() > 0.3)) {
            chosen = winners.sort((a, b) => a.value - b.value)[0];
          } else {
            const safeDump = legal.filter((c) => c.rank !== "10");
            chosen = (safeDump.length ? safeDump : legal).sort(
              (a, b) => a.value - b.value
            )[0];
          }
        }
      }
      playCard(turnIndex, chosen);
    }, 680);

    return () => clearTimeout(timer);
  }, [matching, result, resolving, turnIndex, hands, trickCards, trumpSuit, playCard]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={
        trumpSuit
          ? `Hukum: ${SUIT_SYMBOLS[trumpSuit]} ${trumpSuit.toUpperCase()}`
          : "Hukum: Hidden"
      }
      result={result}
      onPlayAgain={() => setMatching(true)}
      headerExtra={
        lastTrick.length === 4 ? (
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
          opponentCount={3}
          playerName={playerName}
          onMatched={handleMatched}
          onCancel={() => window.history.back()}
        />
      )}

      <div className="relative flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-2.5 sm:p-4 gap-2.5">
        {/* Last Trick Popup */}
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

        {/* Top Partnership Score + Visual 4-Dehla Badges */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-2xl bg-emerald-950/80 border border-emerald-400/40 px-3 py-1.5 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="h-4 w-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate font-black text-emerald-300">
                    You + {players[2]?.shortName || "Partner"}
                  </p>
                  <p className="text-[10px] text-slate-300">Tricks: {teamStats.usTricks}</p>
                </div>
              </div>
              <span className="text-base font-mono font-black text-white">
                {teamStats.usTens}/4
              </span>
            </div>

            <div className="rounded-2xl bg-rose-950/80 border border-rose-400/40 px-3 py-1.5 flex items-center justify-between">
              <div className="min-w-0">
                <p className="truncate font-black text-rose-300">
                  {players[1]?.shortName || "Opp 1"} &amp; {players[3]?.shortName || "Opp 2"}
                </p>
                <p className="text-[10px] text-slate-300">Tricks: {teamStats.themTricks}</p>
              </div>
              <span className="text-base font-mono font-black text-white">
                {teamStats.themTens}/4
              </span>
            </div>
          </div>

          {/* Visual 4-Dehla Tracker Pill Bar */}
          <div className="flex items-center justify-center gap-2 rounded-xl bg-black/45 border border-white/10 px-3 py-1.5">
            <span className="text-[10px] font-bold uppercase text-amber-300">Dehlas:</span>
            {ALL_TENS.map((ten) => {
              const owner = tenOwners[ten.suit];
              const isRed = ten.suit === "hearts" || ten.suit === "diamonds";
              return (
                <span
                  key={ten.suit}
                  className={`rounded-lg px-2 py-0.5 text-xs font-black border transition ${
                    owner === "us"
                      ? "bg-emerald-500 text-slate-950 border-emerald-200 shadow"
                      : owner === "them"
                      ? "bg-rose-600 text-white border-rose-300 shadow"
                      : `bg-white/10 border-dashed border-white/25 ${
                          isRed ? "text-rose-300" : "text-slate-300"
                        } opacity-75`
                  }`}
                >
                  {ten.label}
                </span>
              );
            })}
          </div>
        </div>

        {/* Center Table */}
        <div className="flex-1 flex flex-col items-center justify-center gap-2 min-h-[195px]">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-black/60 border border-amber-400/50 px-3.5 py-1 text-[11px] font-black text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            {trumpSuit
              ? `Hukum (Trump): ${SUIT_SYMBOLS[trumpSuit]} ${trumpSuit.toUpperCase()}`
              : "Hukum Hidden — Cut any suit to reveal Trump"}
          </div>

          <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-2 w-72 h-48">
            <div className="col-start-2 row-start-1 flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-emerald-300">
                {players[2]?.shortName} (Partner)
              </span>
              {cardFor(2) && <PlayingCard card={cardFor(2)} size="sm" animate="animate-play" />}
            </div>
            <div className="col-start-1 row-start-2 flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-rose-300">{players[1]?.shortName}</span>
              {cardFor(1) && <PlayingCard card={cardFor(1)} size="sm" animate="animate-play" />}
            </div>
            <div className="col-start-2 row-start-2 text-2xl font-black text-white/20">
              {trumpSuit ? SUIT_SYMBOLS[trumpSuit] : "10"}
            </div>
            <div className="col-start-3 row-start-2 flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-rose-300">{players[3]?.shortName}</span>
              {cardFor(3) && <PlayingCard card={cardFor(3)} size="sm" animate="animate-play" />}
            </div>
            <div className="col-start-2 row-start-3">
              {cardFor(0) && <PlayingCard card={cardFor(0)} size="sm" animate="animate-play" />}
            </div>
          </div>
        </div>

        {/* User Strip + Hand */}
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-xl bg-black/50 border border-white/10 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">{playerName}</span>
              {turnIndex === 0 && !resolving && (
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
            {lastTrick.length === 4 && (
              <button
                onClick={() => setShowLastTrick((v) => !v)}
                className="sm:hidden text-[10px] font-bold text-sky-300 underline"
              >
                Last Hand
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-4 sm:-space-x-5 pt-2 pb-1 min-h-[92px]">
            {hands[0].map((card) => {
              const valid = legalIds.has(card.id);
              const isTen = card.rank === "10";
              return (
                <div key={card.id} className="relative">
                  {isTen && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 rounded bg-amber-400 px-1 text-[8px] font-black text-slate-950">
                      10
                    </span>
                  )}
                  <PlayingCard
                    card={card}
                    size="md"
                    playable={valid}
                    dimmed={turnIndex === 0 && !resolving && !valid}
                    onClick={() => valid && playCard(0, card)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </GameShell>
  );
}
