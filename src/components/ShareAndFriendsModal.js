"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  KeyRound,
  Play,
  Share2,
  Users,
  X,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { soundFX } from "@/lib/soundEngine";

const FRIEND_GAMES = [
  { slug: "rummy-gamerkie", title: "Rummy Gamerkie" },
  { slug: "poker-gamerkie", title: "Poker Gamerkie" },
  { slug: "call-break-gamerkie", title: "Call Break Gamerkie" },
  { slug: "win-patti-gamerkie", title: "Win Patti Gamerkie" },
  { slug: "gin-rummy-gamerkie", title: "Gin Rummy Gamerkie" },
  { slug: "draw-4-gamerkie", title: "Draw 4 Gamerkie" },
  { slug: "spades-gamerkie", title: "Spades Gamerkie" },
  { slug: "21-puzzle-gamerkie", title: "21 Puzzle Gamerkie" },
  { slug: "3-card-flush-gamerkie", title: "3 Card Flush Gamerkie" },
  { slug: "cube-solitaire-gamerkie", title: "Cube Solitaire Gamerkie" },
  { slug: "tripeaks-solitaire-gamerkie", title: "TriPeaks Solitaire Gamerkie" },
  { slug: "3-2-5-gamerkie", title: "3 2 5 Gamerkie" },
  { slug: "dehla-pakad-gamerkie", title: "Dehla Pakad Gamerkie" },
  { slug: "badam-satti-gamerkie", title: "Badam Satti Gamerkie" },
];

function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default function ShareAndFriendsModal({
  open,
  initialTab = "share",
  currentGameSlug = null,
  currentGameTitle = "Gamerkie Card Arena",
  onClose,
}) {
  const router = useRouter();
  const { playerName } = useWallet();

  const [tab, setTab] = useState(initialTab);
  const [selectedSlug, setSelectedSlug] = useState(
    currentGameSlug || FRIEND_GAMES[0].slug
  );
  const [roomCode, setRoomCode] = useState(() => makeRoomCode());
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const getBaseOrigin = () => {
    if (typeof window === "undefined") {
      return "https://kielabs.github.io/Gamerkie-Card-Arena";
    }
    const pathPrefix = window.location.pathname.includes("/Gamerkie-Card-Arena")
      ? "/Gamerkie-Card-Arena"
      : "";
    return `${window.location.origin}${pathPrefix}`;
  };

  const shareUrl = currentGameSlug
    ? `${getBaseOrigin()}/games/${currentGameSlug}/`
    : `${getBaseOrigin()}/`;

  const friendRoomUrl = `${getBaseOrigin()}/games/${selectedSlug}/?room=${roomCode}&host=${encodeURIComponent(
    playerName
  )}`;

  const selectedGameObj =
    FRIEND_GAMES.find((g) => g.slug === selectedSlug) || FRIEND_GAMES[0];

  const triggerNativeShare = async (title, text, url) => {
    soundFX.chipClick();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const openWhatsApp = (text, url) => {
    soundFX.chipClick();
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const copyText = async (val) => {
    soundFX.chipClick();
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleEnterCreatedRoom = () => {
    soundFX.chipClick();
    onClose();
    router.push(
      `/games/${selectedSlug}/?room=${roomCode}&host=${encodeURIComponent(
        playerName
      )}`
    );
  };

  const handleJoinFriendRoom = () => {
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4) return;
    soundFX.chipClick();
    onClose();
    router.push(`/games/${selectedSlug}/?room=${clean}&join=1`);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-md p-3">
      <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-gradient-to-b from-[#23101d] to-[#0e060c] p-4 sm:p-5 shadow-2xl max-h-[92dvh] overflow-y-auto no-scrollbar animate-deal">
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setTab("share")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                tab === "share"
                  ? "bg-rose-600 text-white"
                  : "bg-white/5 text-slate-300 hover:text-white"
              }`}
            >
              <Share2 className="h-3.5 w-3.5" /> Share Game
            </button>
            <button
              onClick={() => setTab("friends")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                tab === "friends"
                  ? "bg-amber-400 text-slate-950"
                  : "bg-white/5 text-slate-300 hover:text-white"
              }`}
            >
              <Users className="h-3.5 w-3.5" /> Play with Friends
            </button>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {tab === "share" ? (
          <div className="mt-3.5 space-y-3 text-center">
            <p className="text-xs sm:text-sm font-bold text-white">
              Share <span className="text-amber-300">{currentGameTitle}</span> with your friends anywhere!
            </p>
            <div className="flex items-center gap-2 rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs text-slate-300">
              <span className="truncate flex-1 text-left font-mono text-[11px]">
                {shareUrl}
              </span>
              <button
                onClick={() => copyText(shareUrl)}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[10px] font-black text-amber-300"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() =>
                  openWhatsApp(
                    `Play ${currentGameTitle} free online on Gamerkie Card Arena!`,
                    shareUrl
                  )
                }
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-black text-white"
              >
                Share on WhatsApp
              </button>
              <button
                onClick={() =>
                  triggerNativeShare(
                    currentGameTitle,
                    `Play ${currentGameTitle} free online on Gamerkie Card Arena!`,
                    shareUrl
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl gk-btn-primary py-2.5 text-xs font-black text-white"
              >
                <Share2 className="h-3.5 w-3.5" /> More Apps
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="font-bold text-slate-300 shrink-0">
                Select Game:
              </label>
              <select
                value={selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value)}
                className="flex-1 rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-amber-400"
              >
                {FRIEND_GAMES.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl bg-emerald-950/40 border border-emerald-400/35 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-emerald-300">
                  Create Private Friend Table
                </span>
                <button
                  onClick={() => setRoomCode(makeRoomCode())}
                  className="text-[10px] font-bold text-amber-300 underline"
                >
                  New Code
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-black/60 border border-white/10 px-3 py-2">
                <span className="font-mono text-base font-black tracking-[0.25em] text-amber-300">
                  {roomCode}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      openWhatsApp(
                        `${playerName} invited you to play ${selectedGameObj.title}! Room Code: ${roomCode}`,
                        friendRoomUrl
                      )
                    }
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[10px] font-black text-white"
                  >
                    WhatsApp
                  </button>
                  <button
                    onClick={() =>
                      triggerNativeShare(
                        `Join ${selectedGameObj.title} Room`,
                        `${playerName} invited you! Room Code: ${roomCode}`,
                        friendRoomUrl
                      )
                    }
                    className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[10px] font-black text-white"
                  >
                    Invite
                  </button>
                </div>
              </div>
              <button
                onClick={handleEnterCreatedRoom}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl gk-btn-gold py-2 text-xs font-black"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Enter Room {roomCode}
              </button>
            </div>

            <div className="rounded-xl bg-white/[0.04] border border-white/15 p-3 space-y-2">
              <span className="inline-flex items-center gap-1 text-xs font-black text-sky-300">
                <KeyRound className="h-3.5 w-3.5" /> Join Friend&apos;s Room Code
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter 6-digit code..."
                  className="flex-1 rounded-lg bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono font-bold uppercase text-white outline-none focus:border-sky-400"
                />
                <button
                  onClick={handleJoinFriendRoom}
                  disabled={joinCode.trim().length < 4}
                  className="rounded-lg gk-btn-primary disabled:opacity-35 px-4 py-2 text-xs font-black text-white"
                >
                  Join
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
