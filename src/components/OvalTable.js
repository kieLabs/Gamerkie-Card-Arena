"use client";

import { Crown } from "lucide-react";

export function PlayerSeatBadge({
  player,
  subtitle = "",
  badgeText = "",
  badgeTone = "emerald", // emerald | amber | rose | sky
  active = false,
  folded = false,
  winner = false,
  isDealer = false,
  cardsSlot = null,
  align = "center", // center | left | right
}) {
  if (!player) return null;

  const badgeColors = {
    emerald: "bg-emerald-500/25 text-emerald-200 border-emerald-400/40",
    amber: "bg-amber-400/25 text-amber-200 border-amber-400/40",
    rose: "bg-rose-500/25 text-rose-200 border-rose-400/40",
    sky: "bg-sky-500/25 text-sky-200 border-sky-400/40",
  };

  return (
    <div
      className={`relative flex flex-col gap-0.5 pointer-events-auto transition ${
        align === "left"
          ? "items-start"
          : align === "right"
          ? "items-end"
          : "items-center"
      } ${folded ? "opacity-45 grayscale-[30%]" : ""}`}
    >
      {/* Winner Crown Tag */}
      {winner && (
        <span className="rounded-full bg-amber-400 text-slate-950 px-1.5 py-[1px] text-[8px] font-black inline-flex items-center gap-0.5 shadow z-20">
          <Crown className="h-2.5 w-2.5" /> WIN
        </span>
      )}

      {/* Compact Circular Avatar + Name Pill */}
      <div
        className={`flex items-center gap-1.5 rounded-full bg-black/75 backdrop-blur-sm border px-1.5 py-0.5 shadow-lg max-w-[128px] sm:max-w-[155px] ${
          winner
            ? "border-amber-400 ring-2 ring-amber-400"
            : active
            ? "border-amber-400 animate-turn-ring"
            : "border-white/15"
        }`}
      >
        <div
          className={`relative h-6 w-6 sm:h-7 sm:w-7 shrink-0 rounded-full bg-gradient-to-br ${player.avatarColor} flex items-center justify-center text-[9px] sm:text-[10px] font-black text-white shadow`}
        >
          {player.initials}
          {isDealer && (
            <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-amber-400 text-slate-950 text-[7px] font-black flex items-center justify-center border border-black">
              D
            </span>
          )}
        </div>

        <div className="min-w-0 pr-1 leading-tight">
          <p className="truncate text-[10px] sm:text-[11px] font-extrabold text-white">
            {player.shortName}
          </p>
          {subtitle && (
            <p className="truncate text-[8px] sm:text-[9px] font-bold text-amber-300">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Optional Action/Status Pill */}
      {badgeText && (
        <span
          className={`rounded-full border px-1.5 py-[1px] text-[8px] font-black leading-tight ${
            badgeColors[badgeTone] || badgeColors.emerald
          }`}
        >
          {badgeText}
        </span>
      )}

      {/* Optional Compact Cards Preview (Poker / Win Patti / 3 Card Flush / Gin Rummy) */}
      {cardsSlot && <div className="mt-0.5">{cardsSlot}</div>}
    </div>
  );
}

export default function OvalTable({
  feltTheme = "green", // green | blue | purple
  topSeat = null,
  leftSeat = null,
  rightSeat = null,
  center = null,
  bottomDock = null,
  topBanner = null,
}) {
  const feltClass =
    feltTheme === "blue"
      ? "gk-oval-felt-blue"
      : feltTheme === "purple"
      ? "gk-oval-felt-purple"
      : "gk-oval-felt-green";

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col justify-between gap-1 overflow-hidden">
      {/* Main Oval Felt Arena */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center px-1 py-0.5">
        {/* Wood & Gold Oval Rim */}
        <div className="relative w-full h-full max-w-5xl rounded-[54px] sm:rounded-[90px] gk-oval-rim p-[5px] sm:p-[7px] flex">
          {/* Inner Felt Surface */}
          <div
            className={`relative flex-1 w-full h-full rounded-[48px] sm:rounded-[84px] ${feltClass} overflow-hidden flex flex-col justify-between`}
          >
            {/* Subtle Center Watermark */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06]">
              <span className="text-3xl sm:text-5xl font-black tracking-[0.2em] text-amber-200">
                GAMERKIE
              </span>
            </div>

            {/* Optional Top Status/Team Strip */}
            {topBanner && (
              <div className="relative z-20 flex justify-center pt-1 px-4">
                {topBanner}
              </div>
            )}

            {/* Top Opponent Seat */}
            {topSeat && (
              <div className="relative z-20 flex justify-center pt-1 px-2">
                {topSeat}
              </div>
            )}

            {/* Middle Row: Left Seat + Center Pot/Cards + Right Seat */}
            <div className="relative z-10 flex-1 min-h-0 flex items-center justify-between px-1.5 sm:px-4 gap-1">
              <div className="shrink-0 flex items-center justify-start">
                {leftSeat}
              </div>

              <div className="flex-1 min-w-0 flex flex-col items-center justify-center">
                {center}
              </div>

              <div className="shrink-0 flex items-center justify-end">
                {rightSeat}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sleek Bottom Dock: User Cards + Action Buttons (Always visible, zero scroll!) */}
      {bottomDock && (
        <div className="shrink-0 w-full max-w-5xl mx-auto">
          {bottomDock}
        </div>
      )}
    </div>
  );
}
