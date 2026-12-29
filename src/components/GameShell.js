"use client";

import { useState } from "react";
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
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";

export default function GameShell({
  game,
  statusText = "",
  roundLabel = "",
  headerExtra = null,
  result = null, // { won: boolean, title: string, subtitle: string, coinDelta: number, scoreboard?: [{name, score, isUser}] }
  onPlayAgain,
  children,
}) {
  const { coins, soundMuted, toggleSound } = useWallet();
  const [showRules, setShowRules] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#0b060a]">
      {/* Top Arena HUD */}
      <header className="sticky top-0 z-30 border-b border-rose-500/20 bg-[#140a12]/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:bg-rose-600 hover:border-rose-500 transition"
              title="Back to Lobby"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm sm:text-base font-black text-white">
                  {game.title}
                </h1>
                {roundLabel && (
                  <span className="hidden sm:inline-block rounded-full bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                    {roundLabel}
                  </span>
                )}
              </div>
              {statusText && (
                <p className="truncate text-[11px] text-amber-300 font-medium">
                  {statusText}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerExtra}
            <div className="flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/40 px-3 py-1.5 text-xs font-extrabold text-amber-300">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span>{coins.toLocaleString()}</span>
            </div>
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
            <button
              onClick={() => setShowRules(true)}
              className="h-9 w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="How to Play"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Playable Table Container */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-2 sm:px-4 py-3 flex flex-col">
        {children}
      </main>

      {/* How to Play Modal */}
      {showRules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#190d16] p-5 shadow-2xl">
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
          <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-gradient-to-b from-[#23101c] to-[#10070d] p-6 text-center shadow-2xl animate-deal">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg ${
                result.won
                  ? "bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950"
                  : "bg-gradient-to-br from-rose-600 to-red-900 text-white"
              }`}
            >
              <Trophy className="h-9 w-9" />
            </div>

            <h2 className="mt-4 text-2xl font-black text-white">
              {result.title}
            </h2>
            <p className="mt-1 text-sm text-slate-300">{result.subtitle}</p>

            {typeof result.coinDelta === "number" && (
              <div
                className={`mt-4 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-black ${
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

            <div className="mt-6 grid grid-cols-2 gap-3">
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
