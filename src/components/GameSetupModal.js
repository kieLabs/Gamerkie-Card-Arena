"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Coins,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Wifi,
  X,
} from "lucide-react";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import { soundFX } from "@/lib/soundEngine";

export default function GameSetupModal({
  game,
  modes = [], // [{ id, name, tag, desc, entryCoins, prizeCoins, opponents }]
  onStartMatch, // ({ mode, opponents }) => void
}) {
  const router = useRouter();
  const { coins, playerName, refillFreeCoins } = useWallet();

  const defaultMode = modes[0] || {
    id: "classic",
    name: "Classic Mode",
    tag: "Standard",
    desc: game.modeTag,
    entryCoins: game.entryCoins,
    prizeCoins: game.prizeCoins,
    opponents: 3,
  };

  const [selectedMode, setSelectedMode] = useState(defaultMode);
  const [stage, setStage] = useState("SELECT"); // SELECT | MATCHING
  const [lockedSeats, setLockedSeats] = useState([]);
  const [phaseText, setPhaseText] = useState("Connecting to Gamerkie Lobby...");
  const [countdown, setCountdown] = useState(null);
  const pickedRef = useRef([]);

  const oppCount =
    typeof selectedMode.opponents === "number" ? selectedMode.opponents : 3;

  const handleCancel = () => {
    soundFX.chipClick();
    router.push("/");
  };

  const handleStartClick = () => {
    soundFX.chipClick();
    if (coins < selectedMode.entryCoins) {
      refillFreeCoins();
    }
    if (oppCount === 0) {
      // Pure Solo mode (e.g., Klondike Solo) starts immediately!
      soundFX.cardDeal();
      onStartMatch({ mode: selectedMode, opponents: [] });
      return;
    }
    setLockedSeats([]);
    setCountdown(null);
    setPhaseText(`Joining ${selectedMode.name} table...`);
    setStage("MATCHING");
  };

  useEffect(() => {
    if (stage !== "MATCHING") return;

    const opponents = pickLiveOpponents(oppCount).map((opp) => ({
      ...opp,
      ping: 16 + Math.floor(Math.random() * 38),
    }));
    pickedRef.current = opponents;

    const timers = [];
    timers.push(
      setTimeout(() => setPhaseText("Matching live players near your rating..."), 280)
    );

    opponents.forEach((opp, idx) => {
      const delay = 520 + idx * 420 + Math.floor(Math.random() * 140);
      timers.push(
        setTimeout(() => {
          soundFX.chipClick();
          setLockedSeats((prev) => [...prev, opp]);
        }, delay)
      );
    });

    const readyTime = 520 + opponents.length * 440 + 350;
    timers.push(
      setTimeout(() => {
        setPhaseText("All seats locked! Dealing cards...");
        setCountdown(2);
      }, readyTime)
    );
    timers.push(setTimeout(() => setCountdown(1), readyTime + 550));
    timers.push(
      setTimeout(() => {
        soundFX.cardDeal();
        onStartMatch({ mode: selectedMode, opponents: pickedRef.current });
      }, readyTime + 1050)
    );

    return () => timers.forEach(clearTimeout);
  }, [stage, oppCount, selectedMode, onStartMatch]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4">
      <div className="w-full max-w-xl rounded-2xl border border-rose-500/35 bg-gradient-to-b from-[#210f1b] to-[#0e060c] p-3.5 sm:p-5 shadow-2xl max-h-[94dvh] overflow-y-auto no-scrollbar">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <h2 className="truncate text-sm sm:text-base font-black text-white">
              {game.title} — {stage === "SELECT" ? "Choose Game Mode" : selectedMode.name}
            </h2>
          </div>
          <button
            onClick={handleCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Back to Lobby"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {stage === "SELECT" ? (
          <div className="mt-3 space-y-3">
            {/* Mode Cards Grid (Landscape-friendly 3-column on wide screens) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {modes.map((m) => {
                const active = selectedMode.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundFX.chipClick();
                      setSelectedMode(m);
                    }}
                    className={`rounded-xl border p-2.5 text-left transition flex flex-col justify-between gap-1.5 ${
                      active
                        ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400"
                        : "border-white/10 bg-white/[0.03] hover:border-rose-500/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-white">{m.name}</span>
                        <span className="rounded bg-rose-600/30 border border-rose-400/40 px-1.5 py-[1px] text-[9px] font-bold text-rose-200">
                          {m.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-300 leading-snug">
                        {m.desc}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/10">
                      <span className="text-slate-400">Entry: {m.entryCoins}</span>
                      <span className="font-black text-amber-300">Win: {m.prizeCoins}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Start Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/45 border border-white/10 px-3 py-2">
              <div className="flex items-center gap-2 text-xs">
                <Coins className="h-4 w-4 text-amber-400" />
                <span className="text-slate-300">
                  Wallet: <strong className="text-amber-300">{coins.toLocaleString()}</strong>
                </span>
                {coins < selectedMode.entryCoins && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    Auto Free Refill Ready
                  </span>
                )}
              </div>

              <button
                onClick={handleStartClick}
                className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-2 text-xs sm:text-sm font-black text-white"
              >
                <Play className="h-4 w-4 fill-current" />
                Play {selectedMode.name}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {/* Live Status Pill */}
            <div className="flex items-center justify-between gap-2 rounded-xl bg-black/45 border border-amber-500/25 px-3 py-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-200">
                <Radio className="h-3.5 w-3.5 animate-pulse text-rose-400" />
                {phaseText}
              </span>
              <span className="font-black text-amber-300 shrink-0">
                Prize: {selectedMode.prizeCoins}
              </span>
            </div>

            {/* Seats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* Your Seat */}
              <div className="rounded-xl border border-amber-400/55 bg-amber-500/10 p-2 flex items-center gap-2">
                <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-amber-400 to-rose-600 flex items-center justify-center font-black text-slate-950 text-xs">
                  {playerName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold text-white">{playerName}</p>
                  <p className="text-[9px] text-amber-300">You • Ready</p>
                </div>
              </div>

              {/* Matched Live Players */}
              {Array.from({ length: oppCount }).map((_, idx) => {
                const seat = lockedSeats[idx];
                if (!seat) {
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-2 flex items-center gap-2"
                    >
                      <div className="h-8 w-8 shrink-0 rounded-full bg-white/10 animate-pulse" />
                      <div className="space-y-1 flex-1">
                        <div className="h-2 w-14 rounded bg-white/10 animate-pulse" />
                        <div className="h-1.5 w-10 rounded bg-white/5 animate-pulse" />
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={seat.id}
                    className="rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-2 flex items-center gap-2 animate-deal"
                  >
                    <div
                      className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${seat.avatarColor} flex items-center justify-center font-black text-white text-[10px]`}
                    >
                      {seat.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-white">
                        {seat.shortName}
                      </p>
                      <div className="flex items-center justify-between text-[9px] text-slate-300">
                        <span className="truncate">{seat.city}</span>
                        <span className="inline-flex items-center gap-0.5 text-emerald-400">
                          <Wifi className="h-2.5 w-2.5" />
                          {seat.ping}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-white/10">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Fair Shuffle • Virtual Coins Only
              </span>
              {countdown !== null ? (
                <span className="font-black text-amber-400 text-xs">
                  Starting in {countdown}...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Sparkles className="h-3 w-3" /> {selectedMode.tag}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
