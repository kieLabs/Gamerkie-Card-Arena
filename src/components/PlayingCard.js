"use client";

import { SUIT_SYMBOLS } from "@/lib/cardEngine";

const SIZE_CLASS = {
  xs: "gk-card-xs rounded-[5px]",
  sm: "gk-card-sm rounded-[7px]",
  md: "gk-card-md rounded-[8px]",
  lg: "gk-card-lg rounded-[10px]",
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

  if (faceDown || !card) {
    return (
      <div
        onClick={onClick}
        className={`gk-card shrink-0 relative select-none border border-amber-400/60 bg-gradient-to-br from-rose-800 via-red-950 to-zinc-950 shadow-[0_3px_10px_rgba(0,0,0,0.5)] flex items-center justify-center overflow-hidden ${sizeClass} ${
          onClick ? "cursor-pointer hover:brightness-110" : ""
        } ${animate} ${className}`}
      >
        <div className="absolute inset-[3px] rounded-[4px] border border-amber-300/35 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.24),transparent_70%)]" />
        <span className="relative z-10 font-black tracking-tighter text-amber-300 text-[0.85em]">
          GK
        </span>
      </div>
    );
  }

  if (card.kind === "draw4") {
    const colorStyle = DRAW4_COLORS[card.color] || DRAW4_COLORS.wild;
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick || dimmed}
        className={`gk-card shrink-0 relative select-none border-2 shadow-[0_3px_10px_rgba(0,0,0,0.45)] flex flex-col items-center justify-between p-1 font-black transition-transform duration-150 ${sizeClass} ${colorStyle} ${
          selected ? "-translate-y-2.5 ring-2 ring-amber-300 z-30" : ""
        } ${playable && !dimmed ? "hover:-translate-y-1.5 cursor-pointer" : ""} ${
          dimmed ? "opacity-45 grayscale-[35%] cursor-not-allowed" : ""
        } ${animate} ${className}`}
      >
        <span className="self-start leading-none text-[0.75em]">{card.label}</span>
        <span className="text-[1.45em] font-black leading-none drop-shadow">
          {card.label}
        </span>
        <span className="self-end leading-none text-[0.75em] rotate-180">
          {card.label}
        </span>
      </button>
    );
  }

  // Printed Joker OR Wild Joker Card (Unified Golden Joker Look!)
  const isPrinted = !!card.isPrintedJoker || card.suit === "joker";
  if (isPrinted || isWild) {
    const isRedSuit = card.suit === "hearts" || card.suit === "diamonds";
    const suitSymbol = SUIT_SYMBOLS[card.suit] || "★";
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        className={`gk-card shrink-0 relative select-none bg-gradient-to-b from-amber-100 via-yellow-200 to-amber-300 border-[1.5px] border-amber-500 shadow-[0_3px_10px_rgba(0,0,0,0.45)] flex flex-col justify-between p-[3px] sm:p-1 text-left font-black transition-transform duration-150 ${sizeClass} ${
          selected
            ? "-translate-y-2.5 ring-2 ring-amber-300 z-30"
            : highlight
            ? "ring-2 ring-emerald-400 z-10"
            : ""
        } ${playable && !dimmed ? "hover:-translate-y-1.5 cursor-pointer" : ""} ${
          dimmed ? "opacity-50 cursor-not-allowed" : ""
        } ${animate} ${className}`}
      >
        {/* Top-Left: Star for Printed Joker, or Crisp Rank+Suit for Cut Wild Joker */}
        {isPrinted ? (
          <span className="self-start text-[0.7em] leading-none text-rose-700">★</span>
        ) : (
          <div
            className={`flex flex-col items-center leading-none w-fit ${
              isRedSuit ? "text-rose-600" : "text-slate-900"
            }`}
          >
            <span className="text-[0.82em] font-black leading-none">{card.rank}</span>
            <span className="text-[0.72em] leading-none">{suitSymbol}</span>
          </div>
        )}

        {/* Center Golden Joker Crest */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none leading-none">
          <span className="text-[1.35em]">🃏</span>
          <span className="text-[0.52em] font-black tracking-tighter text-slate-950 mt-[1px]">
            JOKER
          </span>
        </div>

        {/* Bottom-Right Star / Rank */}
        {size !== "xs" &&
          (isPrinted ? (
            <span className="self-end text-[0.7em] leading-none text-rose-700">★</span>
          ) : (
            <div
              className={`flex flex-col items-center leading-none w-fit self-end rotate-180 ${
                isRedSuit ? "text-rose-600" : "text-slate-900"
              }`}
            >
              <span className="text-[0.82em] font-black leading-none">{card.rank}</span>
              <span className="text-[0.72em] leading-none">{suitSymbol}</span>
            </div>
          ))}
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
      className={`gk-card shrink-0 relative select-none bg-gradient-to-b from-white via-white to-slate-100 border shadow-[0_3px_10px_rgba(0,0,0,0.45)] flex flex-col justify-between p-[4px] sm:p-1.5 text-left transition-transform duration-150 ${sizeClass} ${textColor} ${
        selected
          ? "-translate-y-2.5 border-amber-400 ring-2 ring-amber-400 z-30"
          : highlight
          ? "border-emerald-400 ring-2 ring-emerald-400 shadow-emerald-400/35 z-10"
          : playable && !dimmed
          ? "border-slate-300 hover:-translate-y-1.5 hover:border-amber-400 cursor-pointer"
          : "border-slate-300/90"
      } ${dimmed ? "opacity-50 brightness-75 cursor-not-allowed" : ""} ${animate} ${className}`}
    >
      <div className="flex flex-col items-center leading-none w-fit">
        <span className="font-black tracking-tighter leading-none">{card.rank}</span>
        <span className="text-[0.88em] leading-none mt-[1px]">{suitSymbol}</span>
      </div>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="text-[1.7em] opacity-90 leading-none">{suitSymbol}</span>
      </div>

      {size !== "xs" && (
        <div className="flex flex-col items-center leading-none w-fit self-end rotate-180">
          <span className="font-black tracking-tighter leading-none">{card.rank}</span>
          <span className="text-[0.88em] leading-none mt-[1px]">{suitSymbol}</span>
        </div>
      )}
    </button>
  );
}
