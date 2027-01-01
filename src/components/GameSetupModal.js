"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Coins,
  Play,
  Radio,
  Share2,
  ShieldCheck,
  Sparkles,
  Tv,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import { soundFX } from "@/lib/soundEngine";
import RewardAdModal from "@/components/RewardAdModal";

function generateShortCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function GameSetupModal({
  game,
  modes = [],
  onStartMatch,
}) {
  const router = useRouter();
  const { coins, playerName } = useWallet();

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
  const [stage, setStage] = useState("SELECT"); // SELECT | FRIEND_ROOM | MATCHING
  const [roomCode, setRoomCode] = useState("");
  const [joinInput, setJoinInput] = useState("");
  const [hostLabel, setHostLabel] = useState("");
  const [showAdModal, setShowAdModal] = useState(false);

  const [lockedSeats, setLockedSeats] = useState([]);
  const [phaseText, setPhaseText] = useState("Connecting to Gamerkie Lobby...");
  const [countdown, setCountdown] = useState(null);
  const pickedRef = useRef([]);

  // Auto-detect Friend Room Invite Link (?room=XXXXXX&host=Name)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get("room");
    const urlHost = params.get("host");
    if (urlRoom) {
      setRoomCode(urlRoom.toUpperCase());
      setJoinInput(urlRoom.toUpperCase());
      if (urlHost) setHostLabel(urlHost);
      setStage("FRIEND_ROOM");
    }
  }, []);

  const oppCount =
    typeof selectedMode.opponents === "number" ? selectedMode.opponents : 3;

  const handleCancel = () => {
    soundFX.chipClick();
    router.push("/");
  };

  const beginTableMatch = (isFriendTable = false, activeRoom = "") => {
    soundFX.chipClick();
    if (coins < selectedMode.entryCoins) {
      setShowAdModal(true);
      return;
    }
    if (oppCount === 0) {
      soundFX.cardDeal();
      onStartMatch({ mode: selectedMode, opponents: [] });
      return;
    }
    setLockedSeats([]);
    setCountdown(null);
    setPhaseText(
      isFriendTable
        ? `Syncing Private Room ${activeRoom}...`
        : `Searching ${selectedMode.name} table...`
    );
    setStage("MATCHING");
  };

  const handleShareRoomInvite = async () => {
    const code = roomCode || generateShortCode();
    if (!roomCode) setRoomCode(code);
    const origin =
      typeof window !== "undefined"
        ? `${window.location.origin}${
            window.location.pathname.includes("/Gamerkie-Card-Arena")
              ? "/Gamerkie-Card-Arena"
              : ""
          }`
        : "https://kielabs.github.io/Gamerkie-Card-Arena";
    const inviteLink = `${origin}/games/${game.slug}/?room=${code}&host=${encodeURIComponent(
      playerName
    )}`;
    const msg = `${playerName} invited you to ${game.title}! Room Code: ${code}`;

    soundFX.chipClick();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: `${game.title} — Private Room`, text: msg, url: inviteLink });
        return;
      } catch {}
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(`${msg}\n${inviteLink}`)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  useEffect(() => {
    if (stage !== "MATCHING") return;

    const opponents = pickLiveOpponents(oppCount).map((opp, idx) => ({
      ...opp,
      name: idx === 0 && hostLabel ? hostLabel : opp.name,
      shortName: idx === 0 && hostLabel ? hostLabel : opp.shortName,
      initials:
        idx === 0 && hostLabel ? hostLabel.slice(0, 2).toUpperCase() : opp.initials,
      ping: 15 + Math.floor(Math.random() * 34),
    }));
    pickedRef.current = opponents;

    const timers = [];
    timers.push(
      setTimeout(() => setPhaseText("Locking live players onto your table..."), 240)
    );

    opponents.forEach((opp, idx) => {
      const delay = 450 + idx * 360 + Math.floor(Math.random() * 120);
      timers.push(
        setTimeout(() => {
          soundFX.chipClick();
          setLockedSeats((prev) => [...prev, opp]);
        }, delay)
      );
    });

    const readyTime = 450 + opponents.length * 380 + 300;
    timers.push(
      setTimeout(() => {
        setPhaseText("All seats locked! Dealing cards...");
        setCountdown(2);
      }, readyTime)
    );
    timers.push(setTimeout(() => setCountdown(1), readyTime + 500));
    timers.push(
      setTimeout(() => {
        soundFX.cardDeal();
        onStartMatch({ mode: selectedMode, opponents: pickedRef.current });
      }, readyTime + 950)
    );

    return () => timers.forEach(clearTimeout);
  }, [stage, oppCount, selectedMode, hostLabel, onStartMatch]);

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4">
        <div className="w-full max-w-xl rounded-2xl border border-rose-500/35 bg-gradient-to-b from-[#210f1b] to-[#0e060c] p-3.5 sm:p-5 shadow-2xl max-h-[94dvh] overflow-y-auto no-scrollbar">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <h2 className="truncate text-sm sm:text-base font-black text-white">
                {game.title} —{" "}
                {stage === "SELECT"
                  ? "Choose Game Mode"
                  : stage === "FRIEND_ROOM"
                  ? "Play with Friends"
                  : selectedMode.name}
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

          {stage === "SELECT" && (
            <div className="mt-3 space-y-3">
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

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/45 border border-white/10 px-3 py-2">
                <div className="flex items-center gap-2 text-xs">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span className="text-slate-300">
                    Wallet: <strong className="text-amber-300">{coins.toLocaleString()}</strong>
                  </span>
                  {coins < selectedMode.entryCoins && (
                    <button
                      onClick={() => setShowAdModal(true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950"
                    >
                      <Tv className="h-3 w-3" /> Watch Ad (+1500)
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {oppCount > 0 && (
                    <button
                      onClick={() => {
                        soundFX.chipClick();
                        if (!roomCode) setRoomCode(generateShortCode());
                        setStage("FRIEND_ROOM");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/50 px-3 py-2 text-xs font-black text-sky-200"
                    >
                      <Users className="h-3.5 w-3.5" /> Friends
                    </button>
                  )}
                  <button
                    onClick={() => beginTableMatch(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-5 py-2 text-xs sm:text-sm font-black text-white"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Play {selectedMode.name}
                  </button>
                </div>
              </div>
            </div>
          )}

          {stage === "FRIEND_ROOM" && (
            <div className="mt-3 space-y-3">
              <div className="rounded-xl bg-emerald-950/40 border border-emerald-400/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-300">
                    {hostLabel ? `Joining ${hostLabel}'s Room` : "Private Friend Room Code"}
                  </span>
                  <button
                    onClick={() => setStage("SELECT")}
                    className="text-[10px] font-bold text-slate-300 underline"
                  >
                    Back to Modes
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg bg-black/60 border border-white/10 px-3 py-2">
                  <span className="font-mono text-base font-black tracking-[0.22em] text-amber-300">
                    {roomCode || generateShortCode()}
                  </span>
                  <button
                    onClick={handleShareRoomInvite}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-black text-white"
                  >
                    <Share2 className="h-3 w-3" /> Invite Friend
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinInput}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setJoinInput(val);
                      if (val.length >= 4) setRoomCode(val);
                    }}
                    placeholder="Or paste friend's code..."
                    className="flex-1 rounded-lg bg-black/55 border border-white/15 px-3 py-1.5 text-xs font-mono uppercase text-white outline-none focus:border-amber-400"
                  />
                  <button
                    onClick={() => beginTableMatch(true, roomCode || joinInput)}
                    className="inline-flex items-center gap-1.5 rounded-xl gk-btn-gold px-4 py-1.5 text-xs font-black"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Start Room
                  </button>
                </div>
              </div>
            </div>
          )}

          {stage === "MATCHING" && (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-black/45 border border-amber-500/25 px-3 py-1.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-200">
                  <Radio className="h-3.5 w-3.5 animate-pulse text-rose-400" />
                  {phaseText}
                </span>
                <span className="font-black text-amber-300 shrink-0">
                  Prize: {selectedMode.prizeCoins}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-xl border border-amber-400/55 bg-amber-500/10 p-2 flex items-center gap-2">
                  <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-amber-400 to-rose-600 flex items-center justify-center font-black text-slate-950 text-xs">
                    {playerName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-bold text-white">{playerName}</p>
                    <p className="text-[9px] text-amber-300">You • Ready</p>
                  </div>
                </div>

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

      <RewardAdModal open={showAdModal} onClose={() => setShowAdModal(false)} />
    </>
  );
}
