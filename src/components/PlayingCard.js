"use client";

import { SUIT_SYMBOLS } from "@/lib/cardEngine";

const SIZE_MAP = {
  xs: "w-10 h-14 text-[10px] rounded-md",
  sm: "w-12 h-[68px] sm:w-14 sm:h-20 text-xs rounded-lg",
  md: "w-14 h-20 sm:w-[68px] sm:h-24 text-sm rounded-lg",
  lg: "w-16 h-24 sm:w-20 sm:h-28 text-base rounded-xl",
};

const DRAW4_COLORS = {
  red: "bg-gradient-to-br from-rose-500 to-red-700 border-rose-300",
  blue: "bg-gradient-to-br from-sky-500 to-blue-700 border-sky-300",
  green: "bg-gradient-to-br from-emerald-500 to-green-700 border-emerald-300",
  yellow: "bg-gradient-to-br from-amber-400 to-yellow-600 border-amber-200 text-slate-950",
  wild: "bg-gradient-to-br from-zinc-800 via-purple-900 to-zinc-950 border-amber-400",
};

export default function PlayingCard({
  card,
  faceDown = false,
  selected = false,
  playable = false,
  dimmed = false,
  isWild = false,
  size = "md",
  onClick,
  className = "",
  animate = "",
}) {
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;

  // Card Back (Gamerkie Crimson-Gold Crest)
  if (faceDown || !card) {
    return (
      <div
        onClick={onClick}
        className={`relative select-none border border-amber-400/50 bg-gradient-to-br from-rose-800 via-red-950 to-zinc-950 shadow-lg flex items-center justify-center overflow-hidden ${sizeClass} ${
          onClick ? "cursor-pointer hover:brightness-110" : ""
        } ${animate} ${className}`}
      >
        <div className="absolute inset-1 rounded border border-amber-300/30 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.18),transparent_70%)]" />
        <div className="relative z-10 flex flex-col items-center justify-center">
          <span className="font-black tracking-tighter text-amber-300 text-[11px] sm:text-xs">
            GK
          </span>
          <span className="text-[7px] uppercase tracking-widest text-rose-200/80">
            ARENA
          </span>
        </div>
      </div>
    );
  }

  // Draw 4 Color & Action Card
  if (card.kind === "draw4") {
    const colorStyle = DRAW4_COLORS[card.color] || DRAW4_COLORS.wild;
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick || dimmed}
        className={`relative select-none border-2 shadow-lg flex flex-col items-center justify-between p-1.5 font-black transition-transform duration-150 ${sizeClass} ${colorStyle} ${
          selected ? "-translate-y-3 ring-2 ring-amber-300" : ""
        } ${playable && !dimmed ? "hover:-translate-y-2 cursor-pointer" : ""} ${
          dimmed ? "opacity-50 grayscale-[40%] cursor-not-allowed" : ""
        } ${animate} ${className}`}
      >
        <span className="self-start leading-none text-[11px]">{card.label}</span>
        <span className="text-lg sm:text-xl font-black drop-shadow">{card.label}</span>
        <span className="self-end leading-none text-[11px] rotate-180">{card.label}</span>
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
      className={`relative select-none bg-gradient-to-b from-white to-slate-100 border shadow-md flex flex-col justify-between p-1 sm:p-1.5 text-left transition-all duration-150 ${sizeClass} ${textColor} ${
        selected
          ? "-translate-y-3 border-amber-400 ring-2 ring-amber-400 shadow-amber-500/30 z-20"
          : playable && !dimmed
          ? "border-slate-300 hover:-translate-y-2 hover:border-amber-400 cursor-pointer"
          : "border-slate-300/90"
      } ${dimmed ? "opacity-50 brightness-75 cursor-not-allowed" : ""} ${animate} ${className}`}
    >
      {/* Top-Left Rank & Suit */}
      <div className="flex flex-col items-center leading-none w-fit">
        <span className="font-extrabold tracking-tight">{card.rank}</span>
        <span className="text-[0.85em] -mt-0.5">{suitSymbol}</span>
      </div>

      {/* Center Pip */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="text-2xl sm:text-3xl opacity-90">{suitSymbol}</span>
      </div>

      {/* Wild Joker Tag (For Rummy) */}
      {isWild && (
        <span className="absolute top-1 right-1 bg-amber-400 text-slate-950 text-[8px] font-black px-1 rounded">
          JKR
        </span>
      )}

      {/* Bottom-Right Mirrored */}
      <div className="flex flex-col items-center leading-none w-fit self-end rotate-180">
        <span className="font-extrabold tracking-tight">{card.rank}</span>
        <span className="text-[0.85em] -mt-0.5">{suitSymbol}</span>
      </div>
    </button>
  );
}
