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
    if (isFullscreen) {
      await exitFullscreen();
    } else {
      await enterFullscreen();
    }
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

    // Android Chrome requires fullscreen before locking orientation
    if (!isFullscreen) {
      await enterFullscreen();
    }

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
      setOrientationTip("Phone ko sideways (Landscape) rotate karein — compact view active hai!");
      setTimeout(() => setOrientationTip(""), 3800);
    }
  };

  const triggerReaction = (text) => {
    soundFX.chipClick();
    setShowEmotes(false);
    setActiveToast(`You: ${text}`);
    setTimeout(() => setActiveToast(""), 2200);
  };

  return (
    <div
      className={`min-h-[100dvh] flex flex-col bg-[#0b060a] ${
        isLandscapeMode || isFullscreen ? "h-[100dvh] overflow-y-auto" : ""
      }`}
    >
      {/* Pro Arena Top HUD (Compact in Landscape/Fullscreen) */}
      <header className="sticky top-0 z-30 border-b border-rose-500/25 bg-gradient-to-r from-[#1c0916] via-[#130710] to-[#1c0916] backdrop-blur-md">
        <div
          className={`mx-auto max-w-7xl px-2.5 sm:px-4 flex items-center justify-between gap-2 ${
            isLandscapeMode ? "py-1.5" : "py-2"
          }`}
        >
          {/* Left: Back + Title + Status */}
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:bg-rose-600 hover:border-rose-500 transition shrink-0"
              title="Back to Lobby"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-xs sm:text-base font-black text-white">
                  {game.title}
                </h1>
                {roundLabel && (
                  <span className="hidden sm:inline-block rounded-full bg-rose-600/25 border border-rose-500/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-200 shrink-0">
                    {roundLabel}
                  </span>
                )}
              </div>
              {statusText && (
                <p className="truncate text-[10px] sm:text-[11px] text-amber-300 font-semibold">
                  {statusText}
                </p>
              )}
            </div>
          </div>

          {/* Right: Extra + Coins + Landscape + Fullscreen + Emotes + Sound + Rules */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {headerExtra}

            {/* Coins Pill */}
            <div className="flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-2.5 py-1 text-[11px] sm:text-xs font-extrabold text-amber-300">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
            </div>

            {/* Landscape Mode Toggle */}
            <button
              onClick={handleToggleLandscape}
              title="Landscape Mode"
              className={`h-8 px-2 sm:h-9 sm:px-2.5 rounded-xl border flex items-center gap-1 text-[10px] font-black transition ${
                isLandscapeMode
                  ? "bg-amber-400 text-slate-950 border-amber-300"
                  : "bg-white/5 border-white/10 text-slate-200 hover:border-amber-400/50"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5 rotate-90" />
              <span className="hidden md:inline">Landscape</span>
            </button>

            {/* Fullscreen Toggle */}
            <button
              onClick={handleToggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              className={`h-8 w-8 sm:h-9 sm:w-9 rounded-xl border flex items-center justify-center transition ${
                isFullscreen
                  ? "bg-rose-600 text-white border-rose-400"
                  : "bg-white/5 border-white/10 text-slate-200 hover:border-rose-400/50"
              }`}
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            {/* Quick Table Emotes */}
            <div className="relative">
              <button
                onClick={() => setShowEmotes((v) => !v)}
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-amber-300 hover:bg-white/10"
                aria-label="Table Reactions"
              >
                <Smile className="h-4 w-4" />
              </button>
              {showEmotes && (
                <div className="absolute right-0 mt-2 w-40 rounded-2xl border border-amber-400/40 bg-[#1a0b15] p-1.5 shadow-2xl z-50 space-y-1">
                  {QUICK_REACTIONS.map((rx) => (
                    <button
                      key={rx}
                      onClick={() => triggerReaction(rx)}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-100 hover:bg-rose-600/30"
                    >
                      {rx}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sound */}
            <button
              onClick={toggleSound}
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="Toggle Sound"
            >
              {soundMuted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
            </button>

            {/* Rules */}
            <button
              onClick={() => setShowRules(true)}
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="How to Play"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Orientation Tip / Emote Toast */}
      {(orientationTip || activeToast) && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 rounded-full bg-black/85 border border-amber-400/60 px-4 py-1.5 text-xs font-black text-amber-300 shadow-xl animate-deal">
          {activeToast || orientationTip}
        </div>
      )}

      {/* Main Playable Table Container */}
      <main
        className={`flex-1 mx-auto w-full flex flex-col ${
          isLandscapeMode || isFullscreen
            ? "max-w-full px-2 py-1.5"
            : "max-w-6xl px-2 sm:px-4 py-2.5"
        }`}
      >
        {children}
      </main>

      {/* How to Play Modal */}
      {showRules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#190d16] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-black text-white">
                How to Play {game.title}
              </h2>
              <button
                onClick={() => setShowRules(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              {game.description}
            </p>
            <ul className="mt-4 space-y-2 text-xs sm:text-sm text-slate-200">
              {game.rules.map((rule, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-lg bg-white/5 p-2.5"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[11px] font-black text-white">
                    {i + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => setShowRules(false)}
              className="mt-5 w-full rounded-xl gk-btn-primary py-2.5 text-sm font-bold text-white"
            >
              Got It, Back to Table
            </button>
          </div>
        </div>
      )}

      {/* Match Result Overlay */}
      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-gradient-to-b from-[#23101c] to-[#10070d] p-5 sm:p-6 text-center shadow-2xl animate-deal max-h-[92vh] overflow-y-auto">
            <div
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ${
                result.won
                  ? "bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950"
                  : "bg-gradient-to-br from-rose-600 to-red-900 text-white"
              }`}
            >
              <Trophy className="h-8 w-8" />
            </div>

            <h2 className="mt-3 text-xl sm:text-2xl font-black text-white">
              {result.title}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">{result.subtitle}</p>

            {typeof result.coinDelta === "number" && (
              <div
                className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-black ${
                  result.coinDelta >= 0
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                }`}
              >
                <Coins className="h-4 w-4" />
                <span>
                  {result.coinDelta >= 0
                    ? `+${result.coinDelta} Gamerkie Coins`
                    : `${result.coinDelta} Gamerkie Coins`}
                </span>
              </div>
            )}

            {result.scoreboard && result.scoreboard.length > 0 && (
              <div className="mt-4 rounded-xl bg-black/40 border border-white/10 p-3 text-left space-y-1.5">
                {result.scoreboard.map((row, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      row.isUser
                        ? "bg-amber-500/20 text-amber-200 font-bold"
                        : "text-slate-300"
                    }`}
                  >
                    <span>
                      #{idx + 1} {row.name}
                    </span>
                    <span className="font-mono font-bold">{row.score}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3">
              <Link
                href="/"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-bold text-slate-200 hover:bg-white/10"
              >
                <Home className="h-4 w-4" />
                Lobby
              </Link>
              <button
                onClick={onPlayAgain}
                className="inline-flex items-center justify-center gap-2 rounded-xl gk-btn-primary py-2.5 text-sm font-bold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
