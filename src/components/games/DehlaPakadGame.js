"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Eye, EyeOff, Sparkles, Users, X } from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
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

const DEHLA_MODES = [
  {
    id: "katte",
    name: "Cut-Hukum (Katte)",
    tag: "2v2 • Classic",
    desc: "First player unable to follow suit cuts to declare live Hukum (Trump)!",
    entryCoins: 200,
    prizeCoins: 380,
    opponents: 3,
    rounds: 1,
    hideMode: false,
  },
  {
    id: "band",
    name: "Hide-Hukum (Band)",
    tag: "Secret Trump",
    desc: "A secret Trump card stays face-down until the first player runs out of a suit!",
    entryCoins: 250,
    prizeCoins: 480,
    opponents: 3,
    rounds: 1,
    hideMode: true,
  },
  {
    id: "kot2",
    name: "2-Round Kot Race",
    tag: "2R • Mindi Kot",
    desc: "Play 2 full deals! Capture 4/4 Dehlas for a massive Mindi Kot bonus.",
    entryCoins: 350,
    prizeCoins: 680,
    opponents: 3,
    rounds: 2,
    hideMode: false,
  },
];

const TURN_SECONDS = 20;
const ALL_TENS = [
  { suit: "spades", label: "10♠" },
  { suit: "hearts", label: "10♥" },
  { suit: "clubs", label: "10♣" },
  { suit: "diamonds", label: "10♦" },
];

export default function DehlaPakadGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(DEHLA_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("PLAYING"); // PLAYING | ROUND_SUMMARY

  const [hands, setHands] = useState([[], [], [], []]);
  const [trumpSuit, setTrumpSuit] = useState(null);
  const [hiddenHukumCard, setHiddenHukumCard] = useState(null); // For Hide-Hukum mode

  const [trickCards, setTrickCards] = useState([]);
  const [lastTrick, setLastTrick] = useState([]);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [resolving, setResolving] = useState(false);

  const [tenOwners, setTenOwners] = useState({
    spades: null,
    hearts: null,
    clubs: null,
    diamonds: null,
  });
  const [roundStats, setRoundStats] = useState({
    usTens: 0,
    themTens: 0,
    usTricks: 0,
    themTricks: 0,
  });
  const [matchTotals, setMatchTotals] = useState({
    usTens: 0,
    themTens: 0,
    usTricks: 0,
    themTricks: 0,
    usKots: 0,
  });
  const [statusText, setStatusText] = useState("Choose a Dehla Pakad mode...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((rNum, modeObj, starter = 0) => {
    const deck = shuffleDeck(createDeck(Date.now() + rNum * 43));
    const dealt = [
      sortHandBySuit(deck.slice(0, 13)),
      sortHandBySuit(deck.slice(13, 26)),
      sortHandBySuit(deck.slice(26, 39)),
      sortHandBySuit(deck.slice(39, 52)),
    ];

    // In Hide-Hukum (Band) mode, pick a secret suit card from dealer's hand style preview (without reducing 13 cards)
    const secretCard = modeObj.hideMode
      ? dealt[(starter + 3) % 4][Math.floor(Math.random() * 13)]
      : null;

    setHands(dealt);
    setTrumpSuit(null);
    setHiddenHukumCard(secretCard);
    setTrickCards([]);
    setLastTrick([]);
    setShowLastTrick(false);
    setRound(rNum);
    setPhase("PLAYING");
    setTurnIndex(starter);
    setTurnTimer(TURN_SECONDS);
    setResolving(false);
    setTenOwners({ spades: null, hearts: null, clubs: null, diamonds: null });
    setRoundStats({ usTens: 0, themTens: 0, usTricks: 0, themTricks: 0 });
    setStatusText(
      modeObj.hideMode
        ? `Round ${rNum}: Band Hukum is face-down! First suit-void reveals secret Trump.`
        : `Round ${rNum}: Capture 10s! First cut reveals Hukum (Trump).`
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
        opponents[0],
        { ...opponents[1], isPartner: true },
        opponents[2],
      ];
      setActiveMode(mode);
      setPlayers(list);
      setMatchTotals({ usTens: 0, themTens: 0, usTricks: 0, themTricks: 0, usKots: 0 });
      setResult(null);
      setSetupOpen(false);
      dealRound(1, mode, 0);
    },
    [deductCoins, playerName, dealRound]
  );

  // Check if user is void in lead suit during Hide-Hukum mode (can tap to Reveal Band Hukum)
  const userVoidInLead = useMemo(() => {
    if (
      phase !== "PLAYING" ||
      turnIndex !== 0 ||
      resolving ||
      trickCards.length === 0
    ) {
      return false;
    }
    const leadSuit = trickCards[0].card.suit;
    return !hands[0].some((c) => c.suit === leadSuit);
  }, [phase, turnIndex, resolving, trickCards, hands]);

  const legalCards = useMemo(() => {
    if (setupOpen || result || phase !== "PLAYING" || turnIndex !== 0 || resolving) {
      return [];
    }
    return getLegalTrickCards({
      hand: hands[0],
      trickCards,
      trumpSuit,
      mustBeatHighest: false,
      spadesBroken: true,
    });
  }, [setupOpen, result, phase, turnIndex, resolving, hands, trickCards, trumpSuit]);

  const legalIds = useMemo(() => new Set(legalCards.map((c) => c.id)), [legalCards]);

  const currentLeader = useMemo(() => {
    if (!trickCards.length) return null;
    return determineTrickWinner(trickCards, trumpSuit);
  }, [trickCards, trumpSuit]);

  const revealHiddenHukum = useCallback(
    (revealerName) => {
      if (!hiddenHukumCard || trumpSuit) return null;
      const revealedSuit = hiddenHukumCard.suit;
      setTrumpSuit(revealedSuit);
      soundFX.chipClick();
      setStatusText(
        `BAND HUKUM REVEALED by ${revealerName}: ${SUIT_SYMBOLS[revealedSuit]} ${revealedSuit.toUpperCase()}!`
      );
      return revealedSuit;
    },
    [hiddenHukumCard, trumpSuit]
  );

  const playCard = useCallback(
    (pIdx, card) => {
      soundFX.cardSnap();

      // Dynamic Trump Reveal (Hide-Hukum OR Cut-Hukum)
      if (!trumpSuit && trickCards.length > 0) {
        const leadSuit = trickCards[0].card.suit;
        if (card.suit !== leadSuit) {
          if (activeMode.hideMode && hiddenHukumCard) {
            revealHiddenHukum(players[pIdx]?.shortName || "Player");
          } else {
            setTrumpSuit(card.suit);
            soundFX.chipClick();
            setStatusText(
              `HUKUM! ${players[pIdx]?.shortName} cut with ${SUIT_SYMBOLS[card.suit]} ${card.suit.toUpperCase()}!`
            );
          }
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
    [trumpSuit, trickCards, activeMode.hideMode, hiddenHukumCard, players, revealHiddenHukum]
  );

  // Clean Decoupled React Timer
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

  // Resolve 4-Card Trick
  useEffect(() => {
    if (!resolving || trickCards.length !== 4) return;

    const winnerIdx = determineTrickWinner(trickCards, trumpSuit).playerIndex;
    const isUs = winnerIdx === 0 || winnerIdx === 2;
    const capturedTens = trickCards
      .filter((t) => t.card.rank === "10")
      .map((t) => t.card);

    if (capturedTens.length > 0) {
      soundFX.winFanfare();
      setStatusText(
        `${players[winnerIdx]?.shortName} captured ${capturedTens
          .map((c) => `10${SUIT_SYMBOLS[c.suit]}`)
          .join(", ")}!`
      );
    } else {
      setStatusText(`${players[winnerIdx]?.shortName} won the trick`);
    }

    const timer = setTimeout(() => {
      if (capturedTens.length > 0) {
        setTenOwners((prev) => {
          const updated = { ...prev };
          capturedTens.forEach((c) => {
            updated[c.suit] = isUs ? "us" : "them";
          });
          return updated;
        });
      }

      const nextRoundStats = {
        usTens: roundStats.usTens + (isUs ? capturedTens.length : 0),
        themTens: roundStats.themTens + (!isUs ? capturedTens.length : 0),
        usTricks: roundStats.usTricks + (isUs ? 1 : 0),
        themTricks: roundStats.themTricks + (!isUs ? 1 : 0),
      };
      setLastTrick(trickCards);
      setRoundStats(nextRoundStats);
      setTrickCards([]);
      setResolving(false);

      if (hands[0].length === 0) {
        const nextMatch = {
          usTens: matchTotals.usTens + nextRoundStats.usTens,
          themTens: matchTotals.themTens + nextRoundStats.themTens,
          usTricks: matchTotals.usTricks + nextRoundStats.usTricks,
          themTricks: matchTotals.themTricks + nextRoundStats.themTricks,
          usKots: matchTotals.usKots + (nextRoundStats.usTens === 4 ? 1 : 0),
        };
        setMatchTotals(nextMatch);

        if (round >= activeMode.rounds) {
          let userWon = false;
          let title = "";
          let subtitle = "";

          if (nextMatch.usKots > 0 && nextMatch.usTens >= nextMatch.themTens) {
            userWon = true;
            title = "MINDI KOT VICTORY!";
            subtitle = `Captured ${nextMatch.usTens} Dehlas with ${nextMatch.usKots} Kot Sweep(s)!`;
          } else if (nextMatch.usTens > nextMatch.themTens) {
            userWon = true;
            title = "Dehla Pakad Victory!";
            subtitle = `Your Team captured ${nextMatch.usTens} Dehlas vs ${nextMatch.themTens}.`;
          } else if (nextMatch.themTens > nextMatch.usTens) {
            userWon = false;
            title = "Opponents Won Dehlas";
            subtitle = `Opponents captured ${nextMatch.themTens} Dehlas vs your ${nextMatch.usTens}.`;
          } else {
            userWon = nextMatch.usTricks >= nextMatch.themTricks;
            title = userWon
              ? "Tied Dehlas — Won on Tricks!"
              : "Tied Dehlas — Lost on Tricks";
            subtitle = `Tricks: Your Team ${nextMatch.usTricks} vs ${nextMatch.themTricks}`;
          }

          const bonus =
            nextMatch.usKots > 0
              ? activeMode.prizeCoins + 150 * nextMatch.usKots
              : activeMode.prizeCoins;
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
            coinDelta: userWon ? bonus : -activeMode.entryCoins,
            scoreboard: [
              {
                name: `${playerName} & ${players[2]?.shortName}`,
                score: `${nextMatch.usTens} Dehlas (${nextMatch.usTricks}T)`,
                isUser: true,
              },
              {
                name: `${players[1]?.shortName} & ${players[3]?.shortName}`,
                score: `${nextMatch.themTens} Dehlas (${nextMatch.themTricks}T)`,
              },
            ],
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
        }
      }
    }, 780);

    return () => clearTimeout(timer);
  }, [
    resolving,
    trickCards,
    trumpSuit,
    players,
    roundStats,
    matchTotals,
    hands,
    round,
    activeMode,
    playerName,
    recordMatch,
  ]);

  // Smarter Trump-Saving Partner & Opponent AI
  useEffect(() => {
    if (
      setupOpen ||
      result ||
      phase !== "PLAYING" ||
      resolving ||
      turnIndex === 0
    ) {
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
        // Lead Aces or safe low non-10 non-trump cards
        const aces = legal.filter((c) => c.value === 14 && c.suit !== trumpSuit);
        const safeLeads = legal.filter((c) => c.rank !== "10" && c.suit !== trumpSuit);
        chosen = aces.length
          ? aces[0]
          : (safeLeads.length ? safeLeads : legal).sort((a, b) => a.value - b.value)[0];
      } else {
        const leadSuit = trickCards[0].card.suit;
        const currWin = determineTrickWinner(trickCards, trumpSuit);
        const partnerWinning = (currWin.playerIndex + turnIndex) % 2 === 0;
        const hasTenOnTable = trickCards.some((t) => t.card.rank === "10");
        const tenCard = legal.find((c) => c.rank === "10");

        if (partnerWinning) {
          // Feed a 10 safely if partner is winning with Ace/Trump, else dump lowest non-trump
          if (tenCard && (currWin.card.value === 14 || currWin.card.suit === trumpSuit || trickCards.length === 3)) {
            chosen = tenCard;
          } else {
            const nonTrumps = legal.filter((c) => c.suit !== trumpSuit && c.rank !== "10");
            chosen = (nonTrumps.length ? nonTrumps : legal).sort(
              (a, b) => a.value - b.value
            )[0];
          }
        } else {
          // Opponents winning — aggressively fight if a 10 is on table!
          const sameSuitWin = legal.filter(
            (c) => c.suit === leadSuit && currWin.card.suit === leadSuit && c.value > currWin.card.value
          );
          const trumpWins = trumpSuit
            ? legal.filter(
                (c) =>
                  c.suit === trumpSuit &&
                  (currWin.card.suit !== trumpSuit || c.value > currWin.card.value)
              )
            : [];

          if (sameSuitWin.length > 0) {
            chosen = sameSuitWin.sort((a, b) => a.value - b.value)[0];
          } else if (trumpWins.length > 0 && (hasTenOnTable || currWin.card.value >= 13)) {
            // Save high trumps: use lowest winning trump!
            chosen = trumpWins.sort((a, b) => a.value - b.value)[0];
          } else {
            // Dump lowest non-10, non-trump card
            const safeDump = legal.filter((c) => c.rank !== "10" && c.suit !== trumpSuit);
            chosen = (safeDump.length ? safeDump : legal).sort(
              (a, b) => a.value - b.value
            )[0];
          }
        }
      }
      playCard(turnIndex, chosen);
    }, 640);

    return () => clearTimeout(timer);
  }, [setupOpen, result, phase, resolving, turnIndex, hands, trickCards, trumpSuit, playCard]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;

  const renderSeat = (p, idx, align, isPartner = false) =>
    p ? (
      <PlayerSeatBadge
        player={p}
        align={align}
        active={phase === "PLAYING" && turnIndex === idx && !resolving}
        subtitle={`${hands[idx]?.length || 0} cards`}
        badgeText={isPartner ? "PARTNER" : "RIVAL"}
        badgeTone={isPartner ? "emerald" : "rose"}
      />
    ) : null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={
        trumpSuit
          ? `Hukum ${SUIT_SYMBOLS[trumpSuit]} • R${round}/${activeMode.rounds}`
          : `${activeMode.hideMode ? "Band Hukum" : "Katte"} • R${round}/${activeMode.rounds}`
      }
      result={result}
      onPlayAgain={() => setSetupOpen(true)}
      headerExtra={
        lastTrick.length === 4 ? (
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
          modes={DEHLA_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      {showLastTrick && lastTrick.length === 4 && (
        <div className="fixed top-11 right-3 z-40 rounded-xl bg-black/95 border border-amber-400/60 p-2.5 shadow-2xl animate-deal">
          <div className="flex items-center justify-between gap-4 mb-1.5">
            <span className="text-[10px] font-black text-amber-300">Previous Trick</span>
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
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[9px] sm:text-[10px] font-black">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/90 border border-emerald-400/45 px-2 py-0.5 text-emerald-300">
              <Users className="h-3 w-3" /> Us: {roundStats.usTens}/4
            </span>

            {/* Visual 4-Dehla Badges */}
            <div className="flex items-center gap-1 rounded-full bg-black/65 border border-white/15 px-2 py-0.5">
              {ALL_TENS.map((ten) => {
                const owner = tenOwners[ten.suit];
                const isRed = ten.suit === "hearts" || ten.suit === "diamonds";
                return (
                  <span
                    key={ten.suit}
                    className={`rounded px-1 py-[1px] text-[9px] font-black ${
                      owner === "us"
                        ? "bg-emerald-500 text-slate-950"
                        : owner === "them"
                        ? "bg-rose-600 text-white"
                        : isRed
                        ? "text-rose-300/80"
                        : "text-slate-300/80"
                    }`}
                  >
                    {ten.label}
                  </span>
                );
              })}
            </div>

            <span className="rounded-full bg-rose-950/90 border border-rose-400/45 px-2 py-0.5 text-rose-300">
              Them: {roundStats.themTens}/4
            </span>
          </div>
        }
        topSeat={renderSeat(players[2], 2, "center", true)}
        leftSeat={renderSeat(players[1], 1, "left", false)}
        rightSeat={renderSeat(players[3], 3, "right", false)}
        center={
          phase === "ROUND_SUMMARY" ? (
            <div className="rounded-2xl bg-black/88 border border-amber-400/65 px-4 py-3 text-center animate-deal max-w-sm">
              <p className="text-xs sm:text-sm font-black text-amber-300">
                Round {round}/{activeMode.rounds} Complete!
              </p>
              <p className="mt-1 text-[11px] text-white">
                Round Dehlas: Us <strong className="text-emerald-300">{roundStats.usTens}</strong> — Them{" "}
                <strong className="text-rose-300">{roundStats.themTens}</strong>
              </p>
              <p className="text-[10px] text-slate-300">
                Match Total: {matchTotals.usTens} vs {matchTotals.themTens}
              </p>
              <button
                onClick={() => dealRound(round + 1, activeMode, round % 4)}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-1.5 text-xs font-black text-white"
              >
                Round {round + 1} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              {/* Live Hukum Pill + Hide-Hukum Reveal Trigger */}
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-black/70 border border-amber-400/50 px-2.5 py-0.5 text-[9px] sm:text-[10px] font-black text-amber-300">
                  {trumpSuit ? (
                    <>
                      <Sparkles className="h-3 w-3" /> Hukum: {SUIT_SYMBOLS[trumpSuit]}{" "}
                      {trumpSuit.toUpperCase()}
                    </>
                  ) : activeMode.hideMode ? (
                    <>
                      <EyeOff className="h-3 w-3" /> Band Hukum Hidden
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" /> Cut to Declare Hukum
                    </>
                  )}
                </span>

                {activeMode.hideMode && !trumpSuit && userVoidInLead && (
                  <button
                    onClick={() => revealHiddenHukum(playerName)}
                    className="rounded-full gk-btn-gold px-2.5 py-0.5 text-[9px] font-black animate-bounce"
                  >
                    Reveal Hukum!
                  </button>
                )}
              </div>

              {/* 4-Card Trick Diamond */}
              <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-1 w-44 sm:w-56">
                <div className="col-start-2 row-start-1 min-h-[44px] flex items-center">
                  {cardFor(2) && (
                    <PlayingCard
                      card={cardFor(2)}
                      size="sm"
                      highlight={currentLeader?.playerIndex === 2}
                      animate="animate-play"
                    />
                  )}
                </div>
                <div className="col-start-1 row-start-2 min-h-[44px] flex items-center">
                  {cardFor(1) && (
                    <PlayingCard
                      card={cardFor(1)}
                      size="sm"
                      highlight={currentLeader?.playerIndex === 1}
                      animate="animate-play"
                    />
                  )}
                </div>
                <div className="col-start-2 row-start-2 text-lg font-black text-white/20">
                  {trumpSuit ? SUIT_SYMBOLS[trumpSuit] : "10"}
                </div>
                <div className="col-start-3 row-start-2 min-h-[44px] flex items-center">
                  {cardFor(3) && (
                    <PlayingCard
                      card={cardFor(3)}
                      size="sm"
                      highlight={currentLeader?.playerIndex === 3}
                      animate="animate-play"
                    />
                  )}
                </div>
                <div className="col-start-2 row-start-3 min-h-[44px] flex items-center">
                  {cardFor(0) && (
                    <PlayingCard
                      card={cardFor(0)}
                      size="sm"
                      highlight={currentLeader?.playerIndex === 0}
                      animate="animate-play"
                    />
                  )}
                </div>
              </div>
            </div>
          )
        }
        bottomDock={
          <div className="rounded-2xl bg-black/65 border border-white/10 px-2 py-1 flex flex-col">
            <div className="flex items-center justify-between text-[10px] sm:text-xs px-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">{playerName}</span>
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
              <span className="text-emerald-300 font-bold">
                Tricks: Us {roundStats.usTricks} — Them {roundStats.themTricks}
              </span>
            </div>

            <div className="gk-hand-row">
              {hands[0].map((card) => {
                const valid = legalIds.has(card.id);
                const isTen = card.rank === "10";
                return (
                  <div key={card.id} className="relative shrink-0">
                    {isTen && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 rounded bg-amber-400 px-1 text-[7px] font-black text-slate-950">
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
        }
      />
    </GameShell>
  );
}
