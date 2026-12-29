"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { soundFX } from "@/lib/soundEngine";

const WalletContext = createContext(null);

const STORAGE_KEY = "gamerkie_card_arena_v1";

export function WalletProvider({ children }) {
  const [coins, setCoins] = useState(5000);
  const [playerName, setPlayerNameState] = useState("GuestPlayer");
  const [soundMuted, setSoundMuted] = useState(false);
  const [lastDailyClaim, setLastDailyClaim] = useState("");
  const [stats, setStats] = useState({ played: 0, won: 0 });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        if (typeof data.coins === "number") setCoins(data.coins);
        if (data.playerName) setPlayerNameState(data.playerName);
        if (typeof data.soundMuted === "boolean") {
          setSoundMuted(data.soundMuted);
          soundFX.setMuted(data.soundMuted);
        }
        if (data.lastDailyClaim) setLastDailyClaim(data.lastDailyClaim);
        if (data.stats) setStats(data.stats);
      } else {
        const randomTag = Math.floor(100 + Math.random() * 899);
        setPlayerNameState(`Player${randomTag}`);
      }
    } catch {
      // Fallback safely if storage is blocked
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          coins,
          playerName,
          soundMuted,
          lastDailyClaim,
          stats,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [coins, playerName, soundMuted, lastDailyClaim, stats, hydrated]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const canClaimDaily = lastDailyClaim !== todayStr;

  const addCoins = (amount) => {
    setCoins((prev) => Math.max(0, prev + amount));
  };

  const deductCoins = (amount) => {
    setCoins((prev) => {
      if (prev < amount) return 0;
      return prev - amount;
    });
  };

  const claimDailyBonus = () => {
    if (!canClaimDaily) return false;
    setCoins((prev) => prev + 1500);
    setLastDailyClaim(todayStr);
    soundFX.winFanfare();
    return true;
  };

  const refillFreeCoins = () => {
    setCoins((prev) => (prev < 500 ? 2500 : prev + 500));
    soundFX.chipClick();
  };

  const setPlayerName = (name) => {
    const clean = (name || "").trim().slice(0, 18);
    if (clean) setPlayerNameState(clean);
  };

  const toggleSound = () => {
    setSoundMuted((prev) => {
      const next = !prev;
      soundFX.setMuted(next);
      return next;
    });
  };

  const recordMatch = ({ won = false, coinDelta = 0 }) => {
    setStats((prev) => ({
      played: prev.played + 1,
      won: prev.won + (won ? 1 : 0),
    }));
    if (coinDelta !== 0) {
      setCoins((prev) => Math.max(0, prev + coinDelta));
    }
  };

  return (
    <WalletContext.Provider
      value={{
        coins,
        playerName,
        setPlayerName,
        soundMuted,
        toggleSound,
        canClaimDaily,
        claimDailyBonus,
        refillFreeCoins,
        addCoins,
        deductCoins,
        stats,
        recordMatch,
        hydrated,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return ctx;
}
