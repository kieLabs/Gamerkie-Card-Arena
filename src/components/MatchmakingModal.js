"use client";

import { useEffect, useRef, useState } from "react";
import { Radio, ShieldCheck, Coins, Wifi, X } from "lucide-react";
import { pickLiveOpponents } from "@/data/players";
import { soundFX } from "@/lib/soundEngine";

export default function MatchmakingModal({
  game,
  opponentCount = 3,
  playerName = "You",
  onMatched,
  onCancel,
}) {
  const [lockedSeats, setLockedSeats] = useState([]);
  const [phaseText, setPhaseText] = useState("Connecting to Gamerkie Lobby...");
  const [countdown, setCountdown] = useState(null);
  const pickedRef = useRef(null);

  useEffect(() => {
    const opponents = pickLiveOpponents(opponentCount).map((opp) => ({
      ...opp,
      ping: 18 + Math.floor(Math.random() * 44),
    }));
    pickedRef.current = opponents;

    const timers = [];
    timers.push(
      setTimeout(() => setPhaseText("Finding players near your rating..."), 350)
    );

    opponents.forEach((opp, idx) => {
      const delay = 650 + idx * 520 + Math.floor(Math.random() * 200);
      timers.push(
        setTimeout(() => {
          soundFX.chipClick();
          setLockedSeats((prev) => [...prev, opp]);
        }, delay)
      );
    });

    const readyTime = 650 + opponents.length * 550 + 450;
    timers.push(
      setTimeout(() => {
        setPhaseText("Table Ready! Dealing cards...");
        setCountdown(2);
      }, readyTime)
    );
    timers.push(
      setTimeout(() => {
        setCountdown(1);
      }, readyTime + 650)
    );
    timers.push(
      setTimeout(() => {
        soundFX.cardDeal();
        onMatched(pickedRef.current);
      }, readyTime + 1250)
    );

    return () => timers.forEach(clearTimeout);
  }, [opponentCount, onMatched]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-gradient-to-b from-[#1e0f18] to-[#0e070c] p-5 shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
            <h2 className="text-base font-black tracking-wide text-white">
              {game.title}
            </h2>
          </div>
          <button
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Cancel matchmaking"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Table Pool Bar */}
        <div className="mt-3 flex items-center justify-between rounded-xl bg-black/40 border border-amber-500/20 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-1.5 text-slate-300">
            <Coins className="h-4 w-4 text-amber-400" />
            <span>
              Entry: <strong className="text-white">{game.entryCoins}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-amber-300 font-bold">
            <span>Prize Pool: {game.prizeCoins} Coins</span>
          </div>
        </div>

        {/* Status Banner */}
        <div className="mt-4 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 border border-rose-500/30 px-3.5 py-1 text-xs font-semibold text-rose-200">
            <Radio className="h-3.5 w-3.5 animate-pulse text-rose-400" />
            <span>{phaseText}</span>
          </div>
        </div>

        {/* Seats Grid */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {/* Your Seat */}
          <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 p-3 flex items-center gap-2.5">
            <div className="h-10 w-10 shrink-0 rounded-full bg-gradient-to-br from-amber-400 to-rose-600 flex items-center justify-center font-black text-slate-950 text-sm">
              {playerName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{playerName}</p>
              <p className="text-[10px] text-amber-300">You • Connected</p>
            </div>
          </div>

          {/* Opponent Seats */}
          {Array.from({ length: opponentCount }).map((_, idx) => {
            const seat = lockedSeats[idx];
            if (!seat) {
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-3 flex items-center gap-2.5"
                >
                  <div className="h-10 w-10 shrink-0 rounded-full bg-white/10 animate-pulse" />
                  <div className="space-y-1.5 w-full">
                    <div className="h-2.5 w-20 rounded bg-white/10 animate-pulse" />
                    <div className="h-2 w-14 rounded bg-white/5 animate-pulse" />
                  </div>
                </div>
              );
            }
            return (
              <div
                key={seat.id}
                className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 flex items-center gap-2.5 animate-deal"
              >
                <div
                  className={`h-10 w-10 shrink-0 rounded-full bg-gradient-to-br ${seat.avatarColor} flex items-center justify-center font-black text-white text-xs shadow`}
                >
                  {seat.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-white">{seat.name}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-300 mt-0.5">
                    <span className="truncate">{seat.city}</span>
                    <span className="inline-flex items-center gap-0.5 text-emerald-400">
                      <Wifi className="h-2.5 w-2.5" />
                      {seat.ping}ms
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Countdown or Fair Play Notice */}
        <div className="mt-4 flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/10">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Certified Fair Shuffle
          </span>
          {countdown !== null ? (
            <span className="font-black text-amber-400 text-sm">
              Starting in {countdown}...
            </span>
          ) : (
            <span>Virtual Coins Only</span>
          )}
        </div>
      </div>
    </div>
  );
}
