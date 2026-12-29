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
  Maximize2,
  Minimize2,
} from "lucide-react";
import { GAMES_CATALOG, GAME_CATEGORIES } from "@/data/gamesCatalog";
import { ONLINE_PLAYERS_POOL, getLivePlayerCount } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import GameLogo from "@/components/GameLogo";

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
  const [isFs, setIsFs] = useState(false);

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

    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);

    return () => {
      clearInterval(tick);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [recentWinners.length]);

  const toggleLobbyFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {}
  };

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
      {/* Top Crimson Esports Navbar */}
      <header className="sticky top-0 z-30 border-b border-rose-500/30 bg-gradient-to-r from-[#1c0815] via-[#13060f] to-[#1c0815] backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-rose-500 via-red-600 to-rose-900 flex items-center justify-center shadow-lg shadow-rose-600/40 border border-amber-400/50">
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
              <p className="text-[10px] text-amber-300/80 font-semibold">
                Gamerkie Present • 15 Live Card Arenas
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {/* Editable Display Name */}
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
                  <button onClick={handleSaveName} className="text-emerald-400">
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
                    title="Edit Name"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>

            {/* Coins Pill */}
            <button
              onClick={refillFreeCoins}
              title="Tap for Free Coin Refill"
              className="flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/50 px-3 py-1.5 text-xs sm:text-sm font-black text-amber-300 hover:bg-amber-500/25 transition"
            >
              <Coins className="h-4 w-4 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
              <span className="text-[10px] rounded-full bg-amber-400 text-slate-950 px-1.5 font-black">
                +
              </span>
            </button>

            <button
              onClick={toggleLobbyFullscreen}
              className="h-9 w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-200 hover:border-rose-400"
              aria-label="Fullscreen"
            >
              {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <button
              onClick={toggleSound}
              className="h-9 w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="Sound"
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

      {/* Live Winner Ticker */}
      <div className="border-b border-white/10 bg-gradient-to-r from-rose-950/80 via-[#1b0b15] to-rose-950/80">
        <div className="mx-auto max-w-7xl px-3 sm:px-4 py-1.5 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-black text-emerald-300 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
            <p className="truncate text-slate-200">
              <strong className="text-amber-300">{currentTicker.player}</strong>{" "}
              ({currentTicker.city}) won{" "}
              <strong className="text-emerald-300">{currentTicker.prize} Coins</strong>{" "}
              in {currentTicker.game}
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-slate-300 shrink-0">
            <Users className="h-3.5 w-3.5 text-rose-400" />
            <span className="font-bold text-white">{totalOnline.toLocaleString()}</span>
            <span>Online</span>
          </div>
        </div>
      </div>

      {/* Compact Esports Banner */}
      <section className="mx-auto w-full max-w-7xl px-3 sm:px-4 pt-4 pb-2">
        <div className="relative overflow-hidden rounded-3xl border border-rose-500/35 bg-gradient-to-r from-[#450a1f] via-[#1c0916] to-[#2e1008] p-4 sm:p-6 shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 px-3 py-1 text-[10px] sm:text-[11px] font-bold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                Fullscreen & Landscape Ready • 100% Free Virtual Coins
              </div>
              <h1 className="mt-2.5 text-xl sm:text-3xl font-black tracking-tight text-white">
                Gamerkie <span className="text-rose-400">Card Arena</span> — All 15 Tables Live
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
                Tap any game logo below to join instant online tables with authentic rules and smooth controls.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={claimDailyBonus}
                disabled={!canClaimDaily}
                className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-black transition ${
                  canClaimDaily
                    ? "gk-btn-gold hover:brightness-105 cursor-pointer"
                    : "bg-white/10 text-slate-400 cursor-not-allowed"
                }`}
              >
                <Gift className="h-4 w-4" />
                {canClaimDaily ? "+1,500 Daily Coins" : "Claimed ✓"}
              </button>
              <div className="rounded-2xl bg-black/40 border border-white/10 px-3 py-2 text-[11px] text-center">
                <span className="block text-slate-400">Wins</span>
                <strong className="text-emerald-400 text-sm">{stats.won}/{stats.played}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Filter Pills */}
      <section className="mx-auto w-full max-w-7xl px-3 sm:px-4 py-2.5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {GAME_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
                  active
                    ? "gk-btn-primary text-white"
                    : "bg-[#1a0d17] border border-white/10 text-slate-300 hover:border-rose-500/40 hover:text-white"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 15 Games Pro Logo Grid (2-col on mobile, 3-col on tablet, 4-col on desktop) */}
      <main className="mx-auto w-full max-w-7xl px-3 sm:px-4 pb-10">
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredGames.map((game) => {
            const activePlayers = onlineCounts[game.slug] || game.baseOnline;
            return (
              <Link
                key={game.slug}
                href={`/games/${game.slug}`}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-[#1f0e1a] to-[#11070f] hover:border-amber-400/70 transition-all duration-200 hover:-translate-y-1 shadow-xl"
              >
                {/* Top Visual Area with Big Custom Game Logo */}
                <div
                  className={`relative bg-gradient-to-br ${game.accent} p-3 sm:p-4 flex flex-col items-center justify-center gap-2`}
                >
                  {/* Top Badges */}
                  <div className="w-full flex items-center justify-between">
                    <span className="rounded-full bg-black/50 backdrop-blur px-2 py-0.5 text-[9px] font-black tracking-wider text-amber-300 border border-amber-300/30">
                      {game.badge}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {activePlayers.toLocaleString()}
                    </span>
                  </div>

                  {/* Crisp Instantly-Recognizable Vector Game Logo */}
                  <div className="my-1 transform group-hover:scale-105 transition-transform duration-200 drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)]">
                    <GameLogo slug={game.slug} className="w-20 h-20 sm:w-24 sm:h-24" />
                  </div>
                </div>

                {/* Card Details + Play CTA */}
                <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-white leading-tight truncate">
                      {game.title}
                    </h2>
                    <p className="mt-0.5 text-[10px] sm:text-[11px] font-semibold text-amber-300/90 truncate">
                      {game.modeTag}
                    </p>
                    <p className="hidden sm:block mt-1.5 text-[11px] text-slate-400 line-clamp-2">
                      {game.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5 gap-2">
                    <div className="min-w-0">
                      <span className="block text-[9px] text-slate-400">Prize Pool</span>
                      <span className="inline-flex items-center gap-1 font-black text-amber-300 text-[11px] sm:text-xs">
                        <Trophy className="h-3 w-3 shrink-0" />
                        {game.prizeCoins}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-xl gk-btn-primary px-3 py-1.5 text-[10px] sm:text-xs font-black text-white shrink-0">
                      <Play className="h-3 w-3 fill-current" />
                      PLAY
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Original AdSense Editorial Section */}
        <section className="mt-10 rounded-3xl border border-white/10 bg-[#140a12] p-5 sm:p-7 space-y-4">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase tracking-wider">
            <Flame className="h-4 w-4 text-rose-500" />
            <span>Gamerkie Skill Card Platform</span>
          </div>
          <h2 className="text-lg sm:text-2xl font-black text-white">
            Authentic Indian & Classic Card Games in Fullscreen Landscape Mode
          </h2>
          <div className="grid md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
              <h3 className="font-bold text-white mb-1">Complete 15-Game Collection</h3>
              <p>
                Play 13-card Rummy, Texas Hold&apos;em &amp; Omaha Poker, 5-Round Call Break,
                3-Card Win Patti, Gin Rummy, Draw 4, Partnership Spades, 21 Puzzle, Solitaire
                classics, 3-2-5, Dehla Pakad, and Badam Satti in one portal.
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
              <h3 className="font-bold text-white mb-1">Landscape &amp; Zero-Lag Table Physics</h3>
              <p>
                Every table includes one-tap Fullscreen and Landscape controls, fair Fisher-Yates
                deck shuffling, crisp vector playing cards, and live turn indicators.
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
              <h3 className="font-bold text-white mb-1">100% Free Virtual Gamerkie Coins</h3>
              <p>
                Enjoy competitive tables purely for entertainment with daily virtual coin rewards.
                Zero real-money wagering, zero deposits, and instant browser play.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-white/10 bg-[#0f070d]">
        <div className="mx-auto max-w-7xl px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>© {new Date().getFullYear()} Gamerkie Present (Gamerkie.com)</span>
          </div>
          <nav className="flex flex-wrap items-center gap-4 font-semibold">
            <Link href="/about" className="hover:text-white">About Us</Link>
            <Link href="/privacy-policy" className="hover:text-white">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <a href="mailto:support@gamerkie.com" className="hover:text-white">support@gamerkie.com</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
