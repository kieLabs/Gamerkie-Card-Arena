"use client";

import { SUIT_SYMBOLS } from "@/lib/cardEngine";

const SIZE_CLASS = {
  xs: "gk-card-xs rounded-[4px]",
  sm: "gk-card-sm rounded-[6px]",
  md: "gk-card-md rounded-[7px]",
  lg: "gk-card-lg rounded-[9px]",
};

const DRAW4_COLORS = {
  red: "bg-gradient-to-br from-rose-500 to-red-700 border-rose-200 text-white",
  blue: "bg-gradient-to-br from-sky-500 to-blue-700 border-sky-200 text-white",
  green: "bg-gradient-to-br from-emerald-500 to-green-700 border-emerald-200 text-white",
  yellow: "bg-gradient-to-br from-amber-300 to-yellow-500 border-amber-100 text-slate-950",
  wild: "bg-gradient-to-br from-zinc-800 via-purple-900 to-zinc-950 border-amber-400 text-white",
};

export default function PlayingCard({
  card,
  faceDown = false,
  selected = false,
  playable = false,
  dimmed = false,
  isWild = false,
  highlight = false,
  size = "md",
  onClick,
  className = "",
  animate = "",
}) {
  const sizeClass = SIZE_CLASS[size] || SIZE_CLASS.md;

  // Card Back (Gamerkie Crimson Crest)
  if (faceDown || !card) {
    return (
      <div
        onClick={onClick}
        className={`gk-card shrink-0 relative select-none border border-amber-400/55 bg-gradient-to-br from-rose-800 via-red-950 to-zinc-950 shadow-md flex items-center justify-center overflow-hidden ${sizeClass} ${
          onClick ? "cursor-pointer hover:brightness-110" : ""
        } ${animate} ${className}`}
      >
        <div className="absolute inset-[2px] rounded-[3px] border border-amber-300/30 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.22),transparent_70%)]" />
        <span className="relative z-10 font-black tracking-tighter text-amber-300 text-[9px] sm:text-[11px]">
          GK
        </span>
      </div>
    );
  }

  // Draw 4 Color & Action Deck Card
  if (card.kind === "draw4") {
    const colorStyle = DRAW4_COLORS[card.color] || DRAW4_COLORS.wild;
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick || dimmed}
        className={`gk-card shrink-0 relative select-none border-[1.5px] shadow-md flex flex-col items-center justify-between p-0.5 sm:p-1 font-black transition-transform duration-150 ${sizeClass} ${colorStyle} ${
          selected ? "-translate-y-2.5 ring-2 ring-amber-300 z-30" : ""
        } ${playable && !dimmed ? "hover:-translate-y-1.5 cursor-pointer" : ""} ${
          dimmed ? "opacity-45 grayscale-[35%] cursor-not-allowed" : ""
        } ${animate} ${className}`}
      >
        <span className="self-start leading-none text-[8px] sm:text-[10px]">{card.label}</span>
        <span className="text-sm sm:text-base font-black leading-none drop-shadow">
          {card.label}
        </span>
        <span className="self-end leading-none text-[8px] sm:text-[10px] rotate-180">
          {card.label}
        </span>
      </button>
    );
  }

  // Printed Joker Card (For Indian Rummy)
  if (card.isPrintedJoker || card.suit === "joker") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        className={`gk-card shrink-0 relative select-none bg-gradient-to-b from-amber-100 via-yellow-200 to-amber-300 border border-amber-500 shadow-md flex flex-col items-center justify-between p-0.5 sm:p-1 text-rose-700 font-black transition-transform duration-150 ${sizeClass} ${
          selected ? "-translate-y-2.5 ring-2 ring-amber-400 z-30" : ""
        } ${playable && !dimmed ? "hover:-translate-y-1.5 cursor-pointer" : ""} ${
          dimmed ? "opacity-45 cursor-not-allowed" : ""
        } ${animate} ${className}`}
      >
        <span className="self-start text-[8px] leading-none">★</span>
        <div className="flex flex-col items-center leading-none">
          <span className="text-base sm:text-lg">🃏</span>
          <span className="text-[7px] sm:text-[8px] font-black tracking-tighter text-slate-900">
            JOKER
          </span>
        </div>
        <span className="self-end text-[8px] leading-none">★</span>
      </button>
    );
  }

  // Standard 52-Card Playing Card
  const isRed = card.suit === "hearts" || card.suit === "diamonds";
  const suitSymbol = SUIT_SYMBOLS[card.suit] || "♠";
  const textColor = isRed ? "text-rose-600" : "text-slate-900";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`gk-card shrink-0 relative select-none bg-gradient-to-b from-white to-slate-100 border shadow-md flex flex-col justify-between p-[3px] sm:p-1 text-left transition-transform duration-150 ${sizeClass} ${textColor} ${
        selected
          ? "-translate-y-2.5 border-amber-400 ring-2 ring-amber-400 z-30"
          : highlight
          ? "border-emerald-400 ring-2 ring-emerald-400 shadow-emerald-400/30 z-10"
          : playable && !dimmed
          ? "border-slate-300 hover:-translate-y-1.5 hover:border-amber-400 cursor-pointer"
          : "border-slate-300/90"
      } ${dimmed ? "opacity-45 brightness-75 cursor-not-allowed" : ""} ${animate} ${className}`}
    >
      {/* Top-Left Rank & Suit */}
      <div className="flex flex-col items-center leading-none w-fit">
        <span className="font-black tracking-tighter leading-none">{card.rank}</span>
        <span className="text-[0.85em] leading-none">{suitSymbol}</span>
      </div>

      {/* Center Suit Pip */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="text-[1.45em] opacity-85 leading-none">{suitSymbol}</span>
      </div>

      {/* Wild Joker Tag */}
      {isWild && (
        <span className="absolute top-[2px] right-[2px] bg-amber-400 text-slate-950 text-[6px] sm:text-[7px] font-black px-[2px] rounded leading-tight">
          JKR
        </span>
      )}

      {/* Bottom-Right Mirrored (hidden on xs for crispness) */}
      {size !== "xs" && (
        <div className="flex flex-col items-center leading-none w-fit self-end rotate-180">
          <span className="font-black tracking-tighter leading-none">{card.rank}</span>
          <span className="text-[0.85em] leading-none">{suitSymbol}</span>
        </div>
      )}
    </button>
  );
}
