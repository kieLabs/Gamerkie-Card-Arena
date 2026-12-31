"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Clock,
  Coins,
  Eye,
  Minus,
  Plus,
  Sparkles,
  Swords,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import {
  createDeck,
  shuffleDeck,
  evaluateThreeCardHand,
  evaluateThreeCardWithJoker,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const WIN_PATTI_MODES = [
  {
    id: "classic",
    name: "Classic 3 Patti",
    tag: "Boot 50 • Pot 2400",
    desc: "Authentic Teen Patti with Blind/Chaal, 4-Blind limit & Side Show.",
    entryCoins: 300,
    prizeCoins: 1100,
    opponents: 3,
    boot: 50,
    maxStake: 400,
    potLimit: 2400,
    startChips: 1600,
  },
  {
    id: "joker",
    name: "Joker Wild",
    tag: "1 Wild Rank",
    desc: "A random Joker rank is cut on the table — turns into any card!",
    entryCoins: 400,
    prizeCoins: 1500,
    opponents: 3,
    boot: 50,
    maxStake: 400,
    potLimit: 2800,
    startChips: 2000,
  },
  {
    id: "muflis",
    name: "Muflis (Lowball)",
    tag: "Lowest Wins",
    desc: "Inverted rankings! Lowest High Card wins the entire pot.",
    entryCoins: 350,
    prizeCoins: 1300,
    opponents: 3,
    boot: 50,
    maxStake: 400,
    potLimit: 2400,
    startChips: 1600,
  },
];

const TURN_SECONDS = 20;

function evaluateSeatHand(cards, modeId, jokerRank) {
  if (modeId === "joker" && jokerRank) {
    return evaluateThreeCardWithJoker(cards, jokerRank);
  }
  return evaluateThreeCardHand(cards);
}

// Returns >0 if A beats B, <0 if B beats A, 0 if exact tie
function compareWinPatti(evA, evB, modeId) {
  if (evA.score === evB.score) return 0;
  if (modeId === "muflis") {
    return evA.score < evB.score ? 1 : -1;
  }
  return evA.score > evB.score ? 1 : -1;
}

export default function WinPattiGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(WIN_PATTI_MODES[0]);
  const [seats, setSeats] = useState([]);
  const [jokerCard, setJokerCard] = useState(null);
  const [pot, setPot] = useState(0);
  const [currentStake, setCurrentStake] = useState(50);
  const [raiseDouble, setRaiseDouble] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);

  // Interactive Side Show Request sent TO User
  const [incomingSideShow, setIncomingSideShow] = useState(null); // { requesterIdx }
  const [tableNotice, setTableNotice] = useState("");

  // showdownStage: null | "REVEALING" | "FINAL"
  const [showdownStage, setShowdownStage] = useState(null);
  const [showdownSummary, setShowdownSummary] = useState(null);
  const [statusText, setStatusText] = useState("Choose a Win Patti mode...");
  const [result, setResult] = useState(null);

  const startRound = useCallback(
    (modeObj, opps) => {
      deductCoins(modeObj.entryCoins);
      const deck = shuffleDeck(createDeck(Date.now()));
      const cutJoker = modeObj.id === "joker" ? deck.pop() : null;

      const initialSeats = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
          hand: deck.splice(0, 3),
          chips: modeObj.startChips - modeObj.boot,
          seen: false,
          blindTurns: 0,
          packed: false,
          wasBlindAtShow: false,
          lastAction: `Boot ${modeObj.boot}`,
        },
        ...opps.map((o) => ({
          ...o,
          isUser: false,
          hand: deck.splice(0, 3),
          chips: modeObj.startChips - modeObj.boot,
          seen: Math.random() > 0.52,
          blindTurns: 0,
          packed: false,
          wasBlindAtShow: false,
          lastAction: `Boot ${modeObj.boot}`,
        })),
      ];

      setActiveMode(modeObj);
      setJokerCard(cutJoker);
      setSeats(initialSeats);
      setPot(modeObj.boot * initialSeats.length);
      setCurrentStake(modeObj.boot);
      setRaiseDouble(false);
      setTurnIndex(0);
      setTurnTimer(TURN_SECONDS);
      setIncomingSideShow(null);
      setTableNotice(
        cutJoker
          ? `Joker Cut: All ${cutJoker.rank}s are Wild!`
          : modeObj.id === "muflis"
          ? "Muflis Mode: Lowest hand wins!"
          : ""
      );
      setShowdownStage(null);
      setShowdownSummary(null);
      setResult(null);
      setStatusText("Your Turn: Play Blind, tap SEE on cards, or Pack");
      soundFX.cardDeal();
    },
    [deductCoins, playerName]
  );

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      setSetupOpen(false);
      startRound(mode, opponents);
    },
    [startRound]
  );

  const getNextActiveSeat = (list, fromIdx) => {
    let idx = (fromIdx + 1) % list.length;
    for (let step = 0; step < list.length; step++) {
      if (!list[idx].packed) return idx;
      idx = (idx + 1) % list.length;
    }
    return fromIdx;
  };

  const getPrevActiveSeat = (list, fromIdx) => {
    let idx = (fromIdx - 1 + list.length) % list.length;
    for (let step = 0; step < list.length; step++) {
      if (!list[idx].packed && idx !== fromIdx) return idx;
      idx = (idx - 1 + list.length) % list.length;
    }
    return -1;
  };

  const openFinalResultModal = useCallback(
    (summary) => {
      if (!summary || result) return;
      setShowdownStage("FINAL");
      const { userWon, winner, best, prize, reason, revealedSeats } = summary;
      if (userWon) {
        soundFX.winFanfare();
        recordMatch({ won: true, coinDelta: prize });
      } else {
        soundFX.loseTone();
        recordMatch({ won: false, coinDelta: 0 });
      }

      setResult({
        won: userWon,
        title: userWon ? "You Won the Pot!" : `${winner.name} Won`,
        subtitle: `${reason} • Winning Hand: ${best.label}`,
        coinDelta: userWon ? prize : -activeMode.entryCoins,
        scoreboard: revealedSeats.map((s) => ({
          name: `${s.name}${!s.packed && s.wasBlindAtShow ? " (Blind)" : ""}`,
          score: s.packed
            ? "Packed"
            : evaluateSeatHand(s.hand, activeMode.id, jokerCard?.rank).label,
          isUser: s.isUser,
        })),
      });
    },
    [result, activeMode, jokerCard, recordMatch]
  );

  // ==========================================
  // LIVE SHOWDOWN: FLIPS ALL ACTIVE HANDS (INCLUDING BLIND!) FACE-UP FIRST!
  // ==========================================
  const triggerShowdown = useCallback(
    (currSeats, finalPot, reason = "Showdown", requesterSeatIdx = -1) => {
      const revealedSeats = currSeats.map((s) => ({
        ...s,
        wasBlindAtShow: !s.seen,
        // Force EVERY non-packed player (including Blind!) face-up on the Oval Table!
        seen: s.packed ? s.seen : true,
      }));

      const active = revealedSeats.filter((s) => !s.packed);
      let winner = active[0];
      let best = evaluateSeatHand(winner.hand, activeMode.id, jokerCard?.rank);

      for (let i = 1; i < active.length; i++) {
        const candidate = active[i];
        const candEval = evaluateSeatHand(
          candidate.hand,
          activeMode.id,
          jokerCard?.rank
        );
        const cmp = compareWinPatti(candEval, best, activeMode.id);
        if (cmp > 0) {
          winner = candidate;
          best = candEval;
        } else if (cmp === 0 && requesterSeatIdx !== -1) {
          // Authentic Indian Teen Patti Rule: On exact tie, the Show requester LOSES!
          const requesterId = currSeats[requesterSeatIdx]?.id;
          if (winner.id === requesterId) {
            winner = candidate;
            best = candEval;
          }
        }
      }

      const userWon = winner.isUser;
      const prize = userWon ? Math.max(activeMode.prizeCoins, finalPot) : 0;

      setSeats(revealedSeats);
      setPot(finalPot);
      setIncomingSideShow(null);
      setShowdownStage("REVEALING");

      const summary = {
        userWon,
        winner,
        best,
        prize,
        reason,
        revealedSeats,
      };
      setShowdownSummary(summary);
      setStatusText(
        `${reason}: All cards flipped! ${
          userWon ? "You won" : `${winner.shortName} won`
        } (${best.label})`
      );
      if (userWon) soundFX.winFanfare();
      else soundFX.chipClick();
    },
    [activeMode, jokerCard]
  );

  // Auto-open Result Modal after 3.8s so user inspects all revealed Blind & Seen cards
  useEffect(() => {
    if (showdownStage !== "REVEALING" || !showdownSummary) return;
    const t = setTimeout(() => {
      openFinalResultModal(showdownSummary);
    }, 3800);
    return () => clearTimeout(t);
  }, [showdownStage, showdownSummary, openFinalResultModal]);

  const handleSeeCards = () => {
    if (!seats[0] || seats[0].seen || showdownStage) return;
    soundFX.cardSnap();
    setSeats((prev) =>
      prev.map((s, i) => (i === 0 ? { ...s, seen: true, lastAction: "Seen" } : s))
    );
    setStatusText("Cards Seen! Play Chaal, Raise 2x, Side Show, or Pack.");
  };

  // ==========================================
  // RESOLVE SIDE SHOW RESPONSE (Accept or Decline)
  // ==========================================
  const resolveSideShow = useCallback(
    (requesterIdx, targetIdx, accepted, currSeats = seats, currPot = pot) => {
      setIncomingSideShow(null);
      const updated = [...currSeats];
      const req = updated[requesterIdx];
      const tgt = updated[targetIdx];

      if (!accepted) {
        soundFX.chipClick();
        setTableNotice(
          `${tgt.isUser ? "You" : tgt.shortName} declined ${req.shortName}'s Side Show!`
        );
        const nextTurn = getNextActiveSeat(updated, requesterIdx);
        setTurnIndex(nextTurn);
        setTurnTimer(TURN_SECONDS);
        return;
      }

      const reqEval = evaluateSeatHand(req.hand, activeMode.id, jokerCard?.rank);
      const tgtEval = evaluateSeatHand(tgt.hand, activeMode.id, jokerCard?.rank);
      const cmp = compareWinPatti(reqEval, tgtEval, activeMode.id);

      // Authentic rule: on exact tie (cmp === 0), requester loses Side Show!
      if (cmp > 0) {
        updated[targetIdx] = { ...tgt, packed: true, lastAction: "Lost Side Show" };
        updated[requesterIdx] = { ...req, lastAction: "Won Side Show" };
        setTableNotice(
          `Side Show Accepted: ${req.shortName} (${reqEval.label}) beat ${tgt.shortName} (${tgtEval.label})!`
        );
        if (req.isUser) soundFX.winFanfare();
        else soundFX.loseTone();
      } else {
        updated[requesterIdx] = { ...req, packed: true, lastAction: "Lost Side Show" };
        updated[targetIdx] = { ...tgt, lastAction: "Won Side Show" };
        setTableNotice(
          `Side Show Accepted: ${tgt.shortName} (${tgtEval.label}) beat ${req.shortName} (${reqEval.label})!`
        );
        if (tgt.isUser) soundFX.winFanfare();
        else soundFX.loseTone();
      }

      setSeats(updated);
      const stillIn = updated.filter((s) => !s.packed);
      if (stillIn.length <= 1) {
        triggerShowdown(updated, currPot, "All Others Packed");
        return;
      }

      const nextTurn = getNextActiveSeat(updated, requesterIdx);
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      if (nextTurn === 0) {
        soundFX.turnAlert();
        setStatusText("Your Turn!");
      }
    },
    [seats, pot, activeMode.id, jokerCard, triggerShowdown]
  );

  // ==========================================
  // CORE PLAYER ACTION HANDLER
  // ==========================================
  const handleAction = useCallback(
    (seatIdx, action, doubled = false) => {
      if (showdownStage || result || incomingSideShow) return;
      const actor = seats[seatIdx];
      if (!actor || actor.packed) return;

      let nextPot = pot;
      let nextStake = currentStake;
      const updated = [...seats];
      setTableNotice("");

      if (action === "PACK") {
        soundFX.cardSnap();
        updated[seatIdx] = { ...actor, packed: true, lastAction: "Packed" };
      } else if (action === "CHAAL") {
        if (doubled && currentStake < activeMode.maxStake) {
          nextStake = Math.min(activeMode.maxStake, currentStake * 2);
        }
        const rawPay = actor.seen ? nextStake * 2 : nextStake;
        const pay = Math.min(actor.chips, rawPay);
        nextPot += pay;

        const nextBlindTurns = actor.seen ? actor.blindTurns : actor.blindTurns + 1;
        // Authentic 4-Blind Limit -> Auto Seen!
        const autoSeen = !actor.seen && nextBlindTurns >= 4;

        soundFX.chipClick();
        updated[seatIdx] = {
          ...actor,
          chips: actor.chips - pay,
          seen: actor.seen || autoSeen,
          blindTurns: nextBlindTurns,
          lastAction: autoSeen
            ? `4th Blind → Seen`
            : `${actor.seen ? "Chaal" : "Blind"} ${pay}`,
        };

        if (autoSeen && actor.isUser) {
          setTableNotice("4-Blind Limit Reached — Cards Automatically Seen!");
        }
      } else if (action === "SIDESHOW") {
        const prevIdx = getPrevActiveSeat(updated, seatIdx);
        if (prevIdx !== -1 && updated[prevIdx].seen && actor.seen) {
          const pay = Math.min(actor.chips, currentStake * 2);
          nextPot += pay;
          updated[seatIdx] = {
            ...actor,
            chips: actor.chips - pay,
            lastAction: `Side Show (${pay})`,
          };
          setSeats(updated);
          setPot(nextPot);
          soundFX.chipClick();

          if (prevIdx === 0) {
            // Opponent requested Side Show against User -> Ask User to Accept or Decline!
            setIncomingSideShow({ requesterIdx: seatIdx });
            setTurnTimer(15);
            setStatusText(
              `${actor.shortName} requested a Side Show! Accept or Decline?`
            );
            soundFX.turnAlert();
            return;
          }

          // User requested Side Show against Opponent -> Opponent decides Accept/Decline
          const oppEval = evaluateSeatHand(
            updated[prevIdx].hand,
            activeMode.id,
            jokerCard?.rank
          );
          const oppAccepts =
            activeMode.id === "muflis"
              ? oppEval.rank <= 2 || Math.random() > 0.3
              : oppEval.rank >= 2 || Math.random() > 0.32;
          resolveSideShow(seatIdx, prevIdx, oppAccepts, updated, nextPot);
          return;
        }
      } else if (action === "SHOW") {
        const rawPay = actor.seen ? currentStake * 2 : currentStake;
        const pay = Math.min(actor.chips, rawPay);
        nextPot += pay;
        updated[seatIdx] = {
          ...actor,
          chips: actor.chips - pay,
          lastAction: `SHOW (${pay})`,
        };
        triggerShowdown(
          updated,
          nextPot,
          `${actor.isUser ? "You" : actor.shortName} Called SHOW`,
          seatIdx
        );
        return;
      }

      const stillIn = updated.filter((s) => !s.packed);
      setPot(nextPot);
      setCurrentStake(nextStake);
      setSeats(updated);
      setRaiseDouble(false);

      if (stillIn.length <= 1) {
        triggerShowdown(updated, nextPot, "All Others Packed");
        return;
      }
      if (nextPot >= activeMode.potLimit) {
        triggerShowdown(updated, nextPot, "Pot Limit Reached — Forced Show");
        return;
      }
      // If any remaining player ran out of chips, trigger Showdown cleanly
      if (updated[seatIdx].chips <= 0 && !updated[seatIdx].packed) {
        triggerShowdown(updated, nextPot, `${actor.shortName} All-In Showdown`, seatIdx);
        return;
      }

      const nextTurn = getNextActiveSeat(updated, seatIdx);
      setTurnIndex(nextTurn);
      setTurnTimer(TURN_SECONDS);
      if (nextTurn === 0) {
        soundFX.turnAlert();
        setStatusText("Your Turn: Blind/Chaal, Raise, or Pack");
      } else {
        setStatusText(`${updated[nextTurn].shortName} is deciding...`);
      }
    },
    [
      showdownStage,
      result,
      incomingSideShow,
      seats,
      pot,
      currentStake,
      activeMode,
      jokerCard,
      resolveSideShow,
      triggerShowdown,
    ]
  );

  // ==========================================
  // CLEAN REACT TIMER (User Turn + Side Show Prompt)
  // ==========================================
  const isUserTurn =
    !setupOpen &&
    !result &&
    !showdownStage &&
    !incomingSideShow &&
    turnIndex === 0 &&
    !!seats[0] &&
    !seats[0].packed;

  const isUserClockActive = isUserTurn || !!incomingSideShow;

  useEffect(() => {
    if (!isUserClockActive) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClockActive]);

  useEffect(() => {
    if (!isUserClockActive || turnTimer > 0) return;
    if (incomingSideShow) {
      resolveSideShow(incomingSideShow.requesterIdx, 0, true);
    } else if (isUserTurn) {
      handleAction(0, "PACK");
    }
  }, [
    isUserClockActive,
    turnTimer,
    incomingSideShow,
    isUserTurn,
    resolveSideShow,
    handleAction,
  ]);

  // ==========================================
  // OPPONENTS SMART TEEN PATTI AI LOOP
  // ==========================================
  useEffect(() => {
    if (
      setupOpen ||
      result ||
      showdownStage ||
      incomingSideShow ||
      turnIndex === 0 ||
      !seats[turnIndex]
    ) {
      return;
    }

    const actor = seats[turnIndex];
    const timer = setTimeout(() => {
      const ev = evaluateSeatHand(actor.hand, activeMode.id, jokerCard?.rank);
      const activeSeats = seats.filter((s) => !s.packed);
      const activeCount = activeSeats.length;
      const roll = Math.random();

      // Inspect cards if blind after pot builds or near 4-blind limit
      if (!actor.seen && (actor.blindTurns >= 2 || (pot >= 350 && roll > 0.45))) {
        setSeats((prev) =>
          prev.map((s, i) => (i === turnIndex ? { ...s, seen: true } : s))
        );
      }

      const strongHand =
        activeMode.id === "muflis" ? ev.rank === 1 && ev.score < 104500 : ev.rank >= 3;
      const weakHand =
        activeMode.id === "muflis" ? ev.rank >= 2 : ev.rank === 1;

      // Check Show eligibility (Blind can always show; Seen can show if opponent is Seen)
      const otherSeat = activeSeats.find((s) => s.id !== actor.id);
      const canShowNow =
        activeCount === 2 && (!actor.seen || (otherSeat && otherSeat.seen));

      // Check Side Show eligibility (3+ active & both Seen)
      const prevIdx = getPrevActiveSeat(seats, turnIndex);
      const canSideShowNow =
        activeCount >= 3 &&
        actor.seen &&
        prevIdx !== -1 &&
        seats[prevIdx]?.seen &&
        pot >= 450;

      if (canShowNow && pot >= 500 && roll > 0.45) {
        handleAction(turnIndex, "SHOW");
      } else if (canSideShowNow && !weakHand && roll > 0.72) {
        handleAction(turnIndex, "SIDESHOW");
      } else if (actor.seen && weakHand && currentStake >= 100 && roll > 0.42) {
        handleAction(turnIndex, "PACK");
      } else if (strongHand && currentStake < activeMode.maxStake / 2 && roll > 0.52) {
        handleAction(turnIndex, "CHAAL", true);
      } else {
        handleAction(turnIndex, "CHAAL", false);
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    showdownStage,
    incomingSideShow,
    turnIndex,
    seats,
    pot,
    currentStake,
    activeMode,
    jokerCard,
    handleAction,
  ]);

  const user = seats[0];
  const activeSeats = seats.filter((s) => !s.packed);
  const activeCount = activeSeats.length;
  const prevActiveIdx = seats.length ? getPrevActiveSeat(seats, 0) : -1;
  const canUserSideShow =
    activeCount >= 3 &&
    user?.seen &&
    prevActiveIdx !== -1 &&
    seats[prevActiveIdx]?.seen;

  const otherRemainingSeat =
    activeCount === 2 ? activeSeats.find((s) => !s.isUser) : null;
  // Authentic Teen Patti Show rule: Blind can always Show; Seen can Show when opponent is Seen
  const canUserShow =
    activeCount === 2 &&
    (!user?.seen || (otherRemainingSeat && otherRemainingSeat.seen));

  const effectiveStake = raiseDouble
    ? Math.min(activeMode.maxStake, currentStake * 2)
    : currentStake;
  const userPayAmount = user?.seen ? effectiveStake * 2 : effectiveStake;
  const userEval =
    user && (user.seen || showdownStage)
      ? evaluateSeatHand(user.hand, activeMode.id, jokerCard?.rank)
      : null;

  const renderOppSeat = (opp, seatIdx, align) => {
    if (!opp) return null;
    const isWinner =
      showdownStage === "REVEALING" && showdownSummary?.winner?.id === opp.id;
    const showFaceUp = !!showdownStage && !opp.packed;
    const oppEval = showFaceUp
      ? evaluateSeatHand(opp.hand, activeMode.id, jokerCard?.rank)
      : null;

    return (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={!showdownStage && !incomingSideShow && turnIndex === seatIdx}
        folded={opp.packed}
        winner={isWinner}
        subtitle={`${opp.chips} • ${opp.lastAction}`}
        badgeText={
          oppEval
            ? oppEval.label
            : opp.packed
            ? "PACKED"
            : opp.wasBlindAtShow || !opp.seen
            ? "BLIND"
            : "SEEN"
        }
        badgeTone={
          oppEval
            ? "amber"
            : opp.packed
            ? "rose"
            : opp.seen
            ? "sky"
            : "emerald"
        }
        cardsSlot={
          <div className="flex items-center -space-x-2">
            {opp.hand.map((c) => (
              <PlayingCard
                key={c.id}
                card={c}
                isWild={!!jokerCard && c.rank === jokerCard.rank}
                faceDown={!showFaceUp}
                size="xs"
                animate={showFaceUp ? "animate-deal" : ""}
              />
            ))}
          </div>
        }
      />
    );
  };

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${activeMode.name} • Pot ${pot}/${activeMode.potLimit}`}
      result={result}
      onPlayAgain={() => setSetupOpen(true)}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={WIN_PATTI_MODES}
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
            {/* Table Pot + Joker Cut Card */}
            <div className="flex items-center gap-2">
              <div className="rounded-full bg-black/75 border border-amber-400/70 px-3.5 py-1 flex items-center gap-2 shadow-xl">
                <Coins className="h-4 w-4 text-amber-400" />
                <span className="text-xs sm:text-sm font-black text-amber-300">
                  POT: {pot}
                </span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                  Chaal: {currentStake}
                </span>
              </div>

              {jokerCard && (
                <div className="flex items-center gap-1 rounded-xl bg-black/65 border border-amber-400/50 px-1.5 py-0.5">
                  <PlayingCard card={jokerCard} isWild size="xs" />
                  <span className="text-[8px] font-black text-amber-300 leading-tight">
                    WILD
                    <br />
                    {jokerCard.rank}
                  </span>
                </div>
              )}
            </div>

            {tableNotice && !incomingSideShow && !showdownStage && (
              <div className="rounded-xl bg-black/80 border border-sky-400/50 px-3 py-1 text-[10px] sm:text-xs font-bold text-sky-200 animate-deal">
                {tableNotice}
              </div>
            )}

            {/* Incoming Side Show Accept / Decline Prompt */}
            {incomingSideShow && (
              <div className="rounded-2xl bg-black/90 border-2 border-amber-400 px-4 py-2 space-y-1.5 animate-deal shadow-2xl">
                <p className="text-xs font-black text-amber-300">
                  {seats[incomingSideShow.requesterIdx]?.shortName} wants a Side Show! ({turnTimer}s)
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() =>
                      resolveSideShow(incomingSideShow.requesterIdx, 0, true)
                    }
                    className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1 text-xs font-black text-slate-950"
                  >
                    Accept & Compare
                  </button>
                  <button
                    onClick={() =>
                      resolveSideShow(incomingSideShow.requesterIdx, 0, false)
                    }
                    className="rounded-lg bg-rose-700 hover:bg-rose-600 px-3.5 py-1 text-xs font-black text-white"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {/* Live Showdown Reveal Banner */}
            {showdownStage === "REVEALING" && showdownSummary && (
              <div className="rounded-2xl bg-black/90 border-2 border-amber-400 px-4 py-2 space-y-1 animate-deal shadow-2xl">
                <p className="text-xs sm:text-sm font-black text-amber-300">
                  {showdownSummary.reason} — All Cards Revealed!
                </p>
                <p className="text-[11px] text-white">
                  <strong className="text-emerald-300">
                    {showdownSummary.userWon
                      ? "You"
                      : showdownSummary.winner.shortName}
                  </strong>{" "}
                  won with <strong>{showdownSummary.best.label}</strong>
                </p>
                <button
                  onClick={() => openFinalResultModal(showdownSummary)}
                  className="inline-flex items-center gap-1 rounded-lg gk-btn-primary px-4 py-1 text-[10px] font-black text-white"
                >
                  Continue <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        }
        bottomDock={
          user ? (
            <div
              className={`rounded-2xl bg-black/70 border px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-between gap-2 ${
                showdownStage === "REVEALING" && showdownSummary?.winner?.isUser
                  ? "border-amber-400 ring-1 ring-amber-400"
                  : isUserTurn
                  ? "border-amber-400/70"
                  : "border-white/15"
              }`}
            >
              {/* Left: User 3 Cards (with Direct SEE Overlay) + Status */}
              <div className="flex items-center gap-2.5">
                <div className="relative flex items-center gap-1">
                  {user.hand.map((c) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      isWild={!!jokerCard && c.rank === jokerCard.rank}
                      faceDown={!user.seen && !showdownStage}
                      size="md"
                      animate={showdownStage === "REVEALING" ? "animate-deal" : ""}
                      onClick={!user.seen && !showdownStage ? handleSeeCards : undefined}
                    />
                  ))}
                  {!user.seen && !showdownStage && !user.packed && (
                    <button
                      onClick={handleSeeCards}
                      className="absolute inset-0 m-auto h-7 w-20 rounded-full gk-btn-gold font-black text-[10px] inline-flex items-center justify-center gap-1 shadow-xl"
                    >
                      <Eye className="h-3 w-3" /> SEE
                    </button>
                  )}
                </div>

                <div className="text-[10px] sm:text-xs leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-white">{user.shortName}</span>
                    <span
                      className={`rounded-full px-1.5 py-[1px] text-[8px] font-black ${
                        user.seen
                          ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
                          : "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                      }`}
                    >
                      {user.seen ? "SEEN" : `BLIND ${user.blindTurns}/4`}
                    </span>
                    {isUserTurn && (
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
                  <p className="text-amber-300 font-extrabold">{user.chips} chips</p>
                  {userEval && (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-300">
                      <Sparkles className="h-2.5 w-2.5" /> {userEval.label}
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Compact Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  onClick={() => handleAction(0, "PACK")}
                  disabled={!isUserTurn}
                  className="rounded-lg bg-rose-900/90 hover:bg-rose-700 disabled:opacity-30 border border-rose-500/40 px-3 py-1.5 text-[11px] font-black text-white"
                >
                  PACK
                </button>

                {/* 1x / 2x Chaal-Blind Stepper */}
                <div className="inline-flex items-center rounded-lg bg-emerald-500/15 border border-emerald-400/40 p-[2px]">
                  <button
                    onClick={() => setRaiseDouble(false)}
                    disabled={!isUserTurn || !raiseDouble}
                    className="h-7 w-6 rounded bg-black/40 text-white flex items-center justify-center disabled:opacity-25"
                    title="1x Stake"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => handleAction(0, "CHAAL", raiseDouble)}
                    disabled={!isUserTurn}
                    className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 text-[11px] font-black text-slate-950 mx-0.5"
                  >
                    {user.seen ? "CHAAL" : "BLIND"} {Math.min(user.chips, userPayAmount)}
                    {raiseDouble ? " (2x)" : ""}
                  </button>
                  <button
                    onClick={() => setRaiseDouble(true)}
                    disabled={
                      !isUserTurn ||
                      raiseDouble ||
                      currentStake >= activeMode.maxStake
                    }
                    className="h-7 w-6 rounded bg-black/40 text-amber-300 flex items-center justify-center disabled:opacity-25"
                    title="2x Stake"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                {activeCount >= 3 && (
                  <button
                    onClick={() => handleAction(0, "SIDESHOW")}
                    disabled={!isUserTurn || !canUserSideShow}
                    title={
                      canUserSideShow
                        ? "Request Side Show with previous Seen player"
                        : "Both you & previous player must be Seen"
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-30 px-2.5 py-1.5 text-[11px] font-black text-white"
                  >
                    <Swords className="h-3 w-3" /> SIDE SHOW
                  </button>
                )}

                {activeCount === 2 && (
                  <button
                    onClick={() => handleAction(0, "SHOW")}
                    disabled={!isUserTurn || !canUserShow}
                    title={
                      canUserShow
                        ? "Call Showdown!"
                        : "Opponent is Blind — wait until they See or Pot Limit"
                    }
                    className="rounded-lg gk-btn-primary disabled:opacity-35 px-3.5 py-1.5 text-[11px] font-black text-white"
                  >
                    {canUserShow
                      ? `SHOW (${user.seen ? currentStake * 2 : currentStake})`
                      : "SHOW (Opp Blind)"}
                  </button>
                )}
              </div>
            </div>
          ) : null
        }
      />
    </GameShell>
  );
}
