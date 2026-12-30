"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

  // Auto-Fit Viewport Refs & Scale (Zero Vertical Scroll on Any Mobile Screen)
  const stageRef = useRef(null);
  const contentRef = useRef(null);
  const [fitScale, setFitScale] = useState(1);

  const recomputeFit = useCallback(() => {
    const stage = stageRef.current;
    const content = contentRef.current;
    if (!stage || !content) return;

    const availH = stage.clientHeight - 4;
    const availW = stage.clientWidth - 4;
    if (availH <= 0 || availW <= 0) return;

    // offsetHeight / scrollHeight report unscaled natural layout dimensions
    const naturalH = Math.max(content.offsetHeight, content.scrollHeight);
    const naturalW = Math.max(content.offsetWidth, content.scrollWidth);

    if (naturalH > availH + 2 || naturalW > availW + 2) {
      const sH = availH / naturalH;
      const sW = availW / naturalW;
      const next = Math.max(0.58, Math.min(1, sH, sW));
      setFitScale((prev) => (Math.abs(prev - next) > 0.01 ? next : prev));
    } else {
      setFitScale((prev) => (prev !== 1 ? 1 : prev));
    }
  }, []);

  useEffect(() => {
    let rafId = null;
    const scheduleFit = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(recomputeFit);
    };

    scheduleFit();

    const ro = new ResizeObserver(scheduleFit);
    if (stageRef.current) ro.observe(stageRef.current);
    if (contentRef.current) ro.observe(contentRef.current);

    const mo = new MutationObserver(scheduleFit);
    if (contentRef.current) {
      mo.observe(contentRef.current, { childList: true, subtree: true });
    }

    window.addEventListener("resize", scheduleFit);
    window.addEventListener("orientationchange", scheduleFit);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", scheduleFit);
      window.removeEventListener("orientationchange", scheduleFit);
    };
  }, [recomputeFit]);

  useEffect(() => {
    const onFsChange = () => {
      const fs = !!(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement
      );
      setIsFullscreen(fs);
      if (!fs) setIsLandscapeMode(false);
      setTimeout(recomputeFit, 120);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [recomputeFit]);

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
      setOrientationTip("Phone ko sideways rotate karein — Auto-Fit active hai!");
      setTimeout(() => setOrientationTip(""), 3200);
    }
  };

  const triggerReaction = (text) => {
    soundFX.chipClick();
    setShowEmotes(false);
    setActiveToast(`You: ${text}`);
    setTimeout(() => setActiveToast(""), 2000);
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#0b060a] select-none">
      {/* Compact Pro Arena Top HUD */}
      <header className="shrink-0 z-30 border-b border-rose-500/25 bg-gradient-to-r from-[#1c0916] via-[#130710] to-[#1c0916]">
        <div className="mx-auto max-w-7xl px-2 sm:px-3 py-1.5 flex items-center justify-between gap-1.5">
          {/* Left: Back + Title + Status */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:bg-rose-600 hover:border-rose-500 transition shrink-0"
              title="Back to Lobby"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-xs sm:text-sm font-black text-white leading-tight">
                  {game.title}
                </h1>
                {roundLabel && (
                  <span className="hidden sm:inline-block rounded-full bg-rose-600/25 border border-rose-500/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-200 shrink-0">
                    {roundLabel}
                  </span>
                )}
              </div>
              {statusText && (
                <p className="truncate text-[10px] text-amber-300 font-semibold leading-tight">
                  {statusText}
                </p>
              )}
            </div>
          </div>

          {/* Right HUD Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {headerExtra}

            <div className="flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-2 py-1 text-[10px] sm:text-xs font-extrabold text-amber-300">
              <Coins className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
            </div>

            <button
              onClick={handleToggleLandscape}
              title="Landscape Mode"
              className={`h-8 px-1.5 sm:px-2 rounded-xl border flex items-center gap-1 text-[10px] font-black transition ${
                isLandscapeMode
                  ? "bg-amber-400 text-slate-950 border-amber-300"
                  : "bg-white/5 border-white/10 text-slate-200 hover:border-amber-400/50"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5 rotate-90" />
              <span className="hidden md:inline">Landscape</span>
            </button>

            <button
              onClick={handleToggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              className={`h-8 w-8 rounded-xl border flex items-center justify-center transition ${
                isFullscreen
                  ? "bg-rose-600 text-white border-rose-400"
                  : "bg-white/5 border-white/10 text-slate-200 hover:border-rose-400/50"
              }`}
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="relative">
              <button
                onClick={() => setShowEmotes((v) => !v)}
                className="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-amber-300 hover:bg-white/10"
                aria-label="Table Reactions"
              >
                <Smile className="h-3.5 w-3.5" />
              </button>
              {showEmotes && (
                <div className="absolute right-0 mt-1.5 w-36 rounded-2xl border border-amber-400/40 bg-[#1a0b15] p-1.5 shadow-2xl z-50 space-y-1">
                  {QUICK_REACTIONS.map((rx) => (
                    <button
                      key={rx}
                      onClick={() => triggerReaction(rx)}
                      className="w-full rounded-lg px-2 py-1 text-left text-xs font-bold text-slate-100 hover:bg-rose-600/30"
                    >
                      {rx}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={toggleSound}
              className="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="Toggle Sound"
            >
              {soundMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              )}
            </button>

            <button
              onClick={() => setShowRules(true)}
              className="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="How to Play"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Emote / Orientation Toast */}
      {(orientationTip || activeToast) && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-40 rounded-full bg-black/90 border border-amber-400/60 px-4 py-1 text-xs font-black text-amber-300 shadow-xl animate-deal">
          {activeToast || orientationTip}
        </div>
      )}

      {/* Fixed-Viewport Auto-Fit Table Stage (ZERO Vertical Scroll!) */}
      <main
        ref={stageRef}
        className="gk-arena-stage flex-1 relative w-full overflow-hidden flex justify-center items-start px-1.5 sm:px-3 py-1.5"
      >
        <div
          ref={contentRef}
          style={
            fitScale < 0.995
              ? {
                  transform: `scale(${fitScale})`,
                  transformOrigin: "top center",
                }
              : undefined
          }
          className="w-full max-w-6xl min-h-full flex flex-col"
        >
          {children}
        </div>
      </main>

      {/* How to Play Modal */}
      {showRules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#190d16] p-5 shadow-2xl max-h-[88dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base sm:text-lg font-black text-white">
                How to Play {game.title}
              </h2>
              <button
                onClick={() => setShowRules(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {game.description}
            </p>
            <ul className="mt-3 space-y-2 text-xs sm:text-sm text-slate-200">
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
              className="mt-4 w-full rounded-xl gk-btn-primary py-2.5 text-sm font-bold text-white"
            >
              Got It, Back to Table
            </button>
          </div>
        </div>
      )}

      {/* Match Result Overlay */}
      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-gradient-to-b from-[#23101c] to-[#10070d] p-5 text-center shadow-2xl animate-deal max-h-[90dvh] overflow-y-auto">
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg ${
                result.won
                  ? "bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950"
                  : "bg-gradient-to-br from-rose-600 to-red-900 text-white"
              }`}
            >
              <Trophy className="h-7 w-7" />
            </div>

            <h2 className="mt-3 text-xl font-black text-white">{result.title}</h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">{result.subtitle}</p>

            {typeof result.coinDelta === "number" && (
              <div
                className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-1 text-xs sm:text-sm font-black ${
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
              <div className="mt-3.5 rounded-xl bg-black/40 border border-white/10 p-2.5 text-left space-y-1">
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

            <div className="mt-4 grid grid-cols-2 gap-3">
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
