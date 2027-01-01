"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Clock, Coins, Sparkles } from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  evaluateThreeCardHand,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const FLUSH_MODES = [
  {
    id: "classic3",
    name: "3-Round Classic",
    tag: "3R • Ante 50",
    desc: "Turn-by-turn 3-Card Flush clash with instant Flush/Trail bonuses.",
    entryCoins: 200,
    prizeCoins: 720,
    opponents: 3,
    rounds: 3,
    ante: 50,
    raiseStep: 100,
    maxBet: 400,
    startChips: 1200,
  },
  {
    id: "highroller5",
    name: "High Roller 5R",
    tag: "5R • Big Pots",
    desc: "5-round endurance table! Eliminate rivals to sweep the grand prize.",
    entryCoins: 400,
    prizeCoins: 1450,
    opponents: 3,
    rounds: 5,
    ante: 100,
    raiseStep: 150,
    maxBet: 600,
    startChips: 2200,
  },
  {
    id: "blitz1",
    name: "Flush Blitz 1R",
    tag: "1R • Instant",
    desc: "Single-hand high-stakes showdown! Bet bold on Color, Seq, or Trail.",
    entryCoins: 150,
    prizeCoins: 540,
    opponents: 3,
    rounds: 1,
    ante: 50,
    raiseStep: 100,
    maxBet: 400,
    startChips: 800,
  },
];

const TURN_SECONDS = 15;

function getSideBonus(rank) {
  if (rank === 6) return 400;
  if (rank === 5) return 250;
  if (rank === 4) return 150;
  if (rank === 3) return 100;
  return 0;
}

export default function ThreeCardFlushGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(FLUSH_MODES[0]);
  const [seats, setSeats] = useState([]);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("BETTING");
  const [pot, setPot] = useState(0);
  const [currentBet, setCurrentBet] = useState(0);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [winnerIds, setWinnerIds] = useState(new Set());
  const [roundNote, setRoundNote] = useState("");
  const [pendingFinal, setPendingFinal] = useState(null);
  const [statusText, setStatusText] = useState("Choose a 3 Card Flush mode...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((existingSeats, rNum, modeObj) => {
    const deck = shuffleDeck(createDeck(rNum * 41 + (Date.now() % 97)));
    let antePot = 0;

    const dealtSeats = existingSeats.map((s) => {
      if (s.chips <= 0) {
        return {
          ...s,
          hand: [],
          bet: 0,
          folded: true,
          eliminated: true,
          acted: true,
          action: "Eliminated",
          eval: null,
        };
      }
      const payAnte = Math.min(s.chips, modeObj.ante);
      antePot += payAnte;
      return {
        ...s,
        hand: deck.splice(0, 3),
        chips: s.chips - payAnte,
        bet: 0,
        folded: false,
        eliminated: false,
        allIn: s.chips - payAnte === 0,
        acted: false,
        action: `Ante ${payAnte}`,
        eval: null,
      };
    });

    const starter = dealtSeats.findIndex((s) => !s.eliminated && !s.allIn);

    setSeats(dealtSeats);
    setRound(rNum);
    setPot(antePot);
    setCurrentBet(0);
    setPhase("BETTING");
    setTurnIndex(starter >= 0 ? starter : 0);
    setTurnTimer(TURN_SECONDS);
    setWinnerIds(new Set());
    setRoundNote("");
    setPendingFinal(null);
    setStatusText(
      `Round ${rNum}/${modeObj.rounds}: Turn-by-turn betting — Check, Call, Raise, or Fold!`
    );
    soundFX.cardDeal();
  }, []);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      const initial = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
          chips: mode.startChips,
          eliminated: false,
        },
        ...opponents.map((o) => ({
          ...o,
          isUser: false,
          chips: mode.startChips,
          eliminated: false,
        })),
      ];
      setActiveMode(mode);
      setResult(null);
      setSetupOpen(false);
      dealRound(initial, 1, mode);
    },
    [deductCoins, playerName, dealRound]
  );

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    const freshOpps = pickLiveOpponents(activeMode.opponents || 3);
    handleStartMatch({ mode: activeMode, opponents: freshOpps });
  }, [activeMode, handleStartMatch]);

  const handleSearchTable = useCallback(() => {
    setResult(null);
    setSetupOpen(true);
  }, []);

  const openFinalModal = useCallback(
    (finalData) => {
      if (!finalData || result) return;
      if (finalData.won) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }
      setResult(finalData);
    },
    [result, activeMode.prizeCoins, recordMatch]
  );

  const concludeRound = useCallback(
    (currSeats, finalPot) => {
      let maxScore = -1;
      let userBonus = 0;

      const evaluated = currSeats.map((s) => {
        if (s.eliminated) return { ...s, eval: null };
        const ev = evaluateThreeCardHand(s.hand);
        let bonus = 0;
        if (!s.folded) {
          bonus = getSideBonus(ev.rank);
          if (s.isUser) userBonus = bonus;
          if (ev.score > maxScore) maxScore = ev.score;
        }
        return {
          ...s,
          chips: s.chips + bonus,
          eval: ev,
        };
      });

      const active = evaluated.filter((s) => !s.folded && !s.eliminated);
      const winners = active.filter((s) => s.eval.score === maxScore);
      const winSet = new Set(winners.map((w) => w.id));

      const share = Math.floor(finalPot / Math.max(1, winners.length));
      const rem = finalPot - share * winners.length;

      const settled = evaluated.map((s) => {
        let nextChips = s.chips;
        if (winSet.has(s.id)) {
          nextChips += share + (s.id === winners[0]?.id ? rem : 0);
        }
        return {
          ...s,
          chips: nextChips,
          eliminated: s.eliminated || nextChips <= 0,
        };
      });

      setSeats(settled);
      setPot(finalPot);
      setPhase("REVEAL");
      setWinnerIds(winSet);

      const winnerNames =
        winners.length > 1
          ? `Split Pot: ${winners
              .map((w) => (w.isUser ? "You" : w.shortName))
              .join(" & ")}`
          : winners[0]?.isUser
          ? "You"
          : winners[0]?.shortName || "Winner";

      const bonusStr = userBonus > 0 ? ` (+${userBonus} Flush Bonus!)` : "";
      setRoundNote(
        `${winnerNames} won ${finalPot} chips (${
          winners[0]?.eval?.label || "Uncontested"
        })!${bonusStr}`
      );

      if (winSet.has("user")) soundFX.winFanfare();
      else soundFX.cardSnap();

      const userOut = settled[0].chips <= 0;
      const aliveOpps = settled.slice(1).filter((s) => s.chips > 0);
      const matchEnds =
        round >= activeMode.rounds || userOut || aliveOpps.length === 0;

      if (matchEnds) {
        const ranked = [...settled].sort((a, b) => b.chips - a.chips);
        const userWon = !userOut && (aliveOpps.length === 0 || ranked[0].isUser);
        setPendingFinal({
          won: userWon,
          title: userWon
            ? "3 Card Flush Champion!"
            : userOut
            ? "Eliminated (0 Chips)"
            : `${ranked[0].name} Won`,
          subtitle: `Finished with ${settled[0].chips} chips after Round ${round}/${activeMode.rounds}`,
          coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
          scoreboard: ranked.map((s) => ({
            name: `${s.name}${s.chips <= 0 ? " (Out)" : ""}`,
            score: `${s.chips} chips`,
            isUser: s.isUser,
          })),
        });
      }
    },
    [round, activeMode]
  );

  useEffect(() => {
    if (!pendingFinal || result) return;
    const t = setTimeout(() => openFinalModal(pendingFinal), 3300);
    return () => clearTimeout(t);
  }, [pendingFinal, result, openFinalModal]);

  const performBetAction = useCallback(
    (seatIdx, type) => {
      if (phase !== "BETTING" || result) return;
      const actor = seats[seatIdx];
      if (!actor || actor.folded || actor.eliminated || actor.allIn) return;

      let nextPot = pot;
      let nextBet = currentBet;
      const toCall = Math.max(0, currentBet - actor.bet);

      const updated = seats.map((s, idx) => {
        if (idx !== seatIdx) return s;
        if (type === "FOLD") {
          soundFX.cardSnap();
          return { ...s, folded: true, acted: true, action: "Folded" };
        }
        if (type === "CALL") {
          const pay = Math.min(s.chips, toCall);
          nextPot += pay;
          soundFX.chipClick();
          return {
            ...s,
            chips: s.chips - pay,
            bet: s.bet + pay,
            allIn: s.chips - pay === 0,
            acted: true,
            action: pay === 0 ? "Check" : `Call ${pay}`,
          };
        }
        if (type === "RAISE") {
          const desired = Math.min(
            activeMode.maxBet - s.bet,
            toCall + activeMode.raiseStep
          );
          const pay = Math.min(s.chips, Math.max(toCall, desired));
          nextPot += pay;
          const totalSeatBet = s.bet + pay;
          if (totalSeatBet > nextBet) nextBet = totalSeatBet;
          soundFX.chipClick();
          return {
            ...s,
            chips: s.chips - pay,
            bet: totalSeatBet,
            allIn: s.chips - pay === 0,
            acted: true,
            action: `Raise ${totalSeatBet}`,
          };
        }
        if (type === "MAX") {
          const desired = Math.max(toCall, activeMode.maxBet - s.bet);
          const pay = Math.min(s.chips, desired);
          nextPot += pay;
          const totalSeatBet = s.bet + pay;
          if (totalSeatBet > nextBet) nextBet = totalSeatBet;
          soundFX.chipClick();
          return {
            ...s,
            chips: s.chips - pay,
            bet: totalSeatBet,
            allIn: s.chips - pay === 0,
            acted: true,
            action: `Max ${totalSeatBet}`,
          };
        }
        return s;
      });

      const finalSeats =
        nextBet > currentBet
          ? updated.map((s, idx) =>
              idx === seatIdx || s.folded || s.eliminated || s.allIn
                ? s
                : { ...s, acted: false }
            )
          : updated;

      const contenders = finalSeats.filter((s) => !s.folded && !s.eliminated);
      if (contenders.length <= 1) {
        concludeRound(finalSeats, nextPot);
        return;
      }

      const needsAction = finalSeats.filter(
        (s) =>
          !s.folded && !s.eliminated && !s.allIn && (!s.acted || s.bet < nextBet)
      );
      if (needsAction.length === 0) {
        concludeRound(finalSeats, nextPot);
        return;
      }

      let nextIdx = (seatIdx + 1) % finalSeats.length;
      while (
        finalSeats[nextIdx].folded ||
        finalSeats[nextIdx].eliminated ||
        finalSeats[nextIdx].allIn
      ) {
        nextIdx = (nextIdx + 1) % finalSeats.length;
      }

      setSeats(finalSeats);
      setPot(nextPot);
      setCurrentBet(nextBet);
      setTurnIndex(nextIdx);
      setTurnTimer(TURN_SECONDS);
      if (nextIdx === 0) {
        soundFX.turnAlert();
        setStatusText("Your Turn: Check/Call, Raise, Max, or Fold!");
      } else {
        setStatusText(`${finalSeats[nextIdx].shortName} is deciding...`);
      }
    },
    [phase, result, seats, pot, currentBet, activeMode, concludeRound]
  );

  const isUserTurn =
    !setupOpen &&
    !result &&
    phase === "BETTING" &&
    turnIndex === 0 &&
    !!seats[0] &&
    !seats[0].folded &&
    !seats[0].eliminated &&
    !seats[0].allIn;

  useEffect(() => {
    if (!isUserTurn) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserTurn]);

  useEffect(() => {
    if (!isUserTurn || turnTimer > 0) return;
    const toCall = Math.max(0, currentBet - (seats[0]?.bet || 0));
    performBetAction(0, toCall === 0 ? "CALL" : "FOLD");
  }, [isUserTurn, turnTimer, currentBet, seats, performBetAction]);

  useEffect(() => {
    if (
      setupOpen ||
      result ||
      phase !== "BETTING" ||
      turnIndex === 0 ||
      !seats[turnIndex]
    ) {
      return;
    }

    const actor = seats[turnIndex];
    const timer = setTimeout(() => {
      const ev = evaluateThreeCardHand(actor.hand);
      const toCall = Math.max(0, currentBet - actor.bet);
      const roll = Math.random();

      if (ev.rank >= 4 && currentBet < activeMode.maxBet && roll > 0.3) {
        performBetAction(turnIndex, "MAX");
      } else if (ev.rank >= 2 && currentBet < activeMode.maxBet && roll > 0.45) {
        performBetAction(turnIndex, "RAISE");
      } else if (ev.rank === 1 && toCall >= activeMode.raiseStep && roll > 0.35) {
        performBetAction(turnIndex, "FOLD");
      } else {
        performBetAction(turnIndex, "CALL");
      }
    }, 760);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    phase,
    turnIndex,
    seats,
    currentBet,
    activeMode,
    performBetAction,
  ]);

  const user = seats[0];
  const userToCall = user ? Math.max(0, currentBet - user.bet) : 0;
  const userEval =
    user?.hand?.length === 3 ? evaluateThreeCardHand(user.hand) : null;
  const sideBonusPreview = userEval ? getSideBonus(userEval.rank) : 0;

  const renderOppSeat = (opp, seatIdx, align) => {
    if (!opp) return null;
    const showFaceUp = phase === "REVEAL" && !opp.folded && !opp.eliminated;
    return (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={phase === "BETTING" && turnIndex === seatIdx}
        folded={opp.folded || opp.eliminated}
        winner={phase === "REVEAL" && winnerIds.has(opp.id)}
        subtitle={`${opp.chips} chips`}
        badgeText={showFaceUp && opp.eval ? opp.eval.label : opp.action}
        badgeTone={
          showFaceUp
            ? "amber"
            : opp.folded || opp.eliminated
            ? "rose"
            : "emerald"
        }
        cardsSlot={
          !opp.eliminated && opp.hand?.length === 3 ? (
            <div className="flex items-center -space-x-2">
              {opp.hand.map((c) => (
                <PlayingCard
                  key={c.id}
                  card={c}
                  faceDown={!showFaceUp}
                  size="xs"
                  animate={showFaceUp ? "animate-deal" : ""}
                />
              ))}
            </div>
          ) : null
        }
      />
    );
  };

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`R${round}/${activeMode.rounds} • ${activeMode.name}`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={FLUSH_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      <OvalTable
        feltTheme="purple"
        topSeat={renderOppSeat(seats[2], 2, "center")}
        leftSeat={renderOppSeat(seats[1], 1, "left")}
        rightSeat={renderOppSeat(seats[3], 3, "right")}
        center={
          <div className="flex flex-col items-center justify-center gap-1.5 text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-black/75 border border-amber-400/65 px-4 py-1 text-xs font-black text-amber-300 shadow">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span>POT: {pot}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-emerald-300">
                Bet: {currentBet}
              </span>
            </div>

            <p className="text-[9px] text-amber-200/80">
              Bonus: Color +100 • Seq +150 • Pure +250 • Trail +400
            </p>

            {phase === "REVEAL" && roundNote && (
              <div className="rounded-2xl bg-black/90 border-2 border-amber-400 px-4 py-2 space-y-1.5 animate-deal max-w-sm">
                <p className="text-[11px] sm:text-xs font-black text-white">
                  {roundNote}
                </p>
                {!pendingFinal ? (
                  <button
                    onClick={() => dealRound(seats, round + 1, activeMode)}
                    className="inline-flex items-center gap-1 rounded-lg gk-btn-primary px-4 py-1 text-[11px] font-black text-white"
                  >
                    Deal Round {round + 1} <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    onClick={() => openFinalModal(pendingFinal)}
                    className="inline-flex items-center gap-1 rounded-lg gk-btn-gold px-4 py-1 text-[11px] font-black"
                  >
                    Final Result <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        }
        bottomDock={
          user ? (
            /* 3-Zone Pro Landscape Dock: Profile Left | CENTER CARDS | Actions Right */
            <div
              className={`rounded-2xl bg-black/72 border px-2.5 py-1.5 grid grid-cols-1 sm:grid-cols-3 items-center gap-1.5 ${
                phase === "REVEAL" && winnerIds.has("user")
                  ? "border-amber-400 ring-1 ring-amber-400"
                  : isUserTurn
                  ? "border-amber-400/70"
                  : "border-white/15"
              }`}
            >
              {/* Zone 1 (Left): Profile, Chips & Bonus */}
              <div className="flex items-center justify-between sm:justify-start gap-2 text-[10px] sm:text-xs leading-tight">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-white">{user.shortName}</span>
                    {isUserTurn && (
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-[1px] text-[9px] font-mono font-black ${
                          turnTimer <= 5
                            ? "bg-rose-600 text-white animate-pulse"
                            : "bg-amber-400/20 text-amber-300"
                        }`}
                      >
                        <Clock className="h-2.5 w-2.5" /> {turnTimer}s
                      </span>
                    )}
                  </div>
                  <p className="text-amber-300 font-extrabold">{user.chips} chips</p>
                </div>

                {userEval && (
                  <div className="flex items-center gap-1">
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                      <Sparkles className="h-2.5 w-2.5" /> {userEval.label}
                    </span>
                    {sideBonusPreview > 0 && (
                      <span className="rounded bg-amber-400 text-slate-950 px-1 text-[8px] font-black">
                        +{sideBonusPreview}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Zone 2 (CENTER): Prominent 3 Cards! */}
              <div className="flex items-center justify-center gap-1.5">
                {(user.hand || []).map((c) => (
                  <PlayingCard key={c.id} card={c} size="md" animate="animate-deal" />
                ))}
              </div>

              {/* Zone 3 (Right): Action Buttons */}
              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1">
                <button
                  onClick={() => performBetAction(0, "FOLD")}
                  disabled={!isUserTurn}
                  className="rounded-lg bg-rose-900/90 hover:bg-rose-700 disabled:opacity-30 border border-rose-500/40 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-black text-white"
                >
                  Fold
                </button>
                <button
                  onClick={() => performBetAction(0, "CALL")}
                  disabled={!isUserTurn}
                  className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 px-3 py-1.5 text-[10px] sm:text-[11px] font-black text-slate-950"
                >
                  {userToCall === 0
                    ? "Check"
                    : `Call ${Math.min(user.chips, userToCall)}`}
                </button>
                <button
                  onClick={() => performBetAction(0, "RAISE")}
                  disabled={
                    !isUserTurn ||
                    currentBet >= activeMode.maxBet ||
                    user.chips <= userToCall
                  }
                  className="rounded-lg gk-btn-gold disabled:opacity-30 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-black"
                >
                  Raise +{activeMode.raiseStep}
                </button>
                <button
                  onClick={() => performBetAction(0, "MAX")}
                  disabled={
                    !isUserTurn ||
                    currentBet >= activeMode.maxBet ||
                    user.chips <= userToCall
                  }
                  className="rounded-lg gk-btn-primary disabled:opacity-30 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-black text-white"
                >
                  Max ({activeMode.maxBet})
                </button>
              </div>
            </div>
          ) : null
        }
      />
    </GameShell>
  );
}
