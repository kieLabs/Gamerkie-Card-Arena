"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Eye, Users, X } from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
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

const SPADES_MODES = [
  {
    id: "classic250",
    name: "Classic 250",
    tag: "2v2 • Popular",
    desc: "Standard partnership Spades! Race to 250 points with Blind Nil & Bags.",
    entryCoins: 300,
    prizeCoins: 580,
    opponents: 3,
    target: 250,
  },
  {
    id: "quick150",
    name: "Quick 150",
    tag: "2v2 • Fast",
    desc: "Fast partnership Spades to 150 points for quick coin wins.",
    entryCoins: 200,
    prizeCoins: 380,
    opponents: 3,
    target: 150,
  },
  {
    id: "pro500",
    name: "Pro 500",
    tag: "2v2 • Pro",
    desc: "Full tournament Spades to 500 points with strict 10-Bag penalty.",
    entryCoins: 500,
    prizeCoins: 980,
    opponents: 3,
    target: 500,
  },
];

const TURN_SECONDS = 20;

function estimateSpadesBid(hand) {
  let bid = 0;
  const spades = hand.filter((c) => c.suit === "spades");
  hand.forEach((c) => {
    if (c.value === 14) bid += 0.9;
    else if (c.value === 13) bid += 0.55;
    else if (c.suit === "spades" && c.value >= 11) bid += 0.72;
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

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(SPADES_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [roundStarter, setRoundStarter] = useState(0);
  const [phase, setPhase] = useState("BIDDING");
  const [cardsRevealed, setCardsRevealed] = useState(false);
  const [userBlindNil, setUserBlindNil] = useState(false);

  const [hands, setHands] = useState([[], [], [], []]);
  const [bids, setBids] = useState([null, null, null, null]);
  const [biddingIdx, setBiddingIdx] = useState(0);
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
  const [statusText, setStatusText] = useState("Choose a Spades mode...");
  const [result, setResult] = useState(null);

  const dealRound = useCallback((rNum, starter, tablePlayers) => {
    const deck = shuffleDeck(createDeck(rNum * 31));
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
    setSpadesBroken(false);
    setCardsRevealed(false);
    setUserBlindNil(false);
    setRound(rNum);
    setRoundStarter(starter);
    setBiddingIdx(starter);
    setTurnIndex(starter);
    setTurnTimer(TURN_SECONDS);
    setPhase("BIDDING");
    setResolving(false);
    setRoundNote("");
    setStatusText(
      starter === 0
        ? `Round ${rNum}: Call Blind Nil (±200) or See Cards to Bid!`
        : `Round ${rNum}: ${tablePlayers[starter]?.shortName} is bidding...`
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
      setTeamScores({ us: 0, them: 0, usBags: 0, themBags: 0 });
      setResult(null);
      setSetupOpen(false);
      dealRound(1, 0, list);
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
    (pIdx, val, isBlindNil = false) => {
      soundFX.chipClick();
      if (pIdx === 0) {
        setCardsRevealed(true);
        setUserBlindNil(isBlindNil);
      }
      const nextBids = bids.map((b, i) => (i === pIdx ? val : b));
      setBids(nextBids);

      if (nextBids.every((b) => b !== null)) {
        setPhase("PLAYING");
        setTurnIndex(roundStarter);
        setTurnTimer(TURN_SECONDS);
        if (roundStarter === 0) {
          soundFX.turnAlert();
          setStatusText("All bids locked! Your turn to lead.");
        } else {
          setStatusText(
            `All bids locked! ${players[roundStarter]?.shortName} leads...`
          );
        }
      } else {
        const nextBidder = (pIdx + 1) % 4;
        setBiddingIdx(nextBidder);
        setTurnTimer(TURN_SECONDS);
        if (nextBidder === 0) {
          soundFX.turnAlert();
          setStatusText("Your turn to bid! Blind Nil or See Cards?");
        } else {
          setStatusText(`${players[nextBidder]?.shortName} is bidding...`);
        }
      }
    },
    [bids, roundStarter, players]
  );

  useEffect(() => {
    if (setupOpen || result || phase !== "BIDDING" || biddingIdx === 0) return;
    if (bids[biddingIdx] !== null) return;
    const t = setTimeout(() => {
      submitBid(biddingIdx, estimateSpadesBid(hands[biddingIdx] || []));
    }, 520);
    return () => clearTimeout(t);
  }, [setupOpen, result, phase, biddingIdx, bids, hands, submitBid]);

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

  const currentLeader = useMemo(() => {
    if (!trickCards.length) return null;
    return determineTrickWinner(trickCards, "spades");
  }, [trickCards]);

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

  const isUserClock =
    !setupOpen &&
    !result &&
    !resolving &&
    ((phase === "BIDDING" && biddingIdx === 0 && bids[0] === null) ||
      (phase === "PLAYING" && turnIndex === 0));

  useEffect(() => {
    if (!isUserClock) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClock]);

  useEffect(() => {
    if (!isUserClock || turnTimer > 0) return;
    if (phase === "BIDDING" && biddingIdx === 0) {
      submitBid(0, estimateSpadesBid(hands[0] || []), false);
    } else if (phase === "PLAYING" && turnIndex === 0 && legalCards.length > 0) {
      playCard(0, legalCards[0]);
    }
  }, [
    isUserClock,
    turnTimer,
    phase,
    biddingIdx,
    turnIndex,
    hands,
    legalCards,
    submitBid,
    playCard,
  ]);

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
          `Your Team: ${usRes.delta >= 0 ? "+" : ""}${usRes.delta}${
            usRes.bagPenalty ? " (-100 Bags)" : ""
          } | Opponents: ${themRes.delta >= 0 ? "+" : ""}${themRes.delta}`
        );

        const targetReached =
          (updated.us >= activeMode.target || updated.them >= activeMode.target) &&
          updated.us !== updated.them;

        if (targetReached) {
          const userWon = updated.us > updated.them;
          if (userWon) {
            soundFX.winFanfare();
            recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
          } else {
            soundFX.loseTone();
            recordMatch({ won: false, coinDelta: 0 });
          }
          setResult({
            won: userWon,
            title: userWon ? "Spades Partnership Victory!" : "Opponents Won",
            subtitle: `Target ${activeMode.target} reached in ${round} round(s)!`,
            coinDelta: userWon ? activeMode.prizeCoins : -activeMode.entryCoins,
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
    }, 780);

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
    activeMode,
    round,
    playerName,
    recordMatch,
  ]);

  useEffect(() => {
    if (setupOpen || result || phase !== "PLAYING" || resolving || turnIndex === 0) {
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
    }, 640);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    phase,
    resolving,
    turnIndex,
    hands,
    trickCards,
    spadesBroken,
    bids,
    playCard,
  ]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;

  const renderSeat = (p, idx, align, isPartner = false) => {
    if (!p) return null;
    const bidLabel =
      bids[idx] === null ? "..." : bids[idx] === 0 ? "NIL" : bids[idx];
    return (
      <PlayerSeatBadge
        player={p}
        align={align}
        active={
          (phase === "BIDDING" && biddingIdx === idx) ||
          (phase === "PLAYING" && turnIndex === idx && !resolving)
        }
        subtitle={`Bid: ${bidLabel} • Won: ${tricksWon[idx]}`}
        badgeText={
          bids[idx] !== null
            ? `${isPartner ? "PARTNER" : "RIVAL"} • BID ${bidLabel}`
            : isPartner
            ? "PARTNER"
            : "RIVAL"
        }
        badgeTone={isPartner ? "emerald" : "rose"}
      />
    );
  };

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`R${round} • Target ${activeMode.target}`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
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
          modes={SPADES_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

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
        topBanner={
          <div className="flex items-center gap-2 text-[10px] font-black">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/85 border border-emerald-400/45 px-2.5 py-0.5 text-emerald-300">
              <Users className="h-3 w-3" /> Us: {teamScores.us}/{activeMode.target} (B:{teamScores.usBags})
            </span>
            <span className="rounded-full bg-rose-950/85 border border-rose-400/45 px-2.5 py-0.5 text-rose-300">
              Them: {teamScores.them}/{activeMode.target} (B:{teamScores.themBags})
            </span>
          </div>
        }
        topSeat={renderSeat(players[2], 2, "center", true)}
        leftSeat={renderSeat(players[1], 1, "left", false)}
        rightSeat={renderSeat(players[3], 3, "right", false)}
        center={
          phase === "BIDDING" ? (
            biddingIdx === 0 && bids[0] === null ? (
              <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-black/88 border border-amber-400/70 p-2.5 text-center animate-deal">
                <p className="text-[11px] font-black text-amber-300">
                  Spades Bid — Round {round}
                </p>
                {!cardsRevealed ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => submitBid(0, 0, true)}
                      className="rounded-lg gk-btn-gold py-2 text-[11px] font-black"
                    >
                      BLIND NIL (±200)
                    </button>
                    <button
                      onClick={() => {
                        soundFX.cardDeal();
                        setCardsRevealed(true);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-lg gk-btn-primary py-2 text-[11px] font-black text-white"
                    >
                      <Eye className="h-3.5 w-3.5" /> See Cards
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 grid grid-cols-5 gap-1">
                    <button
                      onClick={() => submitBid(0, 0, false)}
                      className="rounded-lg gk-btn-gold py-1.5 text-[10px] font-black"
                    >
                      NIL
                    </button>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
                      <button
                        key={b}
                        onClick={() => submitBid(0, b, false)}
                        className="rounded-lg gk-btn-primary py-1.5 text-xs font-black text-white"
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-full bg-black/75 border border-amber-400/50 px-4 py-1.5 text-xs font-bold text-amber-200 animate-pulse">
                {players[biddingIdx]?.shortName} is bidding...
              </div>
            )
          ) : phase === "SUMMARY" ? (
            <div className="rounded-2xl bg-black/88 border border-amber-400/60 px-4 py-3 text-center animate-deal max-w-sm">
              <p className="text-xs sm:text-sm font-black text-amber-300">
                Round {round} Complete
              </p>
              <p className="mt-1 text-[10px] sm:text-xs text-emerald-200">
                {roundNote}
              </p>
              <button
                onClick={() => dealRound(round + 1, round % 4, players)}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-4 py-1.5 text-xs font-black text-white"
              >
                Round {round + 1} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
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
              <div className="col-start-2 row-start-2 text-center leading-tight">
                <span className="text-xl text-white/25 block leading-none">♠</span>
                <span className="text-[7px] text-amber-300/80 font-bold">
                  {spadesBroken ? "BROKEN" : "LOCKED"}
                </span>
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
          )
        }
        bottomDock={
          <div className="rounded-2xl bg-black/65 border border-white/10 px-2 py-1 flex flex-col">
            <div className="flex items-center justify-between text-[10px] sm:text-xs px-1">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">{playerName}</span>
                <span className="rounded-full bg-amber-400/20 border border-amber-400/50 px-2 py-[1px] text-[9px] font-black text-amber-300">
                  BID: {bids[0] === null ? "-" : bids[0] === 0 ? "NIL" : bids[0]}
                </span>
                {userBlindNil && (
                  <span className="rounded bg-amber-400 text-slate-950 px-1 text-[8px] font-black">
                    BLIND
                  </span>
                )}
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
                Won {tricksWon[0]}/{bids[0] === null ? "-" : bids[0] === 0 ? "Nil" : bids[0]}
              </span>
            </div>

            <div className="gk-hand-row">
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
        }
      />
    </GameShell>
  );
}
