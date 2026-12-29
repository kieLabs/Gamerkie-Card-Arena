import Link from "next/link";

export const metadata = {
  title: "About Gamerkie Card Arena",
  description: "Learn about Gamerkie Card Arena and our 15 browser-based skill card games.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#0b060a] text-slate-200 px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#150a12] p-6 sm:p-9 space-y-5">
        <Link href="/" className="text-xs font-bold text-rose-400 hover:underline">
          ← Back to Gamerkie Lobby
        </Link>
        <h1 className="text-2xl sm:text-3xl font-black text-white">About Gamerkie Card Arena</h1>
        <p className="text-sm leading-relaxed text-slate-300">
          Gamerkie Card Arena brings together 15 classic international and beloved Indian card games inside one lightweight, mobile-friendly web portal. Built by Gamerkie Present, our mission is to make skill-based card gaming accessible to everyone without heavy app installs or real-money risk.
        </p>
        <p className="text-sm leading-relaxed text-slate-300">
          From fast-paced trick-taking duels like Call Break, Spades, 3-2-5, and Dehla Pakad to strategic melding tables like Indian Rummy and Gin Rummy, every game is handcrafted for smooth responsiveness and clear visuals.
        </p>
        <p className="text-sm leading-relaxed text-slate-300">
          Have feedback or suggestions? Write to us at{" "}
          <a href="mailto:support@gamerkie.com" className="text-amber-300 underline">
            support@gamerkie.com
          </a>.
        </p>
      </div>
    </div>
  );
}
