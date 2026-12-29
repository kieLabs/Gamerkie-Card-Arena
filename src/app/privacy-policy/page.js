import Link from "next/link";

export const metadata = {
  title: "Privacy Policy — Gamerkie Card Arena",
  description: "Privacy Policy for Gamerkie Card Arena free online skill card games.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0b060a] text-slate-200 px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#150a12] p-6 sm:p-9 space-y-5">
        <Link href="/" className="text-xs font-bold text-rose-400 hover:underline">
          ← Back to Gamerkie Lobby
        </Link>
        <h1 className="text-2xl sm:text-3xl font-black text-white">Privacy Policy</h1>
        <p className="text-xs text-slate-400">Last Updated: December 2026</p>

        <p className="text-sm leading-relaxed text-slate-300">
          Gamerkie Present (&quot;Gamerkie&quot;, &quot;we&quot;, &quot;our&quot;) respects your privacy.
          This policy explains how information is handled when you play card games on Gamerkie Card Arena.
        </p>

        <h2 className="text-lg font-bold text-white">1. Local Browser Storage</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          Your display name, sound preferences, virtual Gamerkie Coin balance, and basic match statistics are stored locally in your web browser&apos;s localStorage. We do not require account registration, passwords, bank details, or payment cards.
        </p>

        <h2 className="text-lg font-bold text-white">2. Advertising & Cookies</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          We may display advertisements served by Google AdSense and verified partners to keep all 15 card games free. Third-party ad networks may use cookies to serve relevant ads based on prior visits. You can manage personalized advertising settings anytime through Google Ads Settings.
        </p>

        <h2 className="text-lg font-bold text-white">3. No Real-Money Transactions</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          Gamerkie Card Arena uses virtual coins purely for entertainment. We never collect financial instruments, credit card numbers, or government IDs.
        </p>

        <h2 className="text-lg font-bold text-white">4. Contact Us</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          For any privacy inquiries, contact our team at{" "}
          <a href="mailto:support@gamerkie.com" className="text-amber-300 underline">
            support@gamerkie.com
          </a>.
        </p>
      </div>
    </div>
  );
}
