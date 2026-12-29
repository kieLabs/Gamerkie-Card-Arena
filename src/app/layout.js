import "./globals.css";
import { WalletProvider } from "@/context/WalletContext";

export const metadata = {
  title: "Gamerkie Card Arena — Play 15 Free Online Skill Card Games",
  description:
    "Play Rummy Gamerkie, Poker Gamerkie, Call Break, Win Patti, Solitaire, 3-2-5, Dehla Pakad, Badam Satti and more free online card games with virtual Gamerkie Coins.",
  keywords: [
    "Gamerkie",
    "Rummy Gamerkie",
    "Poker Gamerkie",
    "Call Break Gamerkie",
    "Free Online Card Games",
    "Solitaire Online",
    "Dehla Pakad",
    "Badam Satti",
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0b060a] text-slate-100 antialiased selection:bg-rose-600 selection:text-white">
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
