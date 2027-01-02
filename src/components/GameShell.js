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
  Search,
  Share2,
  Plus,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { soundFX } from "@/lib/soundEngine";
import PlayingCard from "@/components/PlayingCard";
import RewardAdModal from "@/components/RewardAdModal";
import ShareAndFriendsModal from "@/components/ShareAndFriendsModal";

const QUICK_REACTIONS = ["🔥 Nice!", "👏 Well Played", "😎 Easy", "😂 Oops!", "⚡ Hurry!"];

export default function GameShell({
  game,
  statusText = "",
  roundLabel = "",
  headerExtra = null,
  result = null,
  onPlayAgain,
  onSearchTable,
  children,
}) {
  const { coins, soundMuted, toggleSound } = useWallet();
  const [showRules, setShowRules] = useState(false);
  const [showAdModal, setShowAdModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscapeMode, setIsLandscapeMode] = useState(false);
  const [orientationTip, setOrientationTip] = useState("");
  const [showEmotes, setShowEmotes] = useState(false);
  const [activeToast, setActiveToast] = useState("");

  const [dismissedResultRef, setDismissedResultRef] = useState(null);

  useEffect(() => {
    if (!result) setDismissedResultRef(null);
  }, [result]);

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

  const handleSearchTableClick = () => {
    soundFX.chipClick();
    if (result) setDismissedResultRef(result);
    if (typeof onSearchTable === "function") onSearchTable();
    else if (typeof onPlayAgain === "function") onPlayAgain();
  };

  const handlePlayAgainClick = () => {
    soundFX.chipClick();
    if (result) setDismissedResultRef(result);
    if (typeof onPlayAgain === "function") onPlayAgain();
  };

  const showResultOverlay = !!result && result !== dismissedResultRef;

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#09050a] select-none">
      {/* Compact Pro Arena Top HUD */}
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

            <button
              onClick={handleSearchTableClick}
              title="Search New Table / Switch Mode"
              className="h-7 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 flex items-center gap-1 text-[9px] sm:text-[10px] font-black transition"
            >
              <Search className="h-3 w-3 text-emerald-300" />
              <span className="hidden sm:inline">Search Table</span>
            </button>

            <button
              onClick={() => {
                soundFX.chipClick();
                setShowShareModal(true);
              }}
              title="Share & Play with Friends"
              className="h-7 w-7 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 flex items-center justify-center transition"
            >
              <Share2 className="h-3 w-3" />
            </button>

            <div className="flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/45 pl-2 pr-0.5 py-0.5 text-[10px] font-extrabold text-amber-300">
              <Coins className="h-3 w-3 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
              <button
                onClick={() => {
                  soundFX.chipClick();
                  setShowAdModal(true);
                }}
                title="Watch Ad for +1,500 Free Coins"
                className="ml-0.5 h-5 px-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 inline-flex items-center gap-0.5 text-[8px] font-black"
              >
                <Plus className="h-2.5 w-2.5" />
                <span className="hidden md:inline">AD</span>
              </button>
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

      <main className="gk-arena-stage flex-1 min-h-0 w-full mx-auto max-w-7xl px-1 sm:px-2 py-1 flex flex-col overflow-hidden">
        {children}
      </main>

      <RewardAdModal open={showAdModal} onClose={() => setShowAdModal(false)} />

      <ShareAndFriendsModal
        open={showShareModal}
        initialTab="share"
        currentGameSlug={game.slug}
        currentGameTitle={game.title}
        onClose={() => setShowShareModal(false)}
      />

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

      {/* Upgraded Result Overlay with Prominent Right-Side Won/Lost Points Box */}
      {showResultOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 backdrop-blur-md p-2 sm:p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#23101c] to-[#10070d] p-3 sm:p-4 shadow-2xl animate-deal max-h-[95dvh] flex flex-col gap-2.5 overflow-hidden">
            {/* Compact Top Winner Banner */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl shadow-lg ${
                    result.won
                      ? "bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950"
                      : "bg-gradient-to-br from-rose-600 to-red-900 text-white"
                  }`}
                >
                  <Trophy className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm sm:text-lg font-black text-white leading-tight">
                    {result.title}
                  </h2>
                  <p className="truncate text-[10px] sm:text-xs text-slate-300">
                    {result.subtitle}
                  </p>
                </div>
              </div>

              {typeof result.coinDelta === "number" && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] sm:text-xs font-black shrink-0 ${
                    result.coinDelta >= 0
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                  }`}
                >
                  <Coins className="h-3.5 w-3.5" />
                  <span>
                    {result.coinDelta >= 0
                      ? `+${result.coinDelta} Coins`
                      : `${result.coinDelta} Coins`}
                  </span>
                </div>
              )}
            </div>

            {/* Middle Area: Visual Showdown Cards + Prominent Right-Side Points Badge */}
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1.5">
              {result.showdownHands && result.showdownHands.length > 0 ? (
                result.showdownHands.map((playerRow, idx) => (
                  <div
                    key={playerRow.id || idx}
                    className={`rounded-xl border p-2 flex items-center justify-between gap-2.5 ${
                      playerRow.wonDeal
                        ? "bg-emerald-950/60 border-emerald-400/55"
                        : playerRow.isUser
                        ? "bg-amber-500/15 border-amber-400/45"
                        : "bg-black/45 border-white/10"
                    }`}
                  >
                    {/* Left/Center: Name + Arranged Card Groups */}
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center gap-2 min-w-0 text-[11px]">
                        <span className="font-black text-white truncate">
                          #{idx + 1} {playerRow.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-[1px] text-[9px] font-black shrink-0 ${
                            playerRow.wonDeal
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-rose-500/25 text-rose-200 border border-rose-400/30"
                          }`}
                        >
                          {playerRow.statusTag}
                        </span>
                      </div>

                      <div className="flex flex-nowrap items-end gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {(playerRow.groups || []).map((grp, gIdx) => (
                          <div
                            key={gIdx}
                            className="shrink-0 flex flex-col items-center gap-0.5 rounded-lg bg-black/40 px-1 py-0.5 border border-white/10"
                          >
                            <span
                              className={`rounded px-1 text-[7px] font-black leading-tight ${
                                grp.type === "PURE"
                                  ? "bg-emerald-500 text-slate-950"
                                  : grp.type === "SEQ"
                                  ? "bg-sky-400 text-slate-950"
                                  : grp.type === "SET"
                                  ? "bg-violet-400 text-slate-950"
                                  : grp.type === "JOKER"
                                  ? "bg-amber-400 text-slate-950"
                                  : "bg-rose-900/80 text-rose-200"
                              }`}
                            >
                              {grp.type === "PURE"
                                ? "PURE"
                                : grp.type === "SEQ"
                                ? "SEQ"
                                : grp.type === "SET"
                                ? "SET"
                                : grp.type === "JOKER"
                                ? "JOKER"
                                : "PTS"}
                            </span>
                            <div className="flex items-center -space-x-2">
                              {grp.cards.map((c) => (
                                <PlayingCard
                                  key={c.id}
                                  card={c}
                                  isWild={
                                    !!result.wildRank && c.rank === result.wildRank
                                  }
                                  size="xs"
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Right Side (Exact Red-Circle Spot): Big Clear Won / Lost Points Box! */}
                    <div
                      className={`shrink-0 flex flex-col items-center justify-center rounded-xl border px-2.5 py-2 min-w-[82px] sm:min-w-[96px] text-center ${
                        playerRow.wonDeal
                          ? "bg-emerald-500/20 border-emerald-400/60"
                          : "bg-rose-500/15 border-rose-400/35"
                      }`}
                    >
                      <span
                        className={`text-sm sm:text-base font-mono font-black leading-none ${
                          playerRow.wonDeal ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {playerRow.pointsBig || playerRow.pointsLabel}
                      </span>
                      <span
                        className={`mt-1 text-[8px] sm:text-[9px] font-black uppercase tracking-wide ${
                          playerRow.wonDeal ? "text-amber-300" : "text-slate-300"
                        }`}
                      >
                        {playerRow.pointsSub ||
                          (playerRow.wonDeal ? "WON PTS" : "LOST PTS")}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                result.scoreboard &&
                result.scoreboard.length > 0 && (
                  <div className="rounded-xl bg-black/45 border border-white/10 p-2 text-left space-y-1">
                    {result.scoreboard.map((row, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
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
                )
              )}
            </div>

            <div className="shrink-0 grid grid-cols-3 gap-2 pt-1 border-t border-white/10">
              <Link
                href="/"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-black text-slate-200 hover:bg-white/10"
              >
                <Home className="h-3.5 w-3.5" />
                Lobby
              </Link>
              <button
                onClick={handleSearchTableClick}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2 text-xs font-black text-slate-950"
              >
                <Search className="h-3.5 w-3.5" />
                Search Table
              </button>
              <button
                onClick={handlePlayAgainClick}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl gk-btn-primary py-2 text-xs font-black text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
