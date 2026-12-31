"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Coins,
  HelpCircle,
  Trophy,
  Volume2,
  VolumeX,
  RotateCcw,
  Home,
  X,
  Maximize2,
  Minimize2,
  Smartphone,
  Smile,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { soundFX } from "@/lib/soundEngine";

const QUICK_REACTIONS = ["🔥 Nice!", "👏 Well Played", "😎 Easy", "😂 Oops!", "⚡ Hurry!"];

export default function GameShell({
  game,
  statusText = "",
  roundLabel = "",
  headerExtra = null,
  result = null,
  onPlayAgain,
  children,
}) {
  const { coins, soundMuted, toggleSound } = useWallet();
  const [showRules, setShowRules] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscapeMode, setIsLandscapeMode] = useState(false);
  const [orientationTip, setOrientationTip] = useState("");
  const [showEmotes, setShowEmotes] = useState(false);
  const [activeToast, setActiveToast] = useState("");

  useEffect(() => {
    const onFsChange = () => {
      const fs = !!(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement
      );
      setIsFullscreen(fs);
      if (!fs) setIsLandscapeMode(false);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  const enterFullscreen = async () => {
    const el = document.documentElement;
    try {
      if (el.requestFullscreen) await el.requestFullscreen();
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      setIsFullscreen(true);
      return true;
    } catch {
      return false;
    }
  };

  const exitFullscreen = async () => {
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      if (screen.orientation && screen.orientation.unlock) {
        try {
          screen.orientation.unlock();
        } catch {}
      }
    } catch {}
    setIsFullscreen(false);
    setIsLandscapeMode(false);
  };

  const handleToggleFullscreen = async () => {
    soundFX.chipClick();
    if (isFullscreen) await exitFullscreen();
    else await enterFullscreen();
  };

  const handleToggleLandscape = async () => {
    soundFX.chipClick();
    if (isLandscapeMode) {
      if (screen.orientation && screen.orientation.unlock) {
        try {
          screen.orientation.unlock();
        } catch {}
      }
      setIsLandscapeMode(false);
      setOrientationTip("");
      return;
    }

    if (!isFullscreen) await enterFullscreen();

    let locked = false;
    if (screen.orientation && typeof screen.orientation.lock === "function") {
      try {
        await screen.orientation.lock("landscape");
        locked = true;
      } catch {
        locked = false;
      }
    }

    setIsLandscapeMode(true);
    if (!locked) {
      setOrientationTip("Phone ko sideways (Landscape) rotate karein!");
      setTimeout(() => setOrientationTip(""), 2800);
    }
  };

  const triggerReaction = (text) => {
    soundFX.chipClick();
    setShowEmotes(false);
    setActiveToast(`You: ${text}`);
    setTimeout(() => setActiveToast(""), 1900);
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#09050a] select-none">
      {/* Ultra-Compact 36px Pro HUD */}
      <header className="shrink-0 z-30 border-b border-rose-500/25 bg-gradient-to-r from-[#1c0815] via-[#12060f] to-[#1c0815]">
        <div className="mx-auto max-w-7xl px-2 py-1 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center justify-center h-7 w-7 rounded-lg bg-white/5 border border-white/10 text-slate-200 hover:bg-rose-600 transition shrink-0"
              title="Back to Lobby"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-[11px] sm:text-xs font-black text-white">
                  {game.title}
                </h1>
                {roundLabel && (
                  <span className="hidden sm:inline-block rounded-full bg-rose-600/25 border border-rose-500/40 px-1.5 py-[1px] text-[9px] font-extrabold text-rose-200 shrink-0">
                    {roundLabel}
                  </span>
                )}
              </div>
              {statusText && (
                <p className="truncate text-[9px] sm:text-[10px] text-amber-300 font-semibold">
                  {statusText}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {headerExtra}

            <div className="flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
              <Coins className="h-3 w-3 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
            </div>

            <button
              onClick={handleToggleLandscape}
              title="Landscape Mode"
              className={`h-7 px-1.5 rounded-lg border flex items-center gap-1 text-[9px] font-black transition ${
                isLandscapeMode
                  ? "bg-amber-400 text-slate-950 border-amber-300"
                  : "bg-white/5 border-white/10 text-slate-200 hover:border-amber-400/50"
              }`}
            >
              <Smartphone className="h-3 w-3 rotate-90" />
              <span className="hidden md:inline">Landscape</span>
            </button>

            <button
              onClick={handleToggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              className={`h-7 w-7 rounded-lg border flex items-center justify-center transition ${
                isFullscreen
                  ? "bg-rose-600 text-white border-rose-400"
                  : "bg-white/5 border-white/10 text-slate-200 hover:border-rose-400/50"
              }`}
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3 w-3" />
              ) : (
                <Maximize2 className="h-3 w-3" />
              )}
            </button>

            <div className="relative">
              <button
                onClick={() => setShowEmotes((v) => !v)}
                className="h-7 w-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-amber-300 hover:bg-white/10"
                aria-label="Table Reactions"
              >
                <Smile className="h-3 w-3" />
              </button>
              {showEmotes && (
                <div className="absolute right-0 mt-1 w-32 rounded-xl border border-amber-400/40 bg-[#1a0b15] p-1 shadow-2xl z-50 space-y-0.5">
                  {QUICK_REACTIONS.map((rx) => (
                    <button
                      key={rx}
                      onClick={() => triggerReaction(rx)}
                      className="w-full rounded-lg px-2 py-1 text-left text-[11px] font-bold text-slate-100 hover:bg-rose-600/30"
                    >
                      {rx}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={toggleSound}
              className="h-7 w-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="Toggle Sound"
            >
              {soundMuted ? (
                <VolumeX className="h-3 w-3 text-rose-400" />
              ) : (
                <Volume2 className="h-3 w-3 text-emerald-400" />
              )}
            </button>

            <button
              onClick={() => setShowRules(true)}
              className="h-7 w-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="How to Play"
            >
              <HelpCircle className="h-3 w-3" />
            </button>
          </div>
        </div>
      </header>

      {(orientationTip || activeToast) && (
        <div className="fixed top-10 left-1/2 -translate-x-1/2 z-40 rounded-full bg-black/90 border border-amber-400/60 px-3.5 py-1 text-[11px] font-black text-amber-300 shadow-xl animate-deal">
          {activeToast || orientationTip}
        </div>
      )}

      {/* Fixed-Viewport Full Table Stage (ZERO Vertical Scroll) */}
      <main className="gk-arena-stage flex-1 min-h-0 w-full mx-auto max-w-7xl px-1 sm:px-2 py-1 flex flex-col overflow-hidden">
        {children}
      </main>

      {/* How to Play Modal */}
      {showRules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#190d16] p-4 shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h2 className="text-sm sm:text-base font-black text-white">
                How to Play {game.title}
              </h2>
              <button
                onClick={() => setShowRules(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
              {game.description}
            </p>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-200">
              {game.rules.map((rule, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-lg bg-white/5 p-2"
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[10px] font-black text-white">
                    {i + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => setShowRules(false)}
              className="mt-3 w-full rounded-xl gk-btn-primary py-2 text-xs font-black text-white"
            >
              Back to Table
            </button>
          </div>
        </div>
      )}

      {/* Landscape-Proof Result Overlay (Never Cuts Off Buttons!) */}
      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#23101c] to-[#10070d] p-3.5 sm:p-5 shadow-2xl animate-deal max-h-[94dvh] overflow-y-auto no-scrollbar">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              {/* Left Column: Trophy + Headline + Coins */}
              <div className="flex flex-col items-center text-center">
                <div
                  className={`flex h-11 w-11 sm:h-14 sm:w-14 items-center justify-center rounded-2xl shadow-lg ${
                    result.won
                      ? "bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950"
                      : "bg-gradient-to-br from-rose-600 to-red-900 text-white"
                  }`}
                >
                  <Trophy className="h-6 w-6 sm:h-8 sm:w-8" />
                </div>

                <h2 className="mt-2 text-base sm:text-xl font-black text-white">
                  {result.title}
                </h2>
                <p className="mt-0.5 text-[11px] sm:text-xs text-slate-300">
                  {result.subtitle}
                </p>

                {typeof result.coinDelta === "number" && (
                  <div
                    className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black ${
                      result.coinDelta >= 0
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                    }`}
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span>
                      {result.coinDelta >= 0
                        ? `+${result.coinDelta} Gamerkie Coins`
                        : `${result.coinDelta} Gamerkie Coins`}
                    </span>
                  </div>
                )}
              </div>

              {/* Right Column: Scoreboard + Action Buttons */}
              <div className="flex flex-col gap-2.5">
                {result.scoreboard && result.scoreboard.length > 0 && (
                  <div className="rounded-xl bg-black/45 border border-white/10 p-2 text-left space-y-1">
                    {result.scoreboard.map((row, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center justify-between rounded-lg px-2 py-1 text-[11px] ${
                          row.isUser
                            ? "bg-amber-500/20 text-amber-200 font-bold"
                            : "text-slate-300"
                        }`}
                      >
                        <span className="truncate pr-2">
                          #{idx + 1} {row.name}
                        </span>
                        <span className="font-mono font-bold shrink-0">
                          {row.score}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-black text-slate-200 hover:bg-white/10"
                  >
                    <Home className="h-3.5 w-3.5" />
                    Lobby
                  </Link>
                  <button
                    onClick={onPlayAgain}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl gk-btn-primary py-2 text-xs font-black text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Play Again
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
