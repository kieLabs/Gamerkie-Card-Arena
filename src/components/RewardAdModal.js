"use client";

import { useEffect, useState } from "react";
import { Coins, PlayCircle, Sparkles, Tv, X, CheckCircle2 } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { soundFX } from "@/lib/soundEngine";

const AD_SECONDS = 5;

export default function RewardAdModal({ open, onClose }) {
  const { coins, refillFreeCoins } = useWallet();
  const [stage, setStage] = useState("READY"); // READY | WATCHING | CLAIMED
  const [secondsLeft, setSecondsLeft] = useState(AD_SECONDS);

  useEffect(() => {
    if (!open) {
      setStage("READY");
      setSecondsLeft(AD_SECONDS);
    }
  }, [open]);

  useEffect(() => {
    if (!open || stage !== "WATCHING") return;
    if (secondsLeft <= 0) {
      refillFreeCoins();
      soundFX.winFanfare();
      setStage("CLAIMED");
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [open, stage, secondsLeft, refillFreeCoins]);

  if (!open) return null;

  const handleStartAd = () => {
    soundFX.chipClick();
    setSecondsLeft(AD_SECONDS);
    setStage("WATCHING");
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-md p-3">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#23101d] to-[#0e060c] p-4 sm:p-5 shadow-2xl animate-deal">
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2">
            <Tv className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm sm:text-base font-black text-white">
              Watch Ad &amp; Earn Coins
            </h2>
          </div>
          <button
            onClick={onClose}
            disabled={stage === "WATCHING"}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-30"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {stage === "READY" && (
          <div className="mt-4 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950 shadow-lg">
              <Coins className="h-7 w-7" />
            </div>
            <div>
              <p className="text-base font-black text-amber-300">
                +1,500 Free Gamerkie Coins
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Current Balance: <strong className="text-white">{coins.toLocaleString()}</strong> • Watch a short sponsored ad to top up your virtual wallet.
              </p>
            </div>
            <button
              onClick={handleStartAd}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl gk-btn-gold py-2.5 text-xs sm:text-sm font-black"
            >
              <PlayCircle className="h-4 w-4" />
              Watch Short Ad (+1,500 Coins)
            </button>
          </div>
        )}

        {stage === "WATCHING" && (
          <div className="mt-3 space-y-3 text-center">
            {/* AdSense / Sponsor Container Slot */}
            <div className="rounded-xl border border-amber-400/35 bg-gradient-to-br from-[#1b1224] via-[#120b18] to-[#1e101c] p-5 min-h-[140px] flex flex-col items-center justify-center gap-2">
              <span className="rounded-full bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-amber-300">
                Sponsored • Gamerkie.com
              </span>
              <p className="text-sm font-black text-white flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-amber-400" />
                Gamerkie Present — 15 Free Card Arenas
              </p>
              <p className="text-[11px] text-slate-300 max-w-xs">
                Play Rummy, Poker, Call Break, Win Patti &amp; Solitaire anytime free in your browser.
              </p>
            </div>

            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-1000"
                  style={{
                    width: `${((AD_SECONDS - secondsLeft) / AD_SECONDS) * 100}%`,
                  }}
                />
              </div>
              <p className="text-xs font-bold text-amber-300">
                Reward unlocks in {secondsLeft}s...
              </p>
            </div>
          </div>
        )}

        {stage === "CLAIMED" && (
          <div className="mt-4 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-lg">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="text-base font-black text-emerald-300">
                Coins Credited Successfully!
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Updated Balance:{" "}
                <strong className="text-amber-300">{coins.toLocaleString()} Coins</strong>
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full rounded-xl gk-btn-primary py-2.5 text-xs sm:text-sm font-black text-white"
            >
              Back to Game
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
