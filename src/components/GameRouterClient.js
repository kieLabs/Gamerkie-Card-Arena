"use client";

import dynamic from "next/dynamic";

const LoadingTable = () => (
  <div className="min-h-screen bg-[#0b060a] flex flex-col items-center justify-center gap-3 text-slate-300">
    <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 animate-spin" />
    <p className="text-sm font-bold tracking-wide text-amber-300">
      Loading Gamerkie Table...
    </p>
  </div>
);

// Code-split every game so the browser loads ONLY the game you play (Zero Hang!)
const GAME_COMPONENTS = {
  "rummy-gamerkie": dynamic(() => import("@/components/games/RummyGame"), { loading: LoadingTable }),
  "poker-gamerkie": dynamic(() => import("@/components/games/PokerGame"), { loading: LoadingTable }),
  "call-break-gamerkie": dynamic(() => import("@/components/games/CallBreakGame"), { loading: LoadingTable }),
  "win-patti-gamerkie": dynamic(() => import("@/components/games/WinPattiGame"), { loading: LoadingTable }),
  "gin-rummy-gamerkie": dynamic(() => import("@/components/games/GinRummyGame"), { loading: LoadingTable }),
  "draw-4-gamerkie": dynamic(() => import("@/components/games/Draw4Game"), { loading: LoadingTable }),
  "spades-gamerkie": dynamic(() => import("@/components/games/SpadesGame"), { loading: LoadingTable }),
  "21-puzzle-gamerkie": dynamic(() => import("@/components/games/Puzzle21Game"), { loading: LoadingTable }),
  "3-card-flush-gamerkie": dynamic(() => import("@/components/games/ThreeCardFlushGame"), { loading: LoadingTable }),
  "cube-solitaire-gamerkie": dynamic(() => import("@/components/games/CubeSolitaireGame"), { loading: LoadingTable }),
  "klondike-solitaire-gamerkie": dynamic(() => import("@/components/games/KlondikeSolitaireGame"), { loading: LoadingTable }),
  "tripeaks-solitaire-gamerkie": dynamic(() => import("@/components/games/TriPeaksSolitaireGame"), { loading: LoadingTable }),
  "3-2-5-gamerkie": dynamic(() => import("@/components/games/Game325"), { loading: LoadingTable }),
  "dehla-pakad-gamerkie": dynamic(() => import("@/components/games/DehlaPakadGame"), { loading: LoadingTable }),
  "badam-satti-gamerkie": dynamic(() => import("@/components/games/BadamSattiGame"), { loading: LoadingTable }),
};

export default function GameRouterClient({ game }) {
  const GameComponent = GAME_COMPONENTS[game.slug];
  if (!GameComponent) return null;
  return <GameComponent game={game} />;
}
