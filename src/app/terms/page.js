import Link from "next/link";

export const metadata = {
  title: "Terms of Service — Gamerkie Card Arena",
  description: "Terms of Service and Fair Play guidelines for Gamerkie Card Arena.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#0b060a] text-slate-200 px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#150a12] p-6 sm:p-9 space-y-5">
        <Link href="/" className="text-xs font-bold text-rose-400 hover:underline">
          ← Back to Gamerkie Lobby
        </Link>
        <h1 className="text-2xl sm:text-3xl font-black text-white">Terms of Service</h1>

        <h2 className="text-lg font-bold text-white">1. Entertainment & Virtual Coins Only</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          All games hosted on Gamerkie Card Arena—including Rummy Gamerkie, Poker Gamerkie, Call Break Gamerkie, Win Patti Gamerkie, Solitaire modes, and traditional Indian card games—are strictly free-to-play entertainment titles. Virtual Gamerkie Coins carry zero monetary value and cannot be exchanged, redeemed, or transferred for real currency or prizes.
        </p>

        <h2 className="text-lg font-bold text-white">2. Fair Play & Conduct</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          Players agree to use respectful display names and refrain from tampering with browser scripts or automating gameplay unfairly.
        </p>

        <h2 className="text-lg font-bold text-white">3. Intellectual Property</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          All UI graphics, sound effects, rule guides, and game engines on this portal are original works published under Gamerkie Present (Gamerkie.com).
        </p>
      </div>
    </div>
  );
}
