"use client";

import { useState } from "react";
import { Award, X } from "lucide-react";

const POKER_HAND_RANKINGS = [
  {
    rank: 1,
    name: "Royal Flush",
    desc: "A, K, Q, J, 10 all in the same suit (beats everything).",
    cards: [
      { r: "A", s: "♠" },
      { r: "K", s: "♠" },
      { r: "Q", s: "♠" },
      { r: "J", s: "♠" },
      { r: "10", s: "♠" },
    ],
  },
  {
    rank: 2,
    name: "Straight Flush",
    desc: "Five sequential cards of the same suit.",
    cards: [
      { r: "9", s: "♠" },
      { r: "8", s: "♠" },
      { r: "7", s: "♠" },
      { r: "6", s: "♠" },
      { r: "5", s: "♠" },
    ],
  },
  {
    rank: 3,
    name: "Four of a Kind",
    desc: "Four cards of the same rank plus one kicker.",
    cards: [
      { r: "Q", s: "♠" },
      { r: "Q", s: "♥" },
      { r: "Q", s: "♦" },
      { r: "Q", s: "♣" },
      { r: "7", s: "♠" },
    ],
  },
  {
    rank: 4,
    name: "Full House",
    desc: "Three of a kind plus a pair.",
    cards: [
      { r: "J", s: "♠" },
      { r: "J", s: "♥" },
      { r: "J", s: "♦" },
      { r: "4", s: "♣" },
      { r: "4", s: "♠" },
    ],
  },
  {
    rank: 5,
    name: "Flush",
    desc: "Any five cards of the same suit, not in sequence.",
    cards: [
      { r: "A", s: "♦" },
      { r: "J", s: "♦" },
      { r: "8", s: "♦" },
      { r: "6", s: "♦" },
      { r: "2", s: "♦" },
    ],
  },
  {
    rank: 6,
    name: "Straight",
    desc: "Five sequential cards in mixed suits (Ace high or low, not both).",
    cards: [
      { r: "8", s: "♠" },
      { r: "7", s: "♥" },
      { r: "6", s: "♦" },
      { r: "5", s: "♣" },
      { r: "4", s: "♠" },
    ],
  },
  {
    rank: 7,
    name: "Three of a Kind",
    desc: "Three cards of the same rank plus two side cards.",
    cards: [
      { r: "K", s: "♠" },
      { r: "K", s: "♥" },
      { r: "K", s: "♦" },
      { r: "9", s: "♣" },
      { r: "3", s: "♠" },
    ],
  },
  {
    rank: 8,
    name: "Two Pair",
    desc: "Two different pairs plus one kicker.",
    cards: [
      { r: "10", s: "♠" },
      { r: "10", s: "♥" },
      { r: "6", s: "♦" },
      { r: "6", s: "♣" },
      { r: "A", s: "♠" },
    ],
  },
  {
    rank: 9,
    name: "One Pair",
    desc: "Two cards of the same rank plus three unmatched cards.",
    cards: [
      { r: "A", s: "♠" },
      { r: "A", s: "♥" },
      { r: "9", s: "♦" },
      { r: "5", s: "♣" },
      { r: "2", s: "♠" },
    ],
  },
  {
    rank: 10,
    name: "High Card",
    desc: "No combination made; highest card wins.",
    cards: [
      { r: "A", s: "♠" },
      { r: "J", s: "♥" },
      { r: "8", s: "♦" },
      { r: "5", s: "♣" },
      { r: "2", s: "♠" },
    ],
  },
];

const CALL_BREAK_RANKS = [
  {
    title: "Spades (♠) Trump — Highest Power",
    desc: "Any Spade beats Hearts, Diamonds, and Clubs. Ace of Spades beats everything.",
    cards: [
      { r: "A", s: "♠" },
      { r: "K", s: "♠" },
      { r: "Q", s: "♠" },
      { r: "J", s: "♠" },
      { r: "10", s: "♠" },
    ],
  },
  {
    title: "Over-Trump Rule",
    desc: "If a Spade is already played on the table, you must play a higher Spade when cutting.",
    cards: [
      { r: "9", s: "♠" },
      { r: "8", s: "♠" },
      { r: "7", s: "♠" },
      { r: "5", s: "♠" },
      { r: "2", s: "♠" },
    ],
  },
  {
    title: "Lead Suit Priority (No Trump Played)",
    desc: "Highest card of the starting suit wins (A > K > Q > J > 10 ... > 2).",
    cards: [
      { r: "A", s: "♥" },
      { r: "K", s: "♥" },
      { r: "Q", s: "♥" },
      { r: "J", s: "♥" },
      { r: "10", s: "♥" },
    ],
  },
];

function MiniRankCard({ r, s }) {
  const isRed = s === "♥" || s === "♦";
  return (
    <span
      className={`inline-flex flex-col items-center justify-between w-6 h-8 sm:w-7 sm:h-9 rounded-[4px] bg-white border border-slate-300 shadow-sm px-0.5 py-[2px] leading-none font-black shrink-0 ${
        isRed ? "text-rose-600" : "text-slate-900"
      }`}
    >
      <span className="text-[9px] sm:text-[10px] tracking-tighter">{r}</span>
      <span className="text-[10px] sm:text-[11px]">{s}</span>
    </span>
  );
}

export default function HandRankingModal({
  open,
  onClose,
  showCallBreakTab = false,
}) {
  const [tab, setTab] = useState("hands"); // "hands" | "callbreak"

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-amber-400/50 bg-gradient-to-b from-[#210f1b] to-[#0e060c] p-3 sm:p-4 shadow-2xl max-h-[90dvh] flex flex-col gap-2 animate-deal"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between border-b border-white/10 pb-2 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="h-4 w-4 text-amber-400 shrink-0" />
            <h2 className="text-xs sm:text-sm font-black text-amber-300 truncate">
              Winning Cards — Hand Ranking
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {showCallBreakTab && (
              <div className="flex items-center rounded-lg bg-white/5 p-0.5 border border-white/10 text-[9px] font-black">
                <button
                  type="button"
                  onClick={() => setTab("hands")}
                  className={`rounded-md px-2 py-0.5 transition ${
                    tab === "hands"
                      ? "bg-amber-400 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  Hand Ranks
                </button>
                <button
                  type="button"
                  onClick={() => setTab("callbreak")}
                  className={`rounded-md px-2 py-0.5 transition ${
                    tab === "callbreak"
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  ♠ Trump
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close Hand Ranking"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Compact Cards List */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1.5 pr-0.5">
          {tab === "hands"
            ? POKER_HAND_RANKINGS.map((item) => (
                <div
                  key={item.rank}
                  className="rounded-xl bg-black/50 border border-white/10 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400/20 border border-amber-400/50 text-[9px] font-black text-amber-300">
                        {item.rank}
                      </span>
                      <span className="text-[11px] sm:text-xs font-black text-white">
                        {item.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[9px] sm:text-[10px] text-slate-300 leading-snug">
                      {item.desc}
                    </p>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {item.cards.map((c, idx) => (
                      <MiniRankCard key={idx} r={c.r} s={c.s} />
                    ))}
                  </div>
                </div>
              ))
            : CALL_BREAK_RANKS.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-black/50 border border-emerald-400/25 px-2.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="text-[11px] sm:text-xs font-black text-emerald-300">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[9px] sm:text-[10px] text-slate-300 leading-snug">
                      {item.desc}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {item.cards.map((c, cIdx) => (
                      <MiniRankCard key={cIdx} r={c.r} s={c.s} />
                    ))}
                  </div>
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}
