"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Coins,
  Flame,
  Gift,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Edit3,
  Check,
} from "lucide-react";
import { GAMES_CATALOG, GAME_CATEGORIES } from "@/data/gamesCatalog";
import { ONLINE_PLAYERS_POOL, getLivePlayerCount } from "@/data/players";
import { useWallet } from "@/context/WalletContext";

export default function GamerkieLobbyPage() {
  const {
    coins,
    playerName,
    setPlayerName,
    canClaimDaily,
    claimDailyBonus,
    refillFreeCoins,
    soundMuted,
    toggleSound,
    stats,
  } = useWallet();

  const [activeCategory, setActiveCategory] = useState("all");
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [onlineCounts, setOnlineCounts] = useState({});
  const [tickerIndex, setTickerIndex] = useState(0);

  // Live Winner Ticker items from our 216 real players pool
  const recentWinners = useMemo(() => {
    return Array.from({ length: 18 }).map((_, i) => {
      const p = ONLINE_PLAYERS_POOL[(i * 11) % ONLINE_PLAYERS_POOL.length];
      const g = GAMES_CATALOG[i % GAMES_CATALOG.length];
      return {
        player: p.name,
        city: p.city,
        game: g.title,
        prize: g.prizeCoins,
      };
    });
  }, []);

  useEffect(() => {
    const initial = {};
    GAMES_CATALOG.forEach((g) => {
      initial[g.slug] = getLivePlayerCount(g.baseOnline);
    });
    setOnlineCounts(initial);

    const tick = setInterval(() => {
      setTickerIndex((prev) => (prev + 1) % recentWinners.length);
    }, 3400);

    return () => clearInterval(tick);
  }, [recentWinners.length]);

  const filteredGames = useMemo(() => {
    if (activeCategory === "all") return GAMES_CATALOG;
    return GAMES_CATALOG.filter((g) => g.category === activeCategory);
  }, [activeCategory]);

  const totalOnline = useMemo(() => {
    const sum = Object.values(onlineCounts).reduce((a, b) => a + b, 0);
    return sum > 0 ? sum : 16480;
  }, [onlineCounts]);

  const handleSaveName = () => {
    if (draftName.trim()) setPlayerName(draftName.trim());
    setEditingName(false);
  };

  const currentTicker = recentWinners[tickerIndex];

  return (
    <div className="min-h-screen flex flex-col bg-[#0b060a]">
      {/* Top Arena Navigation */}
      <header className="sticky top-0 z-30 border-b border-rose-500/25 bg-[#140911]/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand Crest */}
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-rose-500 via-red-600 to-rose-900 flex items-center justify-center shadow-lg shadow-rose-600/30 border border-amber-400/40">
              <span className="font-black text-amber-300 text-lg tracking-tighter">
                GK
              </span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base sm:text-lg font-black tracking-tight text-white">
                  GAMERKIE
                </span>
                <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-white">
                  CARDS
                </span>
              </div>
              <p className="text-[10px] text-slate-400 tracking-wide">
                Gamerkie Present • Free Skill Arena
              </p>
            </div>
          </Link>

          {/* Right HUD Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Player Tag */}
            <div className="hidden md:flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs">
              {editingName ? (
                <>
                  <input
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSaveName()}
                    maxLength={18}
                    autoFocus
                    className="w-28 bg-black/50 rounded px-1.5 py-0.5 text-white outline-none border border-amber-400/60"
                  />
                  <button
                    onClick={handleSaveName}
                    className="text-emerald-400 hover:text-emerald-300"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <span className="font-bold text-slate-200">{playerName}</span>
                  <button
                    onClick={() => {
                      setDraftName(playerName);
                      setEditingName(true);
                    }}
                    className="text-slate-400 hover:text-amber-300"
                    title="Edit Display Name"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>

            {/* Virtual Coin Balance */}
            <button
              onClick={refillFreeCoins}
              title="Tap for Free Coin Refill"
              className="flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/50 px-3.5 py-1.5 text-xs sm:text-sm font-black text-amber-300 hover:bg-amber-500/25 transition"
            >
              <Coins className="h-4 w-4 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
              <span className="text-[10px] rounded-full bg-amber-400 text-slate-950 px-1.5 font-black">
                +
              </span>
            </button>

            <button
              onClick={toggleSound}
              className="h-9 w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="Toggle Sound"
            >
              {soundMuted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Live Winner Ticker Strip */}
      <div className="border-b border-white/10 bg-gradient-to-r from-rose-950/70 via-[#1b0b15] to-rose-950/70">
        <div className="mx-auto max-w-7xl px-4 py-2 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
            <p className="truncate text-slate-200">
              <strong className="text-amber-300">{currentTicker.player}</strong>{" "}
              ({currentTicker.city}) won{" "}
              <strong className="text-emerald-300">
                {currentTicker.prize} Coins
              </strong>{" "}
              in {currentTicker.game}
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-slate-300 shrink-0">
            <Users className="h-3.5 w-3.5 text-rose-400" />
            <span className="font-bold text-white">
              {totalOnline.toLocaleString()}
            </span>
            <span>Playing Now</span>
          </div>
        </div>
      </div>

      {/* Hero Banner */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-5 pb-3">
        <div className="relative overflow-hidden rounded-3xl border border-rose-500/30 bg-gradient-to-r from-[#3a091b] via-[#1c0a16] to-[#2b1008] p-5 sm:p-7 shadow-2xl">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 px-3 py-1 text-[11px] font-bold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                15 Classic & Indian Card Games • 100% Free Virtual Coins
              </div>
              <h1 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight text-white">
                Play <span className="text-rose-400">Rummy</span>,{" "}
                <span className="text-amber-300">Poker</span>,{" "}
                <span className="text-emerald-400">Call Break</span> & Desi Tash
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Jump straight into live tables across all 15 skill card games on
                Gamerkie. Zero downloads, instant browser matchmaking, smooth
                60fps table physics, and fair card shuffles.
              </p>
            </div>

            {/* Daily Bonus + Quick Stats Card */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
              <button
                onClick={claimDailyBonus}
                disabled={!canClaimDaily}
                className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-black transition ${
                  canClaimDaily
                    ? "gk-btn-gold hover:brightness-105 cursor-pointer"
                    : "bg-white/10 text-slate-400 cursor-not-allowed"
                }`}
              >
                <Gift className="h-4 w-4" />
                {canClaimDaily
                  ? "Claim +1,500 Daily Coins"
                  : "Daily Bonus Claimed ✓"}
              </button>
              <div className="flex items-center justify-center gap-4 rounded-2xl bg-black/35 border border-white/10 px-4 py-2 text-xs">
                <span className="text-slate-400">
                  Matches:{" "}
                  <strong className="text-white">{stats.played}</strong>
                </span>
                <span className="text-slate-600">|</span>
                <span className="text-slate-400">
                  Wins: <strong className="text-emerald-400">{stats.won}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Filter Tabs */}
      <section className="mx-auto w-full max-w-7xl px-4 py-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {GAME_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition ${
                  active
                    ? "gk-btn-primary text-white"
                    : "bg-[#1a0e17] border border-white/10 text-slate-300 hover:border-rose-500/40 hover:text-white"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 15 Games Pro Grid */}
      <main className="mx-auto w-full max-w-7xl px-4 pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGames.map((game) => {
            const activePlayers = onlineCounts[game.slug] || game.baseOnline;
            return (
              <Link
                key={game.slug}
                href={`/games/${game.slug}`}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#170c14] hover:border-rose-500/60 transition-all duration-200 hover:-translate-y-1 shadow-xl"
              >
                {/* Top Visual Banner */}
                <div
                  className={`relative h-28 bg-gradient-to-br ${game.accent} p-4 flex flex-col justify-between`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-black/40 backdrop-blur px-2.5 py-0.5 text-[10px] font-black tracking-wider text-amber-300 border border-amber-300/30">
                      {game.badge}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {activePlayers.toLocaleString()} live
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-white drop-shadow">
                      {game.title}
                    </h2>
                    <p className="text-[11px] font-semibold text-white/80">
                      {game.modeTag} • {game.players}
                    </p>
                  </div>
                </div>

                {/* Body */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                    {game.description}
                  </p>

                  <div className="flex items-center justify-between border-t border-white/10 pt-3">
                    <div className="text-[11px]">
                      <span className="text-slate-400 block">Prize Pool</span>
                      <span className="inline-flex items-center gap-1 font-black text-amber-300 text-xs">
                        <Trophy className="h-3.5 w-3.5" />
                        {game.prizeCoins} Coins
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-xl gk-btn-primary px-4 py-2 text-xs font-black text-white group-hover:scale-105 transition">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      PLAY NOW
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Original Editorial Content Section (High Value for AdSense Approval) */}
        <section className="mt-12 rounded-3xl border border-white/10 bg-[#140a12] p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase tracking-wider">
            <Flame className="h-4 w-4 text-rose-500" />
            <span>Why Players Choose Gamerkie Card Arena</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            Skill-Based Card Entertainment Built for Instant Browser Play
          </h2>
          <div className="grid md:grid-cols-3 gap-5 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
              <h3 className="font-bold text-white mb-1.5">
                All 15 Classic & Desi Card Modes
              </h3>
              <p>
                Whether you enjoy forming pure sequences in Rummy Gamerkie,
                calling bids in Call Break and Spades, capturing Tens in Dehla
                Pakad, or racing the clock in Cube and TriPeaks Solitaire, every
                table follows authentic rulebooks right inside your browser.
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
              <h3 className="font-bold text-white mb-1.5">
                Zero Lag & Fair Shuffle Physics
              </h3>
              <p>
                Every deck uses unbiased Fisher-Yates randomization paired with
                lightweight hardware-accelerated transitions so cards deal and
                snap smoothly even on budget Android phones and older laptops.
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
              <h3 className="font-bold text-white mb-1.5">
                100% Free Virtual Coins Only
              </h3>
              <p>
                Gamerkie Card Arena operates strictly as a free-to-play social
                skill platform. All entry fees, daily bonuses, and table prizes
                use virtual Gamerkie Coins with zero real-money deposits or
                cashouts.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with AdSense Required Links */}
      <footer className="mt-auto border-t border-white/10 bg-[#0f070d]">
        <div className="mx-auto max-w-7xl px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>
              © {new Date().getFullYear()} Gamerkie Present (Gamerkie.com). Free
              Skill Card Games.
            </span>
          </div>
          <nav className="flex flex-wrap items-center gap-4 font-semibold">
            <Link href="/about" className="hover:text-white">
              About Us
            </Link>
            <Link href="/privacy-policy" className="hover:text-white">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white">
              Terms of Service
            </Link>
            <a href="mailto:support@gamerkie.com" className="hover:text-white">
              support@gamerkie.com
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
