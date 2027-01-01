"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Coins,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Share2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { soundFX } from "@/lib/soundEngine";
import RewardAdModal from "@/components/RewardAdModal";
import ShareAndFriendsModal from "@/components/ShareAndFriendsModal";

const TICKER_MESSAGES = [
  "Varun Malhotra (Goa) won 2000 Coins in Poker Gamerkie",
  "Neha Verma (Pune) declared 0 pts in Rummy Gamerkie",
  "Rohan Patil (Mumbai) scored Mindi Kot in Dehla Pakad",
  "Aditi Sharma (Delhi) won 720 Coins in Call Break Gamerkie",
  "Karan Joshi (Jaipur) swept 3 Peaks in TriPeaks Solitaire",
];

export default function Navbar() {
  const wallet = useWallet();
  const { coins, playerName, soundMuted, toggleSound } = wallet;

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(playerName || "Gamerkie");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAdModal, setShowAdModal] = useState(false);
  const [shareModalState, setShareModalState] = useState({
    open: false,
    tab: "share",
  });
  const [tickerIdx, setTickerIdx] = useState(0);
  const [onlineCount, setOnlineCount] = useState(22807);

  useEffect(() => {
    setNameInput(playerName || "Gamerkie");
  }, [playerName]);

  useEffect(() => {
    const id = setInterval(() => {
      setTickerIdx((i) => (i + 1) % TICKER_MESSAGES.length);
      setOnlineCount((n) => n + Math.floor(Math.random() * 19) - 9);
    }, 4500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onFs = () =>
      setIsFullscreen(
        !!(document.fullscreenElement || document.webkitFullscreenElement)
      );
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("webkitfullscreenchange", onFs);
    };
  }, []);

  const handleSaveName = () => {
    const clean = nameInput.trim().slice(0, 14) || "Gamerkie";
    const updater = wallet.updatePlayerName || wallet.setPlayerName;
    if (typeof updater === "function") updater(clean);
    setEditingName(false);
    soundFX.chipClick();
  };

  const handleToggleFullscreen = async () => {
    soundFX.chipClick();
    try {
      if (!isFullscreen) {
        const el = document.documentElement;
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      }
    } catch {}
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-rose-500/25 bg-[#12060f]/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-rose-500 to-red-700 flex items-center justify-center font-black text-white text-sm shadow-lg border border-rose-300/40">
              GK
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base font-black tracking-tight text-white">
                  GAMERKIE
                </span>
                <span className="rounded bg-rose-600 px-1.5 py-[1px] text-[9px] font-black text-white">
                  CARDS
                </span>
              </div>
              <p className="text-[10px] text-slate-400">
                Gamerkie Present • 15 Live Card Arenas
              </p>
            </div>
          </Link>

          {/* Center-Right: Share & Play with Friends Online (Image 4 Green Box!) */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                soundFX.chipClick();
                setShareModalState({ open: true, tab: "share" });
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 px-3 py-1.5 text-[11px] font-black text-sky-200 transition"
            >
              <Share2 className="h-3.5 w-3.5 text-sky-300" />
              <span>Share</span>
            </button>

            <button
              onClick={() => {
                soundFX.chipClick();
                setShareModalState({ open: true, tab: "friends" });
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 px-3 py-1.5 text-[11px] font-black text-emerald-200 transition"
            >
              <Users className="h-3.5 w-3.5 text-emerald-300" />
              <span>Friends</span>
            </button>
          </div>

          {/* Right Controls: Name, Watch-Ad Coins, Fullscreen, Sound */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {editingName ? (
              <div className="flex items-center gap-1 rounded-full bg-white/10 border border-amber-400/50 px-2 py-1">
                <input
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveName()}
                  maxLength={14}
                  autoFocus
                  className="w-24 bg-transparent text-xs font-bold text-white outline-none"
                />
                <button
                  onClick={handleSaveName}
                  className="rounded-full bg-emerald-500 p-0.5 text-slate-950"
                >
                  <Check className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setEditingName(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-bold text-white"
              >
                <span>{playerName}</span>
                <Pencil className="h-3 w-3 text-slate-400" />
              </button>
            )}

            {/* Coins Pill -> "+" Opens Watch-Ad Reward Modal! */}
            <div className="flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/45 pl-2.5 pr-1 py-1 text-xs font-extrabold text-amber-300">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
              <button
                onClick={() => {
                  soundFX.chipClick();
                  setShowAdModal(true);
                }}
                title="Watch Ad for +1,500 Coins"
                className="ml-0.5 inline-flex items-center gap-0.5 rounded-full bg-amber-400 hover:bg-amber-300 px-2 py-0.5 text-[9px] font-black text-slate-950 shadow"
              >
                <Plus className="h-2.5 w-2.5" /> AD
              </button>
            </div>

            <button
              onClick={handleToggleFullscreen}
              className="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>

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
          </div>
        </div>

        {/* Live Ticker Sub-Bar */}
        <div className="border-t border-white/5 bg-black/40 px-3 py-1">
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-[1px] text-[9px] font-black text-emerald-300 shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
              <span className="truncate text-slate-300 font-medium">
                {TICKER_MESSAGES[tickerIdx]}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-slate-300 font-bold shrink-0">
              <Users className="h-3 w-3 text-emerald-400" />
              {onlineCount.toLocaleString()} Online
            </span>
          </div>
        </div>
      </header>

      <RewardAdModal open={showAdModal} onClose={() => setShowAdModal(false)} />

      <ShareAndFriendsModal
        open={shareModalState.open}
        initialTab={shareModalState.tab}
        onClose={() => setShareModalState((s) => ({ ...s, open: false }))}
      />
    </>
  );
}
