"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SkipForward } from "lucide-react";
import GameShell from "@/components/GameShell";
import MatchmakingModal from "@/components/MatchmakingModal";
import PlayingCard from "@/components/PlayingCard";
import { useWallet } from "@/context/WalletContext";
import { SUITS, SUIT_SYMBOLS, createDeck, shuffleDeck } from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const BS_VAL = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7,
  "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const VAL_TO_RANK = {
  1: "A", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7",
  8: "8", 9: "9", 10: "10", 11: "J", 12: "Q", 13: "K",
};

function sortBadamHand(hand) {
  const order = { hearts: 0, spades: 1, diamonds: 2, clubs: 3 };
  return [...hand].sort(
    (a, b) => order[a.suit] - order[b.suit] || BS_VAL[a.rank] - BS_VAL[b.rank]
  );
}

function getPlayableBadamCards(hand, board) {
  // First move of the game MUST be 7 of Hearts
  if (!board.hearts) {
    return hand.filter((c) => c.suit === "hearts" && c.rank === "7");
  }
  return hand.filter((c) => {
    const val = BS_VAL[c.rank];
    const row = board[c.suit];
    if (!row) return val === 7;
    return val === row.low - 1 || val === row.high + 1;
  });
}

export default function BadamSattiGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [matching, setMatching] = useState(true);
  const [players, setPlayers] = useState([]);
  const [hands, setHands] = useState([[], [], [], []]);
  const [board, setBoard] = useState({
    hearts: null,
    spades: null,
    diamonds: null,
    clubs: null,
  });
  const [turnIndex, setTurnIndex] = useState(0);
  const [statusText, setStatusText] = useState("Matching Badam Satti table...");
  const [result, setResult] = useState(null);

  const startDeal = useCallback(
    (opps) => {
      deductCoins(game.entryCoins);
      const deck = shuffleDeck(createDeck(Date.now()));
      const dealt = [
        sortBadamHand(deck.slice(0, 13)),
        sortBadamHand(deck.slice(13, 26)),
        sortBadamHand(deck.slice(26, 39)),
        sortBadamHand(deck.slice(39, 52)),
      ];

      // Find who holds the 7 of Hearts (Badam Satti)
      const starter = dealt.findIndex((h) =>
        h.some((c) => c.suit === "hearts" && c.rank === "7")
      );
      const list = [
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

      setPlayers(list);
      setHands(dealt);
      setBoard({ hearts: null, spades: null, diamonds: null, clubs: null });
      setTurnIndex(starter >= 0 ? starter : 0);
      setResult(null);
      setStatusText(
        starter === 0
          ? "You hold 7♥ (Badam Satti)! Play 7♥ to start the table."
          : `${list[starter]?.shortName} holds 7♥ and starts the game...`
      );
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

  const legalUserCards = useMemo(() => {
    if (matching || result || turnIndex !== 0) return [];
    return getPlayableBadamCards(hands[0], board);
  }, [matching, result, turnIndex, hands, board]);

  const legalIds = useMemo(
    () => new Set(legalUserCards.map((c) => c.id)),
    [legalUserCards]
  );

  const executePlay = useCallback(
    (pIdx, card) => {
      soundFX.cardSnap();
      const val = BS_VAL[card.rank];

      const nextBoard = { ...board };
      if (!nextBoard[card.suit]) {
        nextBoard[card.suit] = { low: 7, high: 7 };
      } else {
        nextBoard[card.suit] = {
          low: Math.min(nextBoard[card.suit].low, val),
          high: Math.max(nextBoard[card.suit].high, val),
        };
      }

      const nextHands = hands.map((h, i) =>
        i === pIdx ? h.filter((c) => c.id !== card.id) : h
      );

      setBoard(nextBoard);
      setHands(nextHands);

      // Check immediate empty-hand victory
      if (nextHands[pIdx].length === 0) {
        const userWon = pIdx === 0;
        if (userWon) {
          soundFX.winFanfare();
          recordMatch({ won: true, coinDelta: game.prizeCoins });
        } else {
          soundFX.loseTone();
          recordMatch({ won: false, coinDelta: 0 });
        }

        const ranked = players
          .map((p, i) => {
            const pts = nextHands[i].reduce((sum, c) => sum + BS_VAL[c.rank], 0);
            return {
              name: p.name,
              score:
                nextHands[i].length === 0
                  ? "0 cards (Winner)"
                  : `${nextHands[i].length} cards (${pts} pts)`,
              raw: pts,
              isUser: p.isUser,
            };
          })
          .sort((a, b) => a.raw - b.raw);

        setResult({
          won: userWon,
          title: userWon ? "Badam Satti Winner!" : `${players[pIdx]?.name} Cleared First`,
          subtitle: userWon
            ? "You emptied all 13 cards first!"
            : "Another player finished their sequence first.",
          coinDelta: userWon ? game.prizeCoins : -game.entryCoins,
          scoreboard: ranked,
        });
        return;
      }

      const nextTurn = (pIdx + 1) % 4;
      setTurnIndex(nextTurn);
      if (nextTurn === 0) {
        soundFX.turnAlert();
        setStatusText(
          `${players[pIdx]?.shortName} played ${card.rank}${SUIT_SYMBOLS[card.suit]} — Your turn!`
        );
      } else {
        setStatusText(
          `${players[pIdx]?.shortName} played ${card.rank}${SUIT_SYMBOLS[card.suit]}`
        );
      }
    },
    [board, hands, players, game.entryCoins, game.prizeCoins, recordMatch]
  );

  const handlePass = useCallback(
    (pIdx) => {
      soundFX.chipClick();
      const nextTurn = (pIdx + 1) % 4;
      setTurnIndex(nextTurn);
      setStatusText(
        nextTurn === 0
          ? `${players[pIdx]?.shortName} passed — Your turn!`
          : `${players[pIdx]?.shortName} passed`
      );
      if (nextTurn === 0) soundFX.turnAlert();
    },
    [players]
  );

  // Opponents smooth turn loop
  useEffect(() => {
    if (matching || result || turnIndex === 0) return;

    const timer = setTimeout(() => {
      const hand = hands[turnIndex] || [];
      const playable = getPlayableBadamCards(hand, board);
      if (playable.length === 0) {
        handlePass(turnIndex);
        return;
      }
      // Smart tactical pick: prefer cards farthest from 7 or suits with many cards
      const suitCount = { hearts: 0, spades: 0, diamonds: 0, clubs: 0 };
      hand.forEach((c) => suitCount[c.suit]++);
      const pick = [...playable].sort(
        (a, b) =>
          Math.abs(BS_VAL[b.rank] - 7) +
          suitCount[b.suit] -
          (Math.abs(BS_VAL[a.rank] - 7) + suitCount[a.suit])
      )[0];
      executePlay(turnIndex, pick);
    }, 760);

    return () => clearTimeout(timer);
  }, [matching, result, turnIndex, hands, board, executePlay, handlePass]);

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`Your Cards: ${hands[0]?.length || 0}`}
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

      <div className="flex-1 flex flex-col justify-between rounded-3xl gk-felt-table p-3 sm:p-5 gap-4">
        {/* Opponents */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {players.slice(1).map((opp, idx) => {
            const pIdx = idx + 1;
            const active = turnIndex === pIdx;
            return (
              <div
                key={opp.id}
                className={`rounded-2xl bg-black/45 border px-2.5 py-2 flex items-center gap-2 ${
                  active ? "border-amber-400 animate-turn-ring" : "border-white/10"
                }`}
              >
                <div
                  className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${opp.avatarColor} flex items-center justify-center text-[11px] font-black text-white`}
                >
                  {opp.initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{opp.shortName}</p>
                  <p className="text-[10px] text-amber-300">{hands[pIdx]?.length || 0} cards left</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* 4-Suit Expanding Sequence Lanes */}
        <div className="rounded-2xl bg-black/35 border border-white/10 p-3 sm:p-4 space-y-2.5">
          {["hearts", "spades", "diamonds", "clubs"].map((suit) => {
            const row = board[suit];
            const isRed = suit === "hearts" || suit === "diamonds";
            return (
              <div
                key={suit}
                className="flex items-center justify-between gap-2 rounded-xl bg-black/30 border border-white/10 px-3 py-2"
              >
                <div className="flex items-center gap-2 w-20 shrink-0">
                  <span
                    className={`h-7 w-7 rounded-lg bg-white flex items-center justify-center text-lg font-black ${
                      isRed ? "text-rose-600" : "text-slate-900"
                    }`}
                  >
                    {SUIT_SYMBOLS[suit]}
                  </span>
                  <span className="text-[11px] font-bold uppercase text-slate-200 hidden sm:inline">
                    {suit}
                  </span>
                </div>

                {row ? (
                  <div className="flex-1 flex items-center justify-center gap-2 sm:gap-4 text-xs">
                    <div className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 font-mono font-bold text-sky-300">
                      Low: {VAL_TO_RANK[row.low]}
                      {SUIT_SYMBOLS[suit]}
                      {row.low > 1 && (
                        <span className="text-[10px] text-slate-400 ml-1">
                          (next {VAL_TO_RANK[row.low - 1]})
                        </span>
                      )}
                    </div>
                    <span className="rounded-full bg-amber-400 text-slate-950 font-black px-2.5 py-0.5">
                      7{SUIT_SYMBOLS[suit]}
                    </span>
                    <div className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 font-mono font-bold text-emerald-300">
                      High: {VAL_TO_RANK[row.high]}
                      {SUIT_SYMBOLS[suit]}
                      {row.high < 13 && (
                        <span className="text-[10px] text-slate-400 ml-1">
                          (next {VAL_TO_RANK[row.high + 1]})
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 text-center text-xs text-slate-400 italic">
                    Waiting for 7{SUIT_SYMBOLS[suit]} to unlock lane
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* User Controls & Hand */}
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-black/45 border border-white/10 px-3.5 py-2 text-xs">
            <span className="font-bold text-white">
              {playerName} ({hands[0]?.length || 0} cards)
            </span>
            {turnIndex === 0 && legalUserCards.length === 0 ? (
              <button
                onClick={() => handlePass(0)}
                className="inline-flex items-center gap-1.5 rounded-lg gk-btn-primary px-4 py-1.5 text-xs font-black text-white animate-pulse"
              >
                <SkipForward className="h-3.5 w-3.5" />
                No Valid Move — Pass Turn
              </button>
            ) : (
              <span className="text-amber-300 font-semibold">
                {turnIndex === 0
                  ? `${legalUserCards.length} playable card(s) highlighted`
                  : "Waiting for opponent..."}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center -space-x-3 sm:-space-x-4 pt-1 pb-1 min-h-[96px]">
            {hands[0].map((card) => {
              const valid = legalIds.has(card.id);
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  playable={valid}
                  dimmed={turnIndex === 0 && !valid}
                  className={valid ? "ring-2 ring-amber-400" : ""}
                  onClick={() => valid && executePlay(0, card)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </GameShell>
  );
}
