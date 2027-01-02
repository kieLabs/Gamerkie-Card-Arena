export const SUITS = ["spades", "hearts", "diamonds", "clubs"];

export const SUIT_SYMBOLS = {
  spades: "♠",
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
};

export const RANKS = [
  "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A",
];

export const RANK_VALUES = {
  "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 11, Q: 12, K: 13, A: 14,
};

export const RUMMY_POINTS = {
  "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
  "9": 9, "10": 10, J: 10, Q: 10, K: 10, A: 10, JOKER: 0,
};

export function isRedSuit(suit) {
  return suit === "hearts" || suit === "diamonds";
}

export function createDeck(deckIndex = 0) {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${suit}-${rank}-${deckIndex}`,
        suit,
        rank,
        value: RANK_VALUES[rank],
        color: isRedSuit(suit) ? "red" : "black",
      });
    }
  }
  return deck;
}

export function createDeckWithJokers(deckIndex = 0) {
  const deck = createDeck(deckIndex);
  deck.push({
    id: `joker-printed-${deckIndex}`,
    suit: "joker",
    rank: "JOKER",
    value: 0,
    color: "red",
    isPrintedJoker: true,
  });
  return deck;
}

export function create325Deck() {
  const deck = [];
  const validRanks = ["8", "9", "10", "J", "Q", "K", "A"];
  for (const suit of SUITS) {
    for (const rank of validRanks) {
      deck.push({
        id: `325-${suit}-${rank}`,
        suit,
        rank,
        value: RANK_VALUES[rank],
        color: isRedSuit(suit) ? "red" : "black",
      });
    }
  }
  deck.push({ id: "325-spades-7", suit: "spades", rank: "7", value: 7, color: "black" });
  deck.push({ id: "325-hearts-7", suit: "hearts", rank: "7", value: 7, color: "red" });
  return deck;
}

export function shuffleDeck(cards) {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortHandBySuit(hand) {
  const suitOrder = { spades: 0, hearts: 1, clubs: 2, diamonds: 3, joker: 4 };
  return [...hand].sort((a, b) => {
    if ((suitOrder[a.suit] ?? 5) !== (suitOrder[b.suit] ?? 5)) {
      return (suitOrder[a.suit] ?? 5) - (suitOrder[b.suit] ?? 5);
    }
    return a.value - b.value;
  });
}

// ==========================================
// 1. WIN PATTI / 3 CARD FLUSH (Classic, Joker & Muflis)
// ==========================================
export function evaluateThreeCardHand(cards) {
  if (!cards || cards.length !== 3) return { rank: 0, score: 0, label: "Invalid" };
  const sorted = [...cards].sort((a, b) => b.value - a.value);
  const vals = sorted.map((c) => c.value);
  const sameSuit = sorted[0].suit === sorted[1].suit && sorted[1].suit === sorted[2].suit;

  const isTrail = vals[0] === vals[1] && vals[1] === vals[2];
  const isNormalSeq = vals[0] - 1 === vals[1] && vals[1] - 1 === vals[2];
  const isA23 = vals[0] === 14 && vals[1] === 3 && vals[2] === 2;
  const isSeq = isNormalSeq || isA23;
  const seqHigh = isA23 ? 13.5 : vals[0];

  if (isTrail) {
    return { rank: 6, score: 600000 + vals[0] * 1000, label: `Trail (${sorted[0].rank}s)` };
  }
  if (sameSuit && isSeq) {
    return { rank: 5, score: 500000 + seqHigh * 1000, label: "Pure Sequence" };
  }
  if (isSeq) {
    return { rank: 4, score: 400000 + seqHigh * 1000, label: "Sequence" };
  }
  if (sameSuit) {
    return {
      rank: 3,
      score: 300000 + vals[0] * 400 + vals[1] * 20 + vals[2],
      label: "Color (Flush)",
    };
  }
  if (vals[0] === vals[1] || vals[1] === vals[2]) {
    const pairVal = vals[1];
    const kicker = vals[0] === vals[1] ? vals[2] : vals[0];
    return { rank: 2, score: 200000 + pairVal * 500 + kicker, label: "Pair" };
  }
  return {
    rank: 1,
    score: 100000 + vals[0] * 400 + vals[1] * 20 + vals[2],
    label: `High Card (${sorted[0].rank})`,
  };
}

export function evaluateThreeCardWithJoker(cards, jokerRank = null) {
  if (!jokerRank || !cards || cards.length !== 3) return evaluateThreeCardHand(cards);
  const jokers = cards.filter((c) => c.rank === jokerRank);
  if (jokers.length === 0) return evaluateThreeCardHand(cards);
  if (jokers.length === 3) {
    return { rank: 6, score: 614000, label: "Triple Joker Trail (Aces)!" };
  }

  const regulars = cards.filter((c) => c.rank !== jokerRank);
  let best = { rank: 0, score: -1, label: "High Card" };

  if (jokers.length === 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const sub = { id: "sub", suit, rank, value: RANK_VALUES[rank] };
        const ev = evaluateThreeCardHand([...regulars, sub]);
        if (ev.score > best.score) best = ev;
      }
    }
    return { ...best, label: `${best.label} (Joker)` };
  }

  const targetVal = regulars[0].value;
  return {
    rank: 6,
    score: 600000 + targetVal * 1000,
    label: `Trail (${regulars[0].rank}s • 2 Jokers)`,
  };
}

// ==========================================
// 2. POKER EVALUATOR + PRE-FLOP STRENGTH
// ==========================================
export function evaluatePreFlopStrength(holeCards) {
  if (!holeCards || holeCards.length < 2) return 25;
  const sorted = [...holeCards].sort((a, b) => b.value - a.value);
  const v1 = sorted[0].value;
  const v2 = sorted[1].value;
  const isPair = holeCards.some((c, i) =>
    holeCards.some((o, j) => i !== j && c.rank === o.rank)
  );
  const suited = sorted[0].suit === sorted[1].suit;
  const gap = v1 - v2;

  let score = v1 * 2.5 + v2 * 1.5;
  if (isPair) score += 32 + v1 * 1.6;
  if (suited) score += 8;
  if (gap <= 2 && gap > 0) score += 7;
  return Math.min(100, Math.round(score));
}

function evaluateFiveCards(five) {
  const sorted = [...five].sort((a, b) => b.value - a.value);
  const vals = sorted.map((c) => c.value);
  const counts = {};
  vals.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  const groups = Object.entries(counts)
    .map(([v, cnt]) => ({ v: Number(v), cnt }))
    .sort((a, b) => b.cnt - a.cnt || b.v - a.v);

  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);
  const uniqueVals = [...new Set(vals)];
  let isStraight = false;
  let straightHigh = 0;

  if (uniqueVals.length === 5) {
    if (uniqueVals[0] - uniqueVals[4] === 4) {
      isStraight = true;
      straightHigh = uniqueVals[0];
    } else if (
      uniqueVals[0] === 14 &&
      uniqueVals[1] === 5 &&
      uniqueVals[2] === 4 &&
      uniqueVals[3] === 3 &&
      uniqueVals[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  const encode = (cat, tiebreakers) => {
    let s = cat * 10000000;
    tiebreakers.forEach((t, i) => {
      s += t * Math.pow(15, 4 - i);
    });
    return s;
  };

  if (isFlush && isStraight) {
    return {
      rank: straightHigh === 14 ? 9 : 8,
      score: encode(straightHigh === 14 ? 9 : 8, [straightHigh]),
      label: straightHigh === 14 ? "Royal Flush" : "Straight Flush",
    };
  }
  if (groups[0].cnt === 4) {
    return { rank: 7, score: encode(7, [groups[0].v, groups[1].v]), label: "Four of a Kind" };
  }
  if (groups[0].cnt === 3 && groups[1].cnt === 2) {
    return { rank: 6, score: encode(6, [groups[0].v, groups[1].v]), label: "Full House" };
  }
  if (isFlush) {
    return { rank: 5, score: encode(5, vals), label: "Flush" };
  }
  if (isStraight) {
    return { rank: 4, score: encode(4, [straightHigh]), label: "Straight" };
  }
  if (groups[0].cnt === 3) {
    return {
      rank: 3,
      score: encode(3, [groups[0].v, groups[1].v, groups[2].v]),
      label: "Three of a Kind",
    };
  }
  if (groups[0].cnt === 2 && groups[1].cnt === 2) {
    return {
      rank: 2,
      score: encode(2, [groups[0].v, groups[1].v, groups[2].v]),
      label: "Two Pair",
    };
  }
  if (groups[0].cnt === 2) {
    return {
      rank: 1,
      score: encode(1, [groups[0].v, groups[1].v, groups[2].v, groups[3].v]),
      label: "One Pair",
    };
  }
  return { rank: 0, score: encode(0, vals), label: "High Card" };
}

export function evaluatePokerBestHand(cards) {
  if (!cards || cards.length < 5) {
    const high = cards?.length ? Math.max(...cards.map((c) => c.value)) : 0;
    return { rank: 0, score: high, label: "High Card" };
  }
  let best = { rank: 0, score: -1, label: "High Card" };
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const res = evaluateFiveCards([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (res.score > best.score) best = res;
          }
        }
      }
    }
  }
  return best;
}

// ==========================================
// 3. TRICK-TAKING LEGAL MOVE ENGINE
// ==========================================
export function getLegalTrickCards({
  hand,
  trickCards,
  trumpSuit = "spades",
  mustBeatHighest = false,
  spadesBroken = true,
}) {
  if (!hand || hand.length === 0) return [];

  if (!trickCards || trickCards.length === 0) {
    if (!spadesBroken && trumpSuit) {
      const nonTrumps = hand.filter((c) => c.suit !== trumpSuit);
      if (nonTrumps.length > 0) return nonTrumps;
    }
    return hand;
  }

  const leadSuit = trickCards[0].card.suit;
  const sameSuitCards = hand.filter((c) => c.suit === leadSuit);

  let currentWinner = trickCards[0].card;
  for (const play of trickCards) {
    const c = play.card;
    if (trumpSuit && c.suit === trumpSuit && currentWinner.suit !== trumpSuit) {
      currentWinner = c;
    } else if (c.suit === currentWinner.suit && c.value > currentWinner.value) {
      currentWinner = c;
    }
  }

  if (sameSuitCards.length > 0) {
    if (mustBeatHighest && currentWinner.suit === leadSuit) {
      const higher = sameSuitCards.filter((c) => c.value > currentWinner.value);
      if (higher.length > 0) return higher;
    }
    return sameSuitCards;
  }

  if (mustBeatHighest && trumpSuit) {
    const trumps = hand.filter((c) => c.suit === trumpSuit);
    if (trumps.length > 0) {
      if (currentWinner.suit === trumpSuit) {
        const higherTrumps = trumps.filter((c) => c.value > currentWinner.value);
        if (higherTrumps.length > 0) return higherTrumps;
      } else {
        return trumps;
      }
    }
  }

  return hand;
}

export function determineTrickWinner(trickCards, trumpSuit = "spades") {
  if (!trickCards || trickCards.length === 0) return null;
  let winningPlay = trickCards[0];
  for (let i = 1; i < trickCards.length; i++) {
    const curr = trickCards[i];
    const c = curr.card;
    const w = winningPlay.card;
    if (trumpSuit && c.suit === trumpSuit && w.suit !== trumpSuit) {
      winningPlay = curr;
    } else if (c.suit === w.suit && c.value > w.value) {
      winningPlay = curr;
    }
  }
  return winningPlay;
}

// ==========================================
// 4. RUMMY MELD EVALUATOR (Supports Lone Leftover Jokers as Valid!)
// ==========================================
function isJokerCard(c, wildRank) {
  return !!c.isPrintedJoker || c.suit === "joker" || (wildRank && c.rank === wildRank);
}

function isPureSequence(group) {
  if (group.length < 3) return false;
  if (group.some((c) => c.isPrintedJoker || c.suit === "joker")) return false;
  const suit = group[0].suit;
  if (!group.every((c) => c.suit === suit)) return false;
  const vals = group.map((c) => c.value).sort((a, b) => a - b);

  let normal = true;
  for (let i = 1; i < vals.length; i++) {
    if (vals[i] !== vals[i - 1] + 1) normal = false;
  }
  if (normal) return true;

  if (vals.includes(14)) {
    const lowVals = vals.map((v) => (v === 14 ? 1 : v)).sort((a, b) => a - b);
    for (let i = 1; i < lowVals.length; i++) {
      if (lowVals[i] !== lowVals[i - 1] + 1) return false;
    }
    return true;
  }
  return false;
}

function isImpureSequence(group, wildRank) {
  if (group.length < 3) return false;
  const jokers = group.filter((c) => isJokerCard(c, wildRank));
  const regulars = group.filter((c) => !isJokerCard(c, wildRank));
  if (regulars.length === 0) return true;
  const suit = regulars[0].suit;
  if (!regulars.every((c) => c.suit === suit)) return false;

  const checkGap = (vals) => {
    const sorted = [...vals].sort((a, b) => a - b);
    let gaps = 0;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === sorted[i - 1]) return false;
      gaps += sorted[i] - sorted[i - 1] - 1;
    }
    return gaps <= jokers.length;
  };

  const normVals = regulars.map((c) => c.value);
  if (checkGap(normVals)) return true;
  if (normVals.includes(14)) {
    return checkGap(normVals.map((v) => (v === 14 ? 1 : v)));
  }
  return false;
}

function isValidSet(group, wildRank) {
  if (group.length < 3 || group.length > 4) return false;
  const regulars = group.filter((c) => !isJokerCard(c, wildRank));
  if (regulars.length === 0) return true;
  const rank = regulars[0].rank;
  if (!regulars.every((c) => c.rank === rank)) return false;
  const suits = new Set(regulars.map((c) => c.suit));
  return suits.size === regulars.length;
}

export function evaluateRummyGroups(groups, wildRank) {
  let pureSeqCount = 0;
  let seqCount = 0;
  let deadwood = 0;

  const analyzed = groups.map((group) => {
    if (isPureSequence(group)) {
      pureSeqCount++;
      seqCount++;
      return { cards: group, type: "PURE", valid: true };
    }
    if (isImpureSequence(group, wildRank)) {
      seqCount++;
      return { cards: group, type: "SEQ", valid: true };
    }
    if (isValidSet(group, wildRank)) {
      return { cards: group, type: "SET", valid: true };
    }
    // Lone 1 or 2 Joker cards left over after all valid melds are formed count as valid 0-pt JOKER!
    if (group.length >= 1 && group.every((c) => isJokerCard(c, wildRank))) {
      return { cards: group, type: "JOKER", valid: true };
    }
    return { cards: group, type: "INVALID", valid: false };
  });

  const hasRequiredSequences = pureSeqCount >= 1 && seqCount >= 2;

  analyzed.forEach((g) => {
    const countsAsValid =
      g.type === "PURE" ||
      g.type === "JOKER" ||
      (g.type === "SEQ" && pureSeqCount >= 1) ||
      (g.type === "SET" && hasRequiredSequences);
    if (!countsAsValid) {
      g.cards.forEach((c) => {
        if (!isJokerCard(c, wildRank)) {
          deadwood += RUMMY_POINTS[c.rank] || 0;
        }
      });
    }
  });

  return {
    analyzed,
    pureSeqCount,
    seqCount,
    deadwood: Math.min(80, deadwood),
    canDeclare:
      hasRequiredSequences && deadwood === 0 && analyzed.every((g) => g.valid),
  };
}
