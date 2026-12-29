"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles, Users } from "lucide-react";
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

export default function DehlaPakadGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]); // 0 & 2 = Your Team, 1 & 3 = Opponents
  const [hands, setHands] = useState([[], [], [], []]);
  const [trumpSuit, setTrumpSuit] = useState(null); // Revealed dynamically on first cut!
  const [trickCards, setTrickCards] = useState([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [resolving, setResolving] = useState(false);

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
      setTurnIndex(0);
      setResolving(false);
      setTeamStats({ usTens: 0, themTens: 0, usTricks: 0, themTricks: 0 });
      setResult(null);
      setStatusText("Capture 10s (Dehlas)! Trump reveals automatically on the first suit cut.");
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

      // Dynamic Mindi Cut-Trump Declaration!
      if (!trumpSuit && trickCards.length > 0) {
        const leadSuit = trickCards[0].card.suit;
        if (card.suit !== leadSuit) {
          setTrumpSuit(card.suit);
          setStatusText(
            `TRUMP DECLARED! ${players[pIdx]?.shortName} cut with ${SUIT_SYMBOLS[card.suit]} ${card.suit.toUpperCase()}!`
          );
          soundFX.chipClick();
        }
      }

      setHands((prev) =>
        prev.map((h, i) => (i === pIdx ? h.filter((c) => c.id !== card.id) : h))
      );
      setTrickCards((prev) => {
        const next = [...prev, { playerIndex: pIdx, card }];
        if (next.length === 4) setResolving(true);
        else setTurnIndex((pIdx + 1) % 4);
        return next;
      });
    },
    [trumpSuit, trickCards, players]
  );

  // Resolve 4-card trick & count captured 10s
  useEffect(() => {
    if (!resolving || trickCards.length !== 4) return;

    const winnerIdx = determineTrickWinner(trickCards, trumpSuit).playerIndex;
    const isUs = winnerIdx === 0 || winnerIdx === 2;
    const tensInTrick = trickCards.filter((t) => t.card.rank === "10").length;

    if (tensInTrick > 0) {
      soundFX.winFanfare();
      setStatusText(
        `${players[winnerIdx]?.shortName} captured ${tensInTrick} Dehla (10)!`
      );
    } else {
      setStatusText(`${players[winnerIdx]?.shortName} won the trick`);
    }

    const timer = setTimeout(() => {
      const nextStats = {
        usTens: teamStats.usTens + (isUs ? tensInTrick : 0),
        themTens: teamStats.themTens + (!isUs ? tensInTrick : 0),
        usTricks: teamStats.usTricks + (isUs ? 1 : 0),
        themTricks: teamStats.themTricks + (!isUs ? 1 : 0),
      };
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
          subtitle = "Total sweep! Your partnership captured every single 10!";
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
        if (winnerIdx === 0) {
          soundFX.turnAlert();
          setStatusText("Your turn to lead!");
        }
      }
    }, 850);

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

  // Partner & Opponents smart Dehla logic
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
        // Lead high Ace/King or safe low non-10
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
          // Feed a 10 to winning partner!
          chosen = tenCard;
        } else if (partnerWinning) {
          chosen = [...legal].sort((a, b) => a.value - b.value)[0];
        } else {
          // Try to win the trick if a 10 is on the table or cheaply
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
    }, 700);

    return () => clearTimeout(timer);
  }, [matching, result, resolving, turnIndex, hands, trickCards, trumpSuit, playCard]);

  const cardFor = (idx) => trickCards.find((t) => t.playerIndex === idx)?.card;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={
        trumpSuit
          ? `Trump: ${SUIT_SYMBOLS[trumpSuit]} ${trumpSuit.toUpperCase()}`
          : "Trump: Hidden"
      }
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
        {/* Partnership Dehla Counter */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-2xl bg-emerald-950/75 border border-emerald-400/40 px-3.5 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="font-black text-emerald-300">
                  Your Team (You + {players[2]?.shortName || "Partner"})
                </p>
                <p className="text-[10px] text-slate-300">Tricks: {teamStats.usTricks}</p>
              </div>
            </div>
            <div className="text-right">
              <span className="block text-[9px] text-amber-300 font-bold">DEHLAS</span>
              <span className="text-lg font-mono font-black text-white">{teamStats.usTens}/4</span>
            </div>
          </div>

          <div className="rounded-2xl bg-rose-950/75 border border-rose-400/40 px-3.5 py-2 flex items-center justify-between">
            <div>
              <p className="font-black text-rose-300">
                {players[1]?.shortName || "Opp 1"} & {players[3]?.shortName || "Opp 2"}
              </p>
              <p className="text-[10px] text-slate-300">Tricks: {teamStats.themTricks}</p>
            </div>
            <div className="text-right">
              <span className="block text-[9px] text-rose-300 font-bold">DEHLAS</span>
              <span className="text-lg font-mono font-black text-white">{teamStats.themTens}/4</span>
            </div>
          </div>
        </div>

        {/* Center 4-Seat Table */}
        <div className="flex-1 flex flex-col items-center justify-center gap-2 min-h-[210px]">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-black/55 border border-amber-400/40 px-3.5 py-1 text-[11px] font-black text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            {trumpSuit
              ? `Hukum (Trump): ${SUIT_SYMBOLS[trumpSuit]} ${trumpSuit.toUpperCase()}`
              : "Hukum Hidden — Cut any suit to declare Trump"}
          </div>

          <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-2 w-72 h-52">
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

        {/* User Hand */}
        <div className="flex flex-wrap items-center justify-center -space-x-4 sm:-space-x-5 pt-2 pb-1 min-h-[96px]">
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
    </GameShell>
  );
}
