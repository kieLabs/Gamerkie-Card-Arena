"use client";

export default function GameLogo({ slug, className = "w-20 h-20" }) {
  switch (slug) {
    case "rummy-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#rummyBg)" />
          <g transform="rotate(-14 34 58)">
            <rect x="18" y="28" width="32" height="46" rx="6" fill="#fff" stroke="#fecdd3" strokeWidth="2" />
            <text x="23" y="42" fill="#e11d48" fontSize="13" fontWeight="900">A</text>
            <text x="28" y="61" fill="#e11d48" fontSize="17">♥</text>
          </g>
          <g transform="rotate(0 50 54)">
            <rect x="34" y="24" width="32" height="46" rx="6" fill="#fff" stroke="#fde68a" strokeWidth="2" />
            <text x="39" y="38" fill="#e11d48" fontSize="13" fontWeight="900">2</text>
            <text x="44" y="57" fill="#e11d48" fontSize="17">♥</text>
          </g>
          <g transform="rotate(14 66 58)">
            <rect x="50" y="28" width="32" height="46" rx="6" fill="#fff" stroke="#fecdd3" strokeWidth="2" />
            <text x="55" y="42" fill="#e11d48" fontSize="13" fontWeight="900">3</text>
            <text x="60" y="61" fill="#e11d48" fontSize="17">♥</text>
          </g>
          {/* Joker Crown Badge */}
          <path d="M36 22L42 12L50 18L58 12L64 22H36Z" fill="#fbbf24" stroke="#78350f" strokeWidth="1.5" />
          <rect x="26" y="74" width="48" height="16" rx="8" fill="#180710" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="50" y="85" textAnchor="middle" fill="#fde047" fontSize="9.5" fontWeight="900">13 CARDS</text>
          <defs>
            <linearGradient id="rummyBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#e11d48" />
              <stop offset="1" stopColor="#4c0519" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "poker-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#pokerBg)" />
          <g transform="rotate(-12 38 48)">
            <rect x="22" y="18" width="34" height="48" rx="6" fill="#fff" />
            <text x="27" y="33" fill="#0f172a" fontSize="14" fontWeight="900">A</text>
            <text x="33" y="54" fill="#0f172a" fontSize="20">♠</text>
          </g>
          <g transform="rotate(10 62 50)">
            <rect x="44" y="20" width="34" height="48" rx="6" fill="#fff" />
            <text x="49" y="35" fill="#e11d48" fontSize="14" fontWeight="900">K</text>
            <text x="55" y="56" fill="#e11d48" fontSize="20">♥</text>
          </g>
          {/* Poker Chips */}
          <circle cx="32" cy="76" r="14" fill="#dc2626" stroke="#fff" strokeWidth="2.5" strokeDasharray="5 3" />
          <circle cx="32" cy="76" r="8" fill="#991b1b" />
          <circle cx="52" cy="79" r="14" fill="#f59e0b" stroke="#fff" strokeWidth="2.5" strokeDasharray="5 3" />
          <circle cx="52" cy="79" r="8" fill="#b45309" />
          <circle cx="71" cy="75" r="13" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" strokeDasharray="5 3" />
          <defs>
            <linearGradient id="pokerBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#b45309" />
              <stop offset="1" stopColor="#2a0a0a" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "call-break-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#cbBg)" />
          <circle cx="50" cy="46" r="32" fill="#022c22" stroke="#34d399" strokeWidth="2" />
          <text x="50" y="61" textAnchor="middle" fill="#fbbf24" fontSize="48" fontWeight="900">♠</text>
          <rect x="18" y="72" width="64" height="18" rx="9" fill="#064e3b" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="50" y="84" textAnchor="middle" fill="#fff" fontSize="9.5" fontWeight="900">TRUMP • 5R</text>
          <defs>
            <linearGradient id="cbBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#059669" />
              <stop offset="1" stopColor="#022c22" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "win-patti-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#wpBg)" />
          <g transform="rotate(-18 32 54)">
            <rect x="16" y="24" width="30" height="44" rx="5" fill="#fff" />
            <text x="21" y="38" fill="#0f172a" fontSize="13" fontWeight="900">A</text>
            <text x="26" y="57" fill="#0f172a" fontSize="17">♠</text>
          </g>
          <g>
            <rect x="35" y="18" width="30" height="46" rx="5" fill="#fff" stroke="#fbbf24" strokeWidth="2" />
            <text x="40" y="33" fill="#e11d48" fontSize="13" fontWeight="900">A</text>
            <text x="45" y="53" fill="#e11d48" fontSize="18">♥</text>
          </g>
          <g transform="rotate(18 68 54)">
            <rect x="54" y="24" width="30" height="44" rx="5" fill="#fff" />
            <text x="59" y="38" fill="#e11d48" fontSize="13" fontWeight="900">A</text>
            <text x="64" y="57" fill="#e11d48" fontSize="17">♦</text>
          </g>
          <rect x="16" y="72" width="68" height="18" rx="9" fill="#3b0764" stroke="#f59e0b" strokeWidth="1.5" />
          <text x="50" y="84" textAnchor="middle" fill="#fde047" fontSize="9.5" fontWeight="900">3 PATTI TRAIL</text>
          <defs>
            <linearGradient id="wpBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#c026d3" />
              <stop offset="1" stopColor="#3b0764" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "gin-rummy-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#ginBg)" />
          <g transform="rotate(-10 38 50)">
            <rect x="20" y="20" width="34" height="48" rx="6" fill="#fff" />
            <text x="25" y="35" fill="#e11d48" fontSize="13" fontWeight="900">Q</text>
            <text x="31" y="55" fill="#e11d48" fontSize="19">♦</text>
          </g>
          <g transform="rotate(10 62 50)">
            <rect x="46" y="20" width="34" height="48" rx="6" fill="#fff" />
            <text x="51" y="35" fill="#0f172a" fontSize="13" fontWeight="900">J</text>
            <text x="57" y="55" fill="#0f172a" fontSize="19">♣</text>
          </g>
          <rect x="20" y="72" width="60" height="18" rx="9" fill="#082f49" stroke="#38bdf8" strokeWidth="1.5" />
          <text x="50" y="84" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontWeight="900">GIN • 1V1</text>
          <defs>
            <linearGradient id="ginBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#0284c7" />
              <stop offset="1" stopColor="#1e3a8a" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "draw-4-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#d4Bg)" />
          <rect x="16" y="24" width="26" height="38" rx="5" fill="#ef4444" stroke="#fff" strokeWidth="2" transform="rotate(-18 29 43)" />
          <rect x="30" y="18" width="26" height="38" rx="5" fill="#3b82f6" stroke="#fff" strokeWidth="2" transform="rotate(-6 43 37)" />
          <rect x="45" y="18" width="26" height="38" rx="5" fill="#22c55e" stroke="#fff" strokeWidth="2" transform="rotate(8 58 37)" />
          <rect x="58" y="25" width="26" height="38" rx="5" fill="#facc15" stroke="#fff" strokeWidth="2" transform="rotate(20 71 44)" />
          <circle cx="50" cy="68" r="21" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
          <text x="50" y="75" textAnchor="middle" fill="#fff" fontSize="19" fontWeight="900">+4</text>
          <defs>
            <linearGradient id="d4Bg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#ea580c" />
              <stop offset="1" stopColor="#7c2d12" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "spades-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#spBg)" />
          <path d="M50 14L82 28V52C82 71 67 84 50 90C33 84 18 71 18 52V28L50 14Z" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2.5" />
          <text x="50" y="61" textAnchor="middle" fill="#f8fafc" fontSize="40" fontWeight="900">♠</text>
          <text x="50" y="80" textAnchor="middle" fill="#fbbf24" fontSize="10" fontWeight="900">2V2 NIL</text>
          <defs>
            <linearGradient id="spBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#475569" />
              <stop offset="1" stopColor="#09090b" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "21-puzzle-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#p21Bg)" />
          <rect x="18" y="18" width="32" height="44" rx="5" fill="#fff" transform="rotate(-10 34 40)" />
          <text x="24" y="34" fill="#0f172a" fontSize="13" fontWeight="900">A♠</text>
          <rect x="50" y="18" width="32" height="44" rx="5" fill="#fff" transform="rotate(10 66 40)" />
          <text x="56" y="34" fill="#e11d48" fontSize="13" fontWeight="900">K♥</text>
          <rect x="18" y="54" width="64" height="32" rx="12" fill="#1e1b4b" stroke="#fbbf24" strokeWidth="2.5" />
          <text x="50" y="77" textAnchor="middle" fill="#fde047" fontSize="24" fontWeight="900">21</text>
          <defs>
            <linearGradient id="p21Bg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#4f46e5" />
              <stop offset="1" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "3-card-flush-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#flBg)" />
          <rect x="16" y="24" width="28" height="42" rx="5" fill="#fff" transform="rotate(-15 30 45)" />
          <text x="20" y="42" fill="#e11d48" fontSize="12" fontWeight="900">Q♥</text>
          <rect x="36" y="18" width="28" height="44" rx="5" fill="#fff" stroke="#fbbf24" strokeWidth="2" />
          <text x="41" y="36" fill="#e11d48" fontSize="12" fontWeight="900">K♥</text>
          <text x="45" y="54" fill="#e11d48" fontSize="16">♥</text>
          <rect x="56" y="24" width="28" height="42" rx="5" fill="#fff" transform="rotate(15 70 45)" />
          <text x="61" y="42" fill="#e11d48" fontSize="12" fontWeight="900">A♥</text>
          <rect x="18" y="72" width="64" height="18" rx="9" fill="#500724" stroke="#f472b6" strokeWidth="1.5" />
          <text x="50" y="84" textAnchor="middle" fill="#fbcfe8" fontSize="9.5" fontWeight="900">3 FLUSH</text>
          <defs>
            <linearGradient id="flBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#db2777" />
              <stop offset="1" stopColor="#4c0519" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "cube-solitaire-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#cubeBg)" />
          <polygon points="50,14 82,30 82,66 50,82 18,66 18,30" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="2.5" />
          <polyline points="18,30 50,46 82,30" stroke="#7dd3fc" strokeWidth="2" />
          <line x1="50" y1="46" x2="50" y2="82" stroke="#7dd3fc" strokeWidth="2" />
          <rect x="34" y="22" width="32" height="44" rx="5" fill="#fff" stroke="#fbbf24" strokeWidth="2" />
          <text x="50" y="42" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="900">A</text>
          <text x="50" y="59" textAnchor="middle" fill="#0f172a" fontSize="18">♣</text>
          <defs>
            <linearGradient id="cubeBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#0ea5e9" />
              <stop offset="1" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "klondike-solitaire-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#klBg)" />
          <rect x="20" y="16" width="36" height="46" rx="6" fill="#fff" />
          <text x="26" y="30" fill="#0f172a" fontSize="12" fontWeight="900">K♠</text>
          <rect x="32" y="30" width="36" height="46" rx="6" fill="#fff" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="38" y="44" fill="#e11d48" fontSize="12" fontWeight="900">Q♥</text>
          <rect x="44" y="44" width="36" height="44" rx="6" fill="#fff" stroke="#fbbf24" strokeWidth="2" />
          <text x="50" y="58" fill="#0f172a" fontSize="12" fontWeight="900">J♣</text>
          <text x="62" y="79" textAnchor="middle" fill="#0f172a" fontSize="18">♣</text>
          <defs>
            <linearGradient id="klBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#16a34a" />
              <stop offset="1" stopColor="#052e16" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "tripeaks-solitaire-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#tpBg)" />
          {/* 3 Golden Peaks */}
          <polygon points="10,72 28,32 46,72" fill="#0f766e" stroke="#fbbf24" strokeWidth="2" />
          <polygon points="32,72 50,24 68,72" fill="#14b8a6" stroke="#fde047" strokeWidth="2.5" />
          <polygon points="54,72 72,32 90,72" fill="#0f766e" stroke="#fbbf24" strokeWidth="2" />
          <rect x="38" y="48" width="24" height="34" rx="4" fill="#fff" stroke="#fbbf24" strokeWidth="2" />
          <text x="50" y="64" textAnchor="middle" fill="#e11d48" fontSize="11" fontWeight="900">A♦</text>
          <text x="50" y="77" textAnchor="middle" fill="#e11d48" fontSize="13">♦</text>
          <defs>
            <linearGradient id="tpBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#0d9488" />
              <stop offset="1" stopColor="#042f2e" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "3-2-5-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#g325Bg)" />
          <path d="M35 26L42 14L50 21L58 14L65 26H35Z" fill="#fde047" stroke="#78350f" strokeWidth="1.5" />
          <rect x="14" y="32" width="22" height="34" rx="5" fill="#fff" />
          <text x="25" y="55" textAnchor="middle" fill="#0f172a" fontSize="18" fontWeight="900">3</text>
          <rect x="39" y="28" width="22" height="38" rx="5" fill="#fff" stroke="#fbbf24" strokeWidth="2" />
          <text x="50" y="54" textAnchor="middle" fill="#e11d48" fontSize="20" fontWeight="900">2</text>
          <rect x="64" y="32" width="22" height="34" rx="5" fill="#fff" />
          <text x="75" y="55" textAnchor="middle" fill="#0f172a" fontSize="18" fontWeight="900">5</text>
          <rect x="18" y="73" width="64" height="17" rx="8.5" fill="#451a03" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="50" y="85" textAnchor="middle" fill="#fef08a" fontSize="9.5" fontWeight="900">DESI TASH</text>
          <defs>
            <linearGradient id="g325Bg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#d97706" />
              <stop offset="1" stopColor="#451a03" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "dehla-pakad-gamerkie":
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#dpBg)" />
          <rect x="15" y="24" width="28" height="40" rx="5" fill="#fff" transform="rotate(-14 29 44)" />
          <text x="20" y="42" fill="#0f172a" fontSize="11" fontWeight="900">10♠</text>
          <rect x="57" y="24" width="28" height="40" rx="5" fill="#fff" transform="rotate(14 71 44)" />
          <text x="61" y="42" fill="#e11d48" fontSize="11" fontWeight="900">10♦</text>
          <rect x="33" y="18" width="34" height="48" rx="6" fill="#fff" stroke="#fbbf24" strokeWidth="2.5" />
          <text x="50" y="40" textAnchor="middle" fill="#e11d48" fontSize="17" fontWeight="900">10</text>
          <text x="50" y="58" textAnchor="middle" fill="#e11d48" fontSize="17">♥</text>
          <rect x="16" y="72" width="68" height="18" rx="9" fill="#431407" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="50" y="84" textAnchor="middle" fill="#fde047" fontSize="9.5" fontWeight="900">MINDI KOT</text>
          <defs>
            <linearGradient id="dpBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#dc2626" />
              <stop offset="1" stopColor="#7c2d12" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "badam-satti-gamerkie":
    default:
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="22" fill="url(#bsBg)" />
          <rect x="14" y="26" width="26" height="38" rx="5" fill="#ffe4e6" transform="rotate(-12 27 45)" />
          <text x="20" y="42" fill="#e11d48" fontSize="11" fontWeight="900">6♥</text>
          <rect x="60" y="26" width="26" height="38" rx="5" fill="#ffe4e6" transform="rotate(12 73 45)" />
          <text x="66" y="42" fill="#e11d48" fontSize="11" fontWeight="900">8♥</text>
          <rect x="31" y="16" width="38" height="52" rx="7" fill="#fff" stroke="#fbbf24" strokeWidth="2.5" />
          <text x="50" y="38" textAnchor="middle" fill="#e11d48" fontSize="19" fontWeight="900">7</text>
          <text x="50" y="59" textAnchor="middle" fill="#e11d48" fontSize="22">♥</text>
          <rect x="18" y="73" width="64" height="17" rx="8.5" fill="#4c0519" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="50" y="85" textAnchor="middle" fill="#fda4af" fontSize="9.5" fontWeight="900">SEVENS 7♥</text>
          <defs>
            <linearGradient id="bsBg" x1="0" y1="0" x2="100" y2="100">
              <stop stopColor="#f43f5e" />
              <stop offset="1" stopColor="#831843" />
            </linearGradient>
          </defs>
        </svg>
      );
  }
}
