"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  FolderPlus,
  Layers,
  Send,
  Shuffle,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import GameShell from "@/components/GameShell";
import GameSetupModal from "@/components/GameSetupModal";
import OvalTable, { PlayerSeatBadge } from "@/components/OvalTable";
import PlayingCard from "@/components/PlayingCard";
import { pickLiveOpponents } from "@/data/players";
import { useWallet } from "@/context/WalletContext";
import {
  createDeckWithJokers,
  shuffleDeck,
  sortHandBySuit,
  evaluateRummyGroups,
  RUMMY_POINTS,
  SUIT_SYMBOLS,
} from "@/lib/cardEngine";
import { soundFX } from "@/lib/soundEngine";

const RUMMY_MODES = [
  {
    id: "points",
    name: "Points Rummy",
    tag: "1 Deal • Fast",
    desc: "Fast single-deal 13-card Rummy with Golden Wild & Printed Jokers.",
    entryCoins: 250,
    prizeCoins: 850,
    opponents: 3,
  },
  {
    id: "pool101",
    name: "101 Pool",
    tag: "Elimination",
    desc: "Multi-deal survival! Stay under 101 points while rivals get eliminated.",
    entryCoins: 400,
    prizeCoins: 1450,
    opponents: 3,
  },
  {
    id: "deals2",
    name: "2 Deals Rummy",
    tag: "Best of 2",
    desc: "Play 2 full deals back-to-back. Lowest combined score wins the pot.",
    entryCoins: 300,
    prizeCoins: 1050,
    opponents: 3,
  },
];

const TURN_SECONDS = 30;
const GROUP_ORDER = { PURE: 0, SEQ: 1, SET: 2, JOKER: 3, INVALID: 4 };

function isAnyJoker(card, wildRank) {
  return (
    !!card?.isPrintedJoker ||
    card?.suit === "joker" ||
    (wildRank && card?.rank === wildRank)
  );
}

// Strict Left-to-Right Auto-Order: PURE -> SEQ -> SET -> JOKER -> INVALID (PTS)
function sortGroupsByValidity(groups, wildRank) {
  const cleaned = groups.filter((g) => g && g.length > 0);
  if (!wildRank || cleaned.length === 0) return cleaned;
  const ev = evaluateRummyGroups(cleaned, wildRank);
  return [...ev.analyzed]
    .sort((a, b) => (GROUP_ORDER[a.type] ?? 4) - (GROUP_ORDER[b.type] ?? 4))
    .map((g) => g.cards);
}

function smartAutoGroup(cards, wildRank) {
  const sorted = sortHandBySuit(cards);
  const bySuit = { spades: [], hearts: [], clubs: [], diamonds: [] };
  const jokers = [];

  sorted.forEach((c) => {
    if (isAnyJoker(c, wildRank)) jokers.push(c);
    else if (bySuit[c.suit]) bySuit[c.suit].push(c);
  });

  const groups = Object.values(bySuit).filter((g) => g.length > 0);
  if (jokers.length > 0) groups.push(jokers);
  return sortGroupsByValidity(groups.length > 0 ? groups : [sorted], wildRank);
}

function smartOrganizeRummyHand(cards, wildRank) {
  const jokers = cards.filter((c) => isAnyJoker(c, wildRank));
  let pool = cards.filter((c) => !isAnyJoker(c, wildRank));
  const groups = [];

  const extractPureRuns = () => {
    let found = true;
    while (found) {
      found = false;
      const bySuit = { spades: [], hearts: [], clubs: [], diamonds: [] };
      pool.forEach((c) => bySuit[c.suit]?.push(c));

      for (const suit of Object.keys(bySuit)) {
        const unique = [];
        const seenVal = new Set();
        [...bySuit[suit]]
          .sort((a, b) => a.value - b.value)
          .forEach((c) => {
            if (!seenVal.has(c.value)) {
              seenVal.add(c.value);
              unique.push(c);
            }
          });

        let run = [];
        for (let i = 0; i < unique.length; i++) {
          if (
            run.length === 0 ||
            unique[i].value === run[run.length - 1].value + 1
          ) {
            run.push(unique[i]);
          } else {
            if (run.length >= 3) break;
            run = [unique[i]];
          }
        }

        if (run.length < 3) {
          const ace = unique.find((c) => c.value === 14);
          const two = unique.find((c) => c.value === 2);
          const three = unique.find((c) => c.value === 3);
          if (ace && two && three) run = [ace, two, three];
        }

        if (run.length >= 3) {
          const take = run.slice(0, 4);
          const takeIds = new Set(take.map((c) => c.id));
          groups.push(take);
          pool = pool.filter((c) => !takeIds.has(c.id));
          found = true;
          break;
        }
      }
    }
  };

  extractPureRuns();

  const availableJokers = [...jokers];
  let builtImpure = true;
  while (builtImpure && availableJokers.length > 0) {
    builtImpure = false;
    const bySuit = { spades: [], hearts: [], clubs: [], diamonds: [] };
    pool.forEach((c) => bySuit[c.suit]?.push(c));

    for (const suit of Object.keys(bySuit)) {
      const sorted = [...bySuit[suit]].sort((a, b) => a.value - b.value);
      for (let i = 0; i < sorted.length - 1; i++) {
        const diff = sorted[i + 1].value - sorted[i].value;
        if (diff === 1 || diff === 2) {
          const jkr = availableJokers.pop();
          const meld = [sorted[i], sorted[i + 1], jkr];
          const ids = new Set([sorted[i].id, sorted[i + 1].id]);
          groups.push(meld);
          pool = pool.filter((c) => !ids.has(c.id));
          builtImpure = true;
          break;
        }
      }
      if (builtImpure) break;
    }
  }

  const byRank = {};
  pool.forEach((c) => {
    byRank[c.rank] = byRank[c.rank] || [];
    byRank[c.rank].push(c);
  });
  Object.values(byRank).forEach((rankCards) => {
    const distinctSuit = [];
    const usedSuits = new Set();
    rankCards.forEach((c) => {
      if (!usedSuits.has(c.suit)) {
        usedSuits.add(c.suit);
        distinctSuit.push(c);
      }
    });
    if (distinctSuit.length >= 3) {
      const take = distinctSuit.slice(0, 4);
      const ids = new Set(take.map((c) => c.id));
      groups.push(take);
      pool = pool.filter((c) => !ids.has(c.id));
    }
  });

  if (availableJokers.length > 0) {
    const remByRank = {};
    pool.forEach((c) => {
      remByRank[c.rank] = remByRank[c.rank] || [];
      remByRank[c.rank].push(c);
    });
    Object.values(remByRank).forEach((rankCards) => {
      if (availableJokers.length === 0) return;
      const distinct = [];
      const usedSuits = new Set();
      rankCards.forEach((c) => {
        if (!usedSuits.has(c.suit)) {
          usedSuits.add(c.suit);
          distinct.push(c);
        }
      });
      if (distinct.length >= 2) {
        const jkr = availableJokers.pop();
        const take = [distinct[0], distinct[1], jkr];
        const ids = new Set([distinct[0].id, distinct[1].id]);
        groups.push(take);
        pool = pool.filter((c) => !ids.has(c.id));
      }
    });
  }

  while (availableJokers.length > 0) {
    const jkr = availableJokers.pop();
    if (pool.length >= 2) {
      const c1 = pool.pop();
      const c2 = pool.pop();
      groups.push([c1, c2, jkr]);
    } else {
      groups.push([jkr]);
    }
  }

  if (pool.length > 0) {
    groups.push(sortHandBySuit(pool));
  }

  const ordered = sortGroupsByValidity(groups, wildRank);
  const evalRes = evaluateRummyGroups(ordered, wildRank);
  return { groups: ordered, ...evalRes };
}

export default function RummyGame({ game }) {
  const { playerName, deductCoins, recordMatch } = useWallet();

  const [setupOpen, setSetupOpen] = useState(true);
  const [activeMode, setActiveMode] = useState(RUMMY_MODES[0]);
  const [players, setPlayers] = useState([]);
  const [dealNumber, setDealNumber] = useState(1);

  const [stock, setStock] = useState([]);
  const [discardPile, setDiscardPile] = useState([]);
  const [showDiscardDrawer, setShowDiscardDrawer] = useState(false);
  const [wildCard, setWildCard] = useState(null);
  const [finishCard, setFinishCard] = useState(null);

  const [userGroups, setUserGroups] = useState([]);
  const [oppHands, setOppHands] = useState({});
  const [selectedIds, setSelectedIds] = useState([]);

  // Zero-Hang 60fps Drag-and-Drop
  const [draggingCard, setDraggingCard] = useState(null);
  const [hoverZoneKey, setHoverZoneKey] = useState("");
  const ghostRef = useRef(null);
  const dragSessionRef = useRef(null);
  const holdTimerRef = useRef(null);
  const lastHoverCheckRef = useRef(0);
  const suppressNextClickRef = useRef(false);

  const [turnIdx, setTurnIdx] = useState(0);
  const [phase, setPhase] = useState("DRAW");
  const [declaringPlayer, setDeclaringPlayer] = useState(null);
  const [dealSummaryRows, setDealSummaryRows] = useState([]);
  const [dealSummaryHeadline, setDealSummaryHeadline] = useState("");
  const [turnCount, setTurnCount] = useState(0);
  const [turnTimer, setTurnTimer] = useState(TURN_SECONDS);
  const [statusText, setStatusText] = useState("Select a Rummy mode to start...");
  const [result, setResult] = useState(null);

  const startDeal = useCallback((tablePlayers, dNum, modeObj) => {
    const doubleDeck = shuffleDeck([
      ...createDeckWithJokers(0),
      ...createDeckWithJokers(1),
    ]);

    let wildIdx = doubleDeck.findIndex((c) => !c.isPrintedJoker);
    if (wildIdx < 0) wildIdx = 0;
    const [wild] = doubleDeck.splice(wildIdx, 1);

    const uHand = doubleDeck.splice(0, 13);
    const nextOppHands = {};
    tablePlayers.forEach((p) => {
      if (!p.isUser && !p.eliminated) {
        nextOppHands[p.id] = doubleDeck.splice(0, 13);
      }
    });
    const firstOpen = doubleDeck.pop();

    setStock(doubleDeck);
    setDiscardPile([firstOpen]);
    setShowDiscardDrawer(false);
    setWildCard(wild);
    setFinishCard(null);
    setUserGroups(smartAutoGroup(uHand, wild.rank));
    setOppHands(nextOppHands);
    setSelectedIds([]);
    setDraggingCard(null);
    setHoverZoneKey("");
    setDealNumber(dNum);
    setTurnIdx(0);
    setPhase("DRAW");
    setDeclaringPlayer(null);
    setDealSummaryRows([]);
    setDealSummaryHeadline("");
    setTurnCount(0);
    setTurnTimer(TURN_SECONDS);
    setStatusText(
      `Deal #${dNum} (${modeObj.name}): Draw from Deck or Open Pile`
    );
    soundFX.cardDeal();
  }, []);

  const handleStartMatch = useCallback(
    ({ mode, opponents }) => {
      deductCoins(mode.entryCoins);
      const tablePlayers = [
        {
          id: "user",
          name: playerName,
          shortName: playerName,
          initials: playerName.slice(0, 2).toUpperCase(),
          avatarColor: "from-amber-400 to-rose-600",
          isUser: true,
          totalPts: 0,
          eliminated: false,
        },
        ...opponents.map((o) => ({
          ...o,
          isUser: false,
          totalPts: 0,
          eliminated: false,
        })),
      ];
      setActiveMode(mode);
      setPlayers(tablePlayers);
      setResult(null);
      setSetupOpen(false);
      startDeal(tablePlayers, 1, mode);
    },
    [deductCoins, playerName, startDeal]
  );

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    const freshOpps = pickLiveOpponents(activeMode.opponents || 3);
    handleStartMatch({ mode: activeMode, opponents: freshOpps });
  }, [activeMode, handleStartMatch]);

  const handleSearchTable = useCallback(() => {
    setResult(null);
    setSetupOpen(true);
  }, []);

  const flatUserCards = useMemo(() => userGroups.flat(), [userGroups]);

  const evalResult = useMemo(() => {
    if (!wildCard || userGroups.length === 0) {
      return {
        analyzed: [],
        pureSeqCount: 0,
        seqCount: 0,
        deadwood: 0,
        canDeclare: false,
      };
    }
    return evaluateRummyGroups(userGroups, wildCard.rank);
  }, [userGroups, wildCard]);

  const groupedDiscards = useMemo(() => {
    const buckets = [
      { key: "spades", label: "♠", isRed: false, cards: [] },
      { key: "hearts", label: "♥", isRed: true, cards: [] },
      { key: "clubs", label: "♣", isRed: false, cards: [] },
      { key: "diamonds", label: "♦", isRed: true, cards: [] },
      { key: "joker", label: "🃏", isRed: true, cards: [] },
    ];
    discardPile.forEach((c) => {
      if (c.isPrintedJoker || c.suit === "joker") {
        buckets[4].cards.push(c);
      } else {
        const b = buckets.find((x) => x.key === c.suit);
        if (b) b.cards.push(c);
      }
    });
    return buckets.filter((b) => b.cards.length > 0);
  }, [discardPile]);

  const getNextActivePlayerIdx = useCallback(
    (fromIdx, list = players) => {
      if (!list.length) return 0;
      let idx = (fromIdx + 1) % list.length;
      for (let step = 0; step < list.length; step++) {
        if (!list[idx].eliminated) return idx;
        idx = (idx + 1) % list.length;
      }
      return 0;
    },
    [players]
  );

  const getSafeStock = (currStock, currDiscard) => {
    if (currStock.length > 0)
      return { nextStock: currStock, nextDiscard: currDiscard };
    if (currDiscard.length <= 1)
      return { nextStock: [], nextDiscard: currDiscard };
    const top = currDiscard[currDiscard.length - 1];
    const recycled = shuffleDeck(currDiscard.slice(0, -1));
    return { nextStock: recycled, nextDiscard: [top] };
  };

  // ==========================================
  // SETTLE DEAL + SHOW WINNER WON POINTS & ALL CARDS
  // ==========================================
  const concludeDeal = useCallback(
    (winnerId, userDealPts, headlineReason) => {
      const dealScores = {};
      const analyzedMap = {};

      const updatedPlayers = players.map((p) => {
        if (p.eliminated) {
          dealScores[p.id] = 0;
          analyzedMap[p.id] = [];
          return p;
        }
        let dPts = 0;
        if (p.isUser) {
          dPts = p.id === winnerId ? 0 : userDealPts;
          analyzedMap[p.id] = [...evalResult.analyzed].sort(
            (a, b) => (GROUP_ORDER[a.type] ?? 4) - (GROUP_ORDER[b.type] ?? 4)
          );
        } else {
          const organized = smartOrganizeRummyHand(
            oppHands[p.id] || [],
            wildCard?.rank
          );
          analyzedMap[p.id] = organized.analyzed;
          dPts =
            p.id === winnerId ? 0 : Math.max(2, Math.min(80, organized.deadwood));
        }

        dealScores[p.id] = dPts;
        const nextTotal = p.totalPts + dPts;
        const isOut = activeMode.id === "pool101" && nextTotal >= 101;
        return {
          ...p,
          totalPts: nextTotal,
          eliminated: p.eliminated || isOut,
        };
      });

      setPlayers(updatedPlayers);

      const totalWonPoints = updatedPlayers.reduce(
        (sum, p) => sum + (p.id === winnerId ? 0 : dealScores[p.id] || 0),
        0
      );

      const showdownHands = [...updatedPlayers]
        .sort((a, b) => {
          if (a.id === winnerId) return -1;
          if (b.id === winnerId) return 1;
          return dealScores[a.id] - dealScores[b.id];
        })
        .map((p) => {
          const wonDeal = p.id === winnerId;
          const pts = dealScores[p.id];
          return {
            id: p.id,
            name: p.name,
            isUser: p.isUser,
            wonDeal,
            dealPts: pts,
            totalPts: p.totalPts,
            eliminated: p.eliminated,
            statusTag: wonDeal
              ? "WINNER"
              : p.eliminated
              ? "ELIMINATED"
              : `LOST (-${pts} pts)`,
            pointsBig: wonDeal ? `+${totalWonPoints} pts` : `-${pts} pts`,
            pointsSub: wonDeal
              ? activeMode.id === "points"
                ? "WON PTS"
                : `WON • Tot ${p.totalPts}`
              : activeMode.id === "points"
              ? "LOST PTS"
              : `Tot ${p.totalPts} pts`,
            groups: analyzedMap[p.id] || [],
          };
        });

      setDealSummaryRows(showdownHands);
      setDealSummaryHeadline(
        `${headlineReason} • Winner took +${totalWonPoints} pts`
      );

      const userObj = updatedPlayers[0];
      const survivingOpps = updatedPlayers.slice(1).filter((p) => !p.eliminated);

      let matchOver = false;
      let userWonMatch = false;
      let matchTitle = headlineReason;
      let matchSubtitle = "";

      if (activeMode.id === "points") {
        matchOver = true;
        userWonMatch = winnerId === "user";
        matchTitle = userWonMatch ? "Valid Rummy Declaration!" : headlineReason;
        matchSubtitle = userWonMatch
          ? `Won +${totalWonPoints} points (0 deadwood)! Inspect all revealed hands below.`
          : `Winner collected +${totalWonPoints} points. You lost by ${userDealPts} pts.`;
      } else if (activeMode.id === "pool101") {
        if (userObj.eliminated) {
          matchOver = true;
          userWonMatch = false;
          matchTitle = "Eliminated from 101 Pool";
          matchSubtitle = `Cumulative score reached ${userObj.totalPts} pts (Limit: 101).`;
        } else if (survivingOpps.length === 0) {
          matchOver = true;
          userWonMatch = true;
          matchTitle = "101 Pool Champion!";
          matchSubtitle = `All rivals crossed 101 pts! Your total: ${userObj.totalPts} pts.`;
        }
      } else if (activeMode.id === "deals2") {
        if (dealNumber >= 2) {
          matchOver = true;
          const sorted = [...updatedPlayers].sort((a, b) => a.totalPts - b.totalPts);
          userWonMatch = sorted[0].isUser;
          matchTitle = userWonMatch
            ? "2-Deals Rummy Champion!"
            : `${sorted[0].name} Won 2-Deals`;
          matchSubtitle = `Lowest 2-Deal Total: ${sorted[0].totalPts} pts (Yours: ${userObj.totalPts} pts).`;
        }
      }

      if (matchOver) {
        if (userWonMatch) {
          soundFX.winFanfare();
          recordMatch({ won: true, coinDelta: activeMode.prizeCoins });
        } else {
          soundFX.loseTone();
          recordMatch({ won: false, coinDelta: 0 });
        }

        setResult({
          won: userWonMatch,
          title: matchTitle,
          subtitle: matchSubtitle,
          coinDelta: userWonMatch ? activeMode.prizeCoins : -activeMode.entryCoins,
          wildRank: wildCard?.rank || null,
          showdownHands,
        });
      } else {
        if (winnerId === "user") soundFX.winFanfare();
        else soundFX.chipClick();
        setPhase("DEAL_SUMMARY");
        setStatusText(
          `Deal #${dealNumber} Complete! Winner took +${totalWonPoints} pts`
        );
      }
    },
    [players, evalResult.analyzed, oppHands, wildCard, activeMode, dealNumber, recordMatch]
  );

  // ==========================================
  // CARD ARRANGE & GROUPING CONTROLS
  // ==========================================
  const toggleSelect = (cardId) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    soundFX.cardSnap();
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  const handleMoveCard = (dir) => {
    if (selectedIds.length !== 1) return;
    const targetId = selectedIds[0];
    let gIdx = -1;
    let cIdx = -1;

    userGroups.forEach((grp, gi) => {
      const ci = grp.findIndex((c) => c.id === targetId);
      if (ci !== -1) {
        gIdx = gi;
        cIdx = ci;
      }
    });
    if (gIdx === -1) return;

    const nextGroups = userGroups.map((g) => [...g]);
    const grp = nextGroups[gIdx];
    const newCIdx = cIdx + dir;

    if (newCIdx >= 0 && newCIdx < grp.length) {
      [grp[cIdx], grp[newCIdx]] = [grp[newCIdx], grp[cIdx]];
    } else if (dir === -1 && gIdx > 0) {
      const [card] = grp.splice(cIdx, 1);
      nextGroups[gIdx - 1].push(card);
    } else if (dir === 1 && gIdx < nextGroups.length - 1) {
      const [card] = grp.splice(cIdx, 1);
      nextGroups[gIdx + 1].unshift(card);
    } else {
      return;
    }

    soundFX.cardSnap();
    setUserGroups(sortGroupsByValidity(nextGroups, wildCard?.rank));
  };

  const handleCreateGroup = () => {
    if (selectedIds.length < 1) return;
    soundFX.cardDeal();
    const picked = [];
    const remaining = userGroups
      .map((grp) => {
        const stay = [];
        grp.forEach((c) => {
          if (selectedIds.includes(c.id)) picked.push(c);
          else stay.push(c);
        });
        return stay;
      })
      .filter((g) => g.length > 0);

    picked.sort((a, b) => a.value - b.value);
    setUserGroups(sortGroupsByValidity([...remaining, picked], wildCard?.rank));
    setSelectedIds([]);
  };

  const handleAddToGroup = (targetGroupIdx) => {
    if (selectedIds.length === 0) return;
    soundFX.cardSnap();
    const picked = [];
    const stripped = userGroups.map((grp) => {
      const stay = [];
      grp.forEach((c) => {
        if (selectedIds.includes(c.id)) picked.push(c);
        else stay.push(c);
      });
      return stay;
    });
    stripped[targetGroupIdx] = [...stripped[targetGroupIdx], ...picked].sort(
      (a, b) => a.value - b.value
    );
    setUserGroups(sortGroupsByValidity(stripped, wildCard?.rank));
    setSelectedIds([]);
  };

  const handleAutoSort = () => {
    soundFX.cardDeal();
    setUserGroups(smartAutoGroup(flatUserCards, wildCard?.rank));
    setSelectedIds([]);
  };

  const moveDraggedCardToGroup = useCallback(
    (cardId, destGroupIdx, destCardIdx = null) => {
      let draggedCard = null;
      const next = userGroups.map((grp) =>
        grp.filter((c) => {
          if (c.id === cardId) {
            draggedCard = c;
            return false;
          }
          return true;
        })
      );
      if (!draggedCard) return;

      if (destGroupIdx === "NEW") {
        next.push([draggedCard]);
      } else {
        const safeG = Math.max(0, Math.min(next.length - 1, destGroupIdx));
        if (destCardIdx !== null && destCardIdx >= 0) {
          next[safeG].splice(destCardIdx, 0, draggedCard);
        } else {
          next[safeG].push(draggedCard);
        }
      }

      soundFX.cardSnap();
      setUserGroups(sortGroupsByValidity(next, wildCard?.rank));
      setSelectedIds([]);
    },
    [userGroups, wildCard?.rank]
  );

  // ==========================================
  // DRAW / DISCARD / FINISH / SUBMIT
  // ==========================================
  const handleUserDraw = useCallback(
    (source) => {
      if (turnIdx !== 0 || phase !== "DRAW" || result) return;
      const { nextStock, nextDiscard } = getSafeStock(stock, discardPile);
      let drawn = null;

      if (source === "stock" && nextStock.length > 0) {
        const sCopy = [...nextStock];
        drawn = sCopy.pop();
        setStock(sCopy);
        setDiscardPile(nextDiscard);
      } else if (source === "discard" && nextDiscard.length > 0) {
        const dCopy = [...nextDiscard];
        drawn = dCopy.pop();
        setDiscardPile(dCopy);
        setStock(nextStock);
      }
      if (!drawn) return;

      soundFX.cardSnap();
      setUserGroups((prev) => {
        const ordered = sortGroupsByValidity(prev, wildCard?.rank);
        const ev = evaluateRummyGroups(ordered, wildCard?.rank);
        const lastIdx = ev.analyzed.length - 1;
        if (lastIdx >= 0 && ev.analyzed[lastIdx].type === "INVALID") {
          const copy = ordered.map((g) => [...g]);
          copy[lastIdx].push(drawn);
          return sortGroupsByValidity(copy, wildCard?.rank);
        }
        return sortGroupsByValidity([...ordered, [drawn]], wildCard?.rank);
      });

      setPhase("DISCARD");
      setTurnTimer(TURN_SECONDS);
      setStatusText("Hold & drag any card to group, Discard, or Finish!");
    },
    [turnIdx, phase, result, stock, discardPile, wildCard?.rank]
  );

  const handleUserDiscard = useCallback(
    (explicitId = null) => {
      if (turnIdx !== 0 || phase !== "DISCARD" || result) return;
      const targetId =
        explicitId || (selectedIds.length === 1 ? selectedIds[0] : null);
      if (!targetId) return;

      let discarded = null;
      const updated = userGroups
        .map((grp) =>
          grp.filter((c) => {
            if (c.id === targetId) {
              discarded = c;
              return false;
            }
            return true;
          })
        )
        .filter((g) => g.length > 0);

      if (!discarded) return;
      soundFX.cardSnap();
      setUserGroups(sortGroupsByValidity(updated, wildCard?.rank));
      setDiscardPile((prev) => [...prev, discarded]);
      setSelectedIds([]);
      setTurnCount((c) => c + 1);
      setTurnIdx(getNextActivePlayerIdx(0));
      setPhase("DRAW");
      setTurnTimer(TURN_SECONDS);
    },
    [
      turnIdx,
      phase,
      result,
      selectedIds,
      userGroups,
      wildCard?.rank,
      getNextActivePlayerIdx,
    ]
  );

  const handleStartFinish = useCallback(
    (explicitId = null) => {
      const targetId =
        explicitId || (selectedIds.length === 1 ? selectedIds[0] : null);
      if (turnIdx !== 0 || phase !== "DISCARD" || !targetId || result) return;

      let picked = null;
      const updated = userGroups
        .map((grp) =>
          grp.filter((c) => {
            if (c.id === targetId) {
              picked = c;
              return false;
            }
            return true;
          })
        )
        .filter((g) => g.length > 0);

      if (!picked) return;
      soundFX.chipClick();
      setFinishCard(picked);
      setUserGroups(sortGroupsByValidity(updated, wildCard?.rank));
      setSelectedIds([]);
      setPhase("USER_FINISH_REVIEW");
      setTurnTimer(TURN_SECONDS);
      setStatusText("Verify your 13 arranged cards & tap SUBMIT!");
    },
    [turnIdx, phase, selectedIds, result, userGroups, wildCard?.rank]
  );

  const handleCancelFinish = () => {
    if (phase !== "USER_FINISH_REVIEW" || !finishCard) return;
    soundFX.cardSnap();
    setUserGroups((prev) =>
      sortGroupsByValidity([...prev, [finishCard]], wildCard?.rank)
    );
    setFinishCard(null);
    setPhase("DISCARD");
    setStatusText("Finish cancelled. Hold & drag 1 card to Discard or Finish.");
  };

  const handleSubmitDeclaration = useCallback(() => {
    if (result) return;
    if (phase === "USER_FINISH_REVIEW") {
      if (evalResult.canDeclare) {
        concludeDeal("user", 0, "You Declared Valid Rummy!");
      } else {
        const fallbackWinner =
          players.find((p) => !p.isUser && !p.eliminated)?.id || "user";
        concludeDeal(fallbackWinner, 80, "Invalid Declaration (80 pts Penalty)");
      }
      return;
    }

    if (phase === "OPP_DECLARED_REVIEW") {
      concludeDeal(
        declaringPlayer?.id || players[1]?.id,
        evalResult.deadwood,
        `${declaringPlayer?.name || "Opponent"} Declared Rummy!`
      );
    }
  }, [result, phase, evalResult, concludeDeal, players, declaringPlayer]);

  const handleDrop = () => {
    if (result || phase === "DEAL_SUMMARY") return;
    const dropPts = turnCount === 0 ? 20 : 40;
    const winner = players.find((p) => !p.isUser && !p.eliminated);
    concludeDeal(
      winner?.id || "user",
      dropPts,
      turnCount === 0 ? "First Drop (20 pts)" : "Middle Drop (40 pts)"
    );
  };

  // ==========================================
  // ZERO-HANG 60FPS PRESS-AND-HOLD DRAG ENGINE
  // ==========================================
  const activateDragSession = useCallback((session) => {
    if (!session || session.active) return;
    session.active = true;
    suppressNextClickRef.current = true;
    soundFX.cardSnap();
    setDraggingCard(session.card);
    requestAnimationFrame(() => {
      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${session.lastX}px, ${session.lastY}px, 0) translate(-50%, -62%) scale(1.08) rotate(-3deg)`;
      }
    });
  }, []);

  const handleCardPointerDown = (e, card) => {
    if (phase === "DEAL_SUMMARY" || result) return;
    if (e.button !== undefined && e.button !== 0) return;

    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);

    const session = {
      card,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      active: false,
    };
    dragSessionRef.current = session;

    holdTimerRef.current = setTimeout(() => {
      if (dragSessionRef.current === session && !session.active) {
        activateDragSession(session);
      }
    }, 160);
  };

  useEffect(() => {
    const detectZone = (x, y) => {
      const els = document.elementsFromPoint(x, y);
      for (const el of els) {
        if (el.dataset?.dropFinish) return { key: "finish", type: "finish" };
        if (el.dataset?.dropDiscard) return { key: "discard", type: "discard" };
        if (el.dataset?.dropCard) {
          const [g, c] = el.dataset.dropCard.split(":").map(Number);
          return { key: `group-${g}`, type: "card", gIdx: g, cIdx: c };
        }
        if (el.dataset?.dropGroup !== undefined) {
          const g = Number(el.dataset.dropGroup);
          return { key: `group-${g}`, type: "group", gIdx: g };
        }
        if (el.dataset?.dropNewGroup) {
          return { key: "newGroup", type: "newGroup" };
        }
      }
      return null;
    };

    const onMove = (e) => {
      const session = dragSessionRef.current;
      if (!session) return;

      session.lastX = e.clientX;
      session.lastY = e.clientY;
      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;

      if (!session.active) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (holdTimerRef.current) {
            clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          dragSessionRef.current = null;
          return;
        }
        if (dy < -14) {
          if (holdTimerRef.current) {
            clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          activateDragSession(session);
        } else {
          return;
        }
      }

      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -62%) scale(1.08) rotate(-3deg)`;
      }

      const now = performance.now();
      if (now - lastHoverCheckRef.current > 70) {
        lastHoverCheckRef.current = now;
        const z = detectZone(e.clientX, e.clientY);
        const nextKey = z?.key || "";
        setHoverZoneKey((prev) => (prev === nextKey ? prev : nextKey));
      }
    };

    const onUp = (e) => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;

      if (!session.active) return;

      const zone = detectZone(e.clientX, e.clientY);
      setDraggingCard(null);
      setHoverZoneKey("");

      if (!zone) return;
      if (zone.type === "finish") {
        handleStartFinish(session.card.id);
      } else if (zone.type === "discard") {
        handleUserDiscard(session.card.id);
      } else if (zone.type === "card") {
        moveDraggedCardToGroup(session.card.id, zone.gIdx, zone.cIdx);
      } else if (zone.type === "group") {
        moveDraggedCardToGroup(session.card.id, zone.gIdx, null);
      } else if (zone.type === "newGroup") {
        moveDraggedCardToGroup(session.card.id, "NEW", null);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [
    activateDragSession,
    handleStartFinish,
    handleUserDiscard,
    moveDraggedCardToGroup,
  ]);

  const isUserClockActive =
    !setupOpen &&
    !result &&
    phase !== "DEAL_SUMMARY" &&
    (turnIdx === 0 ||
      phase === "USER_FINISH_REVIEW" ||
      phase === "OPP_DECLARED_REVIEW");

  useEffect(() => {
    if (!isUserClockActive) return;
    const id = setInterval(() => {
      setTurnTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isUserClockActive]);

  useEffect(() => {
    if (!isUserClockActive || turnTimer > 0) return;
    if (phase === "OPP_DECLARED_REVIEW" || phase === "USER_FINISH_REVIEW") {
      handleSubmitDeclaration();
    } else if (phase === "DRAW") {
      handleUserDraw("stock");
    } else if (phase === "DISCARD" && flatUserCards.length > 0) {
      handleUserDiscard(flatUserCards[flatUserCards.length - 1].id);
    }
  }, [
    isUserClockActive,
    turnTimer,
    phase,
    flatUserCards,
    handleSubmitDeclaration,
    handleUserDraw,
    handleUserDiscard,
  ]);

  // Smart Opponent AI
  useEffect(() => {
    if (
      setupOpen ||
      result ||
      turnIdx === 0 ||
      phase === "USER_FINISH_REVIEW" ||
      phase === "OPP_DECLARED_REVIEW" ||
      phase === "DEAL_SUMMARY" ||
      !players[turnIdx]
    ) {
      return;
    }

    const currOpp = players[turnIdx];
    if (currOpp.eliminated) {
      setTurnIdx(getNextActivePlayerIdx(turnIdx));
      return;
    }

    setStatusText(`${currOpp.shortName} is playing...`);

    const timer = setTimeout(() => {
      const hand = [...(oppHands[currOpp.id] || [])];
      const { nextStock, nextDiscard } = getSafeStock(stock, discardPile);
      let updatedStock = [...nextStock];
      let updatedDiscard = [...nextDiscard];

      const currentEval = smartOrganizeRummyHand(hand, wildCard?.rank);
      const topD = updatedDiscard[updatedDiscard.length - 1];

      let tookOpen = false;
      if (topD) {
        const test14 = [...hand, topD];
        let bestWithOpen = 999;
        for (const candDrop of test14) {
          if (candDrop.id === topD.id) continue;
          const ev = smartOrganizeRummyHand(
            test14.filter((c) => c.id !== candDrop.id),
            wildCard?.rank
          );
          if (ev.deadwood < bestWithOpen) bestWithOpen = ev.deadwood;
        }
        if (
          bestWithOpen < currentEval.deadwood ||
          isAnyJoker(topD, wildCard?.rank)
        ) {
          hand.push(updatedDiscard.pop());
          tookOpen = true;
        }
      }

      if (!tookOpen && updatedStock.length > 0) {
        hand.push(updatedStock.pop());
      }

      let bestDiscardIdx = 0;
      let bestDeadwood = 999;
      let bestEvalAfter = null;

      hand.forEach((cand, idx) => {
        if (isAnyJoker(cand, wildCard?.rank) && hand.length > 1) return;
        const remaining13 = hand.filter((_, i) => i !== idx);
        const ev = smartOrganizeRummyHand(remaining13, wildCard?.rank);
        const tieBreak = RUMMY_POINTS[cand.rank] || 0;
        if (
          ev.deadwood < bestDeadwood ||
          (ev.deadwood === bestDeadwood &&
            tieBreak > (RUMMY_POINTS[hand[bestDiscardIdx]?.rank] || 0))
        ) {
          bestDeadwood = ev.deadwood;
          bestDiscardIdx = idx;
          bestEvalAfter = ev;
        }
      });

      const [thrown] = hand.splice(bestDiscardIdx, 1);
      if (thrown) updatedDiscard.push(thrown);

      soundFX.cardSnap();
      setStock(updatedStock);
      setDiscardPile(updatedDiscard);
      setOppHands((prev) => ({ ...prev, [currOpp.id]: hand }));

      const finalEval =
        bestEvalAfter || smartOrganizeRummyHand(hand, wildCard?.rank);

      if (finalEval.canDeclare) {
        soundFX.turnAlert();
        setDeclaringPlayer(currOpp);
        setFinishCard(thrown || null);
        setPhase("OPP_DECLARED_REVIEW");
        setTurnTimer(TURN_SECONDS);
        setStatusText(
          `${currOpp.shortName} DECLARED RUMMY (0 pts)! Arrange your cards & Submit!`
        );
        return;
      }

      const nextIdx = getNextActivePlayerIdx(turnIdx);
      setTurnIdx(nextIdx);
      if (nextIdx === 0) {
        setPhase("DRAW");
        setTurnTimer(TURN_SECONDS);
        setStatusText("Your Turn: Draw from Deck or Open Pile");
        soundFX.turnAlert();
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [
    setupOpen,
    result,
    turnIdx,
    phase,
    players,
    oppHands,
    stock,
    discardPile,
    wildCard,
    getNextActivePlayerIdx,
  ]);

  const topDiscard = discardPile[discardPile.length - 1] || null;
  const isReviewMode =
    phase === "USER_FINISH_REVIEW" || phase === "OPP_DECLARED_REVIEW";

  const renderOppSeat = (opp, seatIdx, align) =>
    opp ? (
      <PlayerSeatBadge
        player={opp}
        align={align}
        active={!isReviewMode && phase !== "DEAL_SUMMARY" && turnIdx === seatIdx}
        folded={opp.eliminated}
        winner={declaringPlayer?.id === opp.id}
        subtitle={
          opp.eliminated
            ? "Eliminated"
            : activeMode.id === "points"
            ? `${oppHands[opp.id]?.length || 13} cards`
            : `${opp.totalPts} pts`
        }
        badgeText={declaringPlayer?.id === opp.id ? "DECLARED ✓" : ""}
        badgeTone="emerald"
      />
    ) : null;

  return (
    <GameShell
      game={game}
      statusText={statusText}
      roundLabel={`${activeMode.name}${
        activeMode.id !== "points" ? ` • D${dealNumber}` : ""
      } • ${evalResult.deadwood} pts`}
      result={result}
      onPlayAgain={handlePlayAgain}
      onSearchTable={handleSearchTable}
    >
      {setupOpen && (
        <GameSetupModal
          game={game}
          modes={RUMMY_MODES}
          onStartMatch={handleStartMatch}
        />
      )}

      {/* FULL-SCREEN DEAL SHOWDOWN OVERLAY (Landscape & Portrait Zero Cutoff — Next Deal Button Always Visible!) */}
      {phase === "DEAL_SUMMARY" && !result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-amber-400/50 bg-gradient-to-b from-[#23101c] to-[#10070d] p-2.5 sm:p-4 shadow-2xl animate-deal max-h-[94dvh] flex flex-col gap-2 overflow-hidden">
            {/* Compact Top Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950 shadow">
                  <Trophy className="h-4 w-4" />
                </div>
                <div className="min-w-0 leading-tight">
                  <h2 className="truncate text-xs sm:text-base font-black text-amber-300">
                    Deal #{dealNumber} Showdown ({activeMode.name})
                  </h2>
                  {dealSummaryHeadline && (
                    <p className="truncate text-[10px] sm:text-xs text-slate-300">
                      {dealSummaryHeadline}
                    </p>
                  )}
                </div>
              </div>

              <button
                onClick={() => startDeal(players, dealNumber + 1, activeMode)}
                className="shrink-0 inline-flex items-center gap-1 rounded-xl gk-btn-primary px-3.5 py-1.5 text-[11px] sm:text-xs font-black text-white shadow-lg"
              >
                Next Deal (#{dealNumber + 1})
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Scrollable All-Players Card Showdown List */}
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1.5 pr-0.5">
              {dealSummaryRows.map((row, idx) => (
                <div
                  key={row.id || idx}
                  className={`rounded-xl border p-2 flex items-center justify-between gap-2.5 ${
                    row.wonDeal
                      ? "bg-emerald-950/60 border-emerald-400/55"
                      : row.isUser
                      ? "bg-amber-500/15 border-amber-400/45"
                      : "bg-black/45 border-white/10"
                  }`}
                >
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-center gap-2 min-w-0 text-[11px]">
                      <span className="font-black text-white truncate">
                        #{idx + 1} {row.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-[1px] text-[9px] font-black shrink-0 ${
                          row.wonDeal
                            ? "bg-emerald-500 text-slate-950"
                            : "bg-rose-500/25 text-rose-200 border border-rose-400/30"
                        }`}
                      >
                        {row.statusTag}
                      </span>
                    </div>

                    <div className="flex flex-nowrap items-end gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {(row.groups || []).map((grp, gIdx) => (
                        <div
                          key={gIdx}
                          className="shrink-0 flex flex-col items-center gap-0.5 rounded-lg bg-black/40 px-1 py-0.5 border border-white/10"
                        >
                          <span
                            className={`rounded px-1 text-[7px] font-black leading-tight ${
                              grp.type === "PURE"
                                ? "bg-emerald-500 text-slate-950"
                                : grp.type === "SEQ"
                                ? "bg-sky-400 text-slate-950"
                                : grp.type === "SET"
                                ? "bg-violet-400 text-slate-950"
                                : grp.type === "JOKER"
                                ? "bg-amber-400 text-slate-950"
                                : "bg-rose-900/80 text-rose-200"
                            }`}
                          >
                            {grp.type === "PURE"
                              ? "PURE"
                              : grp.type === "SEQ"
                              ? "SEQ"
                              : grp.type === "SET"
                              ? "SET"
                              : grp.type === "JOKER"
                              ? "JOKER"
                              : "PTS"}
                          </span>
                          <div className="flex items-center -space-x-2">
                            {grp.cards.map((c) => (
                              <PlayingCard
                                key={c.id}
                                card={c}
                                isWild={isAnyJoker(c, wildCard?.rank)}
                                size="xs"
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right Side Points Box */}
                  <div
                    className={`shrink-0 flex flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 min-w-[78px] sm:min-w-[92px] text-center ${
                      row.wonDeal
                        ? "bg-emerald-500/20 border-emerald-400/60"
                        : "bg-rose-500/15 border-rose-400/35"
                    }`}
                  >
                    <span
                      className={`text-xs sm:text-sm font-mono font-black leading-none ${
                        row.wonDeal ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {row.pointsBig}
                    </span>
                    <span
                      className={`mt-1 text-[8px] font-black uppercase tracking-wide ${
                        row.wonDeal ? "text-amber-300" : "text-slate-300"
                      }`}
                    >
                      {row.pointsSub}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Pinned Bottom Next Deal Button */}
            <div className="shrink-0 flex items-center justify-center pt-1 border-t border-white/10">
              <button
                onClick={() => startDeal(players, dealNumber + 1, activeMode)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl gk-btn-primary px-8 py-2 text-xs sm:text-sm font-black text-white shadow-lg"
              >
                Start Next Deal (#{dealNumber + 1})
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GPU-Accelerated Floating Drag Card */}
      {draggingCard && (
        <div
          ref={ghostRef}
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            zIndex: 95,
            pointerEvents: "none",
            willChange: "transform",
          }}
        >
          <PlayingCard
            card={draggingCard}
            isWild={isAnyJoker(draggingCard, wildCard?.rank)}
            size="md"
            selected
          />
        </div>
      )}

      <OvalTable
        feltTheme="green"
        topSeat={renderOppSeat(players[2], 2, "center")}
        leftSeat={renderOppSeat(players[1], 1, "left")}
        rightSeat={renderOppSeat(players[3], 3, "right")}
        center={
          <div className="flex flex-col items-center justify-center gap-1.5 w-full">
            {/* SINGLE HORIZONTAL ROW: Piles Glide Smoothly Left When ">" Drawer Opens Right */}
            <div className="flex items-center justify-center w-full px-1 transition-all duration-300">
              <div className="flex items-end gap-1.5 sm:gap-3 shrink-0 transition-all duration-300">
                {wildCard && (
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-[8px] font-black text-amber-300 flex items-center gap-0.5">
                      <Sparkles className="h-2.5 w-2.5" /> {wildCard.rank} JKR
                    </span>
                    <PlayingCard card={wildCard} isWild size="sm" />
                  </div>
                )}

                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] font-bold text-slate-200">
                    Deck ({stock.length})
                  </span>
                  <div
                    className={
                      turnIdx === 0 && phase === "DRAW"
                        ? "ring-2 ring-amber-400 rounded-md animate-pulse"
                        : ""
                    }
                  >
                    <PlayingCard
                      faceDown
                      size="sm"
                      onClick={() => handleUserDraw("stock")}
                    />
                  </div>
                </div>

                <div
                  data-drop-finish="true"
                  className={`flex flex-col items-center gap-0.5 rounded-lg p-0.5 transition ${
                    hoverZoneKey === "finish"
                      ? "ring-2 ring-emerald-400 bg-emerald-400/25 scale-105"
                      : ""
                  }`}
                >
                  <span className="text-[8px] font-black text-rose-300">
                    Finish
                  </span>
                  {finishCard ? (
                    <PlayingCard
                      card={finishCard}
                      isWild={isAnyJoker(finishCard, wildCard?.rank)}
                      size="sm"
                      className="ring-2 ring-rose-500"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStartFinish()}
                      disabled={
                        turnIdx !== 0 ||
                        phase !== "DISCARD" ||
                        selectedIds.length !== 1
                      }
                      className="gk-card-sm rounded-md border border-dashed border-amber-400/60 bg-black/35 flex flex-col items-center justify-center text-[8px] font-black text-amber-300 disabled:opacity-45"
                    >
                      FINISH
                    </button>
                  )}
                </div>

                <div className="flex items-end gap-1">
                  <div
                    data-drop-discard="true"
                    className={`flex flex-col items-center gap-0.5 rounded-lg p-0.5 transition ${
                      hoverZoneKey === "discard"
                        ? "ring-2 ring-amber-400 bg-amber-400/25 scale-105"
                        : ""
                    }`}
                  >
                    <span className="text-[8px] font-bold text-slate-200">
                      Open ({discardPile.length})
                    </span>
                    <div
                      className={
                        turnIdx === 0 && phase === "DRAW"
                          ? "ring-2 ring-emerald-400 rounded-md"
                          : ""
                      }
                    >
                      {topDiscard ? (
                        <PlayingCard
                          card={topDiscard}
                          isWild={isAnyJoker(topDiscard, wildCard?.rank)}
                          playable={turnIdx === 0 && phase === "DRAW"}
                          size="sm"
                          animate="animate-play"
                          onClick={() => handleUserDraw("discard")}
                        />
                      ) : (
                        <div className="gk-card-sm rounded-md border border-dashed border-white/25" />
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundFX.chipClick();
                      setShowDiscardDrawer((v) => !v);
                    }}
                    title="Open Discarded Cards"
                    className={`h-11 sm:h-14 w-6 rounded-lg border flex flex-col items-center justify-center transition shadow-md ${
                      showDiscardDrawer
                        ? "bg-amber-400 text-slate-950 border-amber-200"
                        : "bg-black/70 hover:bg-black/90 text-amber-300 border-amber-400/55"
                    }`}
                  >
                    {showDiscardDrawer ? (
                      <ChevronLeft className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                    <span className="text-[7px] font-black leading-none">
                      {discardPile.length}
                    </span>
                  </button>
                </div>
              </div>

              <div
                className={`overflow-hidden transition-all duration-300 ease-out self-end ${
                  showDiscardDrawer
                    ? "max-w-[190px] sm:max-w-[290px] md:max-w-[360px] opacity-100 ml-1.5"
                    : "max-w-0 opacity-0 ml-0 pointer-events-none"
                }`}
              >
                <div className="rounded-xl bg-black/88 border border-amber-400/55 px-2 py-1 shadow-xl">
                  <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {groupedDiscards.map((grp) => (
                      <div
                        key={grp.key}
                        className="shrink-0 flex flex-col items-center gap-0.5 rounded-lg bg-white/[0.06] border border-white/10 px-1 py-0.5"
                      >
                        <span
                          className={`text-[8px] font-black leading-none ${
                            grp.isRed ? "text-rose-400" : "text-slate-200"
                          }`}
                        >
                          {grp.label} ({grp.cards.length})
                        </span>
                        <div className="flex items-center -space-x-2">
                          {grp.cards.map((c, idx) => (
                            <PlayingCard
                              key={`${c.id}-${idx}`}
                              card={c}
                              isWild={isAnyJoker(c, wildCard?.rank)}
                              size="xs"
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {isReviewMode && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-black/88 border border-amber-400 px-3 py-1 text-[10px] sm:text-xs animate-deal">
                <span className="font-bold text-amber-200">
                  {phase === "USER_FINISH_REVIEW"
                    ? evalResult.canDeclare
                      ? "Valid 0 pts! Submit to Win!"
                      : `Deadwood: ${evalResult.deadwood} pts`
                    : `${declaringPlayer?.shortName} Declared! Submit (${evalResult.deadwood} pts)`}
                </span>
                {phase === "USER_FINISH_REVIEW" && (
                  <button
                    onClick={handleCancelFinish}
                    className="inline-flex items-center gap-0.5 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold text-rose-300"
                  >
                    <XCircle className="h-3 w-3" /> Cancel
                  </button>
                )}
                <button
                  onClick={handleSubmitDeclaration}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-0.5 text-[10px] sm:text-xs font-black text-slate-950"
                >
                  <Send className="h-3 w-3" /> Submit
                </button>
              </div>
            )}
          </div>
        }
        bottomDock={
          <div className="rounded-2xl bg-black/65 border border-white/10 px-2 py-1.5 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 text-[10px] px-1">
              <div className="flex items-center gap-2.5 truncate">
                <span
                  className={`font-black ${
                    evalResult.pureSeqCount >= 1
                      ? "text-emerald-400"
                      : "text-amber-300"
                  }`}
                >
                  Pure: {evalResult.pureSeqCount >= 1 ? "✓" : "0/1"}
                </span>
                <span
                  className={`font-black ${
                    evalResult.seqCount >= 2 ? "text-emerald-400" : "text-slate-300"
                  }`}
                >
                  Seq: {evalResult.seqCount}/2
                </span>
                <span className="font-black text-rose-300">
                  Pts: {evalResult.deadwood}
                </span>
                {wildCard && (
                  <span className="hidden sm:inline text-amber-200">
                    Wild: {wildCard.rank} ({SUIT_SYMBOLS[wildCard.suit]})
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeMode.id !== "points" && players[0] && (
                  <span className="text-sky-300 font-bold">
                    Total: {players[0].totalPts}
                  </span>
                )}
                {isUserClockActive && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-2 py-[1px] font-mono font-black ${
                      turnTimer <= 8
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-amber-400/20 text-amber-300"
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" /> {turnTimer}s
                  </span>
                )}
              </div>
            </div>

            <div
              className="flex flex-nowrap items-end overflow-x-auto no-scrollbar gap-2 px-1 pt-2 pb-0.5"
              style={{ touchAction: draggingCard ? "none" : "pan-x" }}
            >
              {evalResult.analyzed.map((grp, gIdx) => {
                const isGroupHovered = hoverZoneKey === `group-${gIdx}`;
                return (
                  <div
                    key={gIdx}
                    data-drop-group={gIdx}
                    className={`shrink-0 flex flex-col items-center gap-0.5 rounded-lg px-1 py-0.5 border transition ${
                      isGroupHovered
                        ? "bg-amber-400/20 border-amber-400 ring-1 ring-amber-400"
                        : "bg-white/[0.04] border-white/10"
                    } ${gIdx === 0 ? "ml-auto" : ""} ${
                      gIdx === evalResult.analyzed.length - 1 && !draggingCard
                        ? "mr-auto"
                        : ""
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span
                        className={`rounded-full px-1.5 py-[1px] text-[8px] font-black leading-none ${
                          grp.type === "PURE"
                            ? "bg-emerald-500 text-slate-950"
                            : grp.type === "SEQ"
                            ? "bg-sky-400 text-slate-950"
                            : grp.type === "SET"
                            ? "bg-violet-400 text-slate-950"
                            : grp.type === "JOKER"
                            ? "bg-amber-400 text-slate-950"
                            : "bg-black/70 text-rose-300"
                        }`}
                      >
                        {grp.type === "PURE"
                          ? "PURE ✓"
                          : grp.type === "SEQ"
                          ? "SEQ ✓"
                          : grp.type === "SET"
                          ? "SET ✓"
                          : grp.type === "JOKER"
                          ? "JOKER ✓"
                          : "PTS"}
                      </span>
                      {selectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleAddToGroup(gIdx)}
                          className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1 py-[1px] text-[8px] font-black text-slate-950"
                        >
                          <FolderPlus className="h-2.5 w-2.5" />+
                        </button>
                      )}
                    </div>

                    <div className="flex items-center">
                      {grp.cards.map((card, cIdx) => {
                        const isDraggingThis = draggingCard?.id === card.id;
                        return (
                          <div
                            key={card.id}
                            data-drop-card={`${gIdx}:${cIdx}`}
                            onPointerDown={(e) => handleCardPointerDown(e, card)}
                            style={{
                              marginLeft:
                                cIdx === 0 ? 0 : "var(--c-fan-overlap)",
                            }}
                            className={isDraggingThis ? "opacity-20" : ""}
                          >
                            <PlayingCard
                              card={card}
                              size="md"
                              isWild={isAnyJoker(card, wildCard?.rank)}
                              selected={selectedIds.includes(card.id)}
                              playable
                              onClick={() => toggleSelect(card.id)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {draggingCard && (
                <div
                  data-drop-new-group="true"
                  className={`shrink-0 mr-auto h-[66px] sm:h-[82px] w-14 rounded-lg border-2 border-dashed flex items-center justify-center text-[9px] font-black text-center px-1 transition ${
                    hoverZoneKey === "newGroup"
                      ? "border-emerald-400 bg-emerald-400/25 text-emerald-200"
                      : "border-white/25 bg-white/5 text-slate-300"
                  }`}
                >
                  + New Group
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar">
              <button
                onClick={() => handleMoveCard(-1)}
                disabled={selectedIds.length !== 1}
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 px-2 py-1 text-[10px] font-bold text-white"
              >
                <ArrowLeft className="h-3 w-3" />
              </button>
              <button
                onClick={() => handleMoveCard(1)}
                disabled={selectedIds.length !== 1}
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 px-2 py-1 text-[10px] font-bold text-white"
              >
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                onClick={handleCreateGroup}
                disabled={selectedIds.length < 1}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-sky-600 disabled:opacity-30 px-2.5 py-1 text-[10px] font-bold text-white"
              >
                <Layers className="h-3 w-3" /> Group ({selectedIds.length})
              </button>
              <button
                onClick={handleAutoSort}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[10px] font-bold text-white"
              >
                <Shuffle className="h-3 w-3" /> Sort
              </button>

              {!isReviewMode && phase !== "DEAL_SUMMARY" && (
                <>
                  <button
                    onClick={() => handleUserDiscard()}
                    disabled={
                      turnIdx !== 0 ||
                      phase !== "DISCARD" ||
                      selectedIds.length !== 1
                    }
                    className="shrink-0 rounded-lg gk-btn-gold disabled:opacity-30 px-3 py-1 text-[10px] font-black"
                  >
                    Discard
                  </button>
                  <button
                    onClick={() => handleStartFinish()}
                    disabled={
                      turnIdx !== 0 ||
                      phase !== "DISCARD" ||
                      selectedIds.length !== 1
                    }
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500 disabled:opacity-30 px-3 py-1 text-[10px] font-black text-slate-950"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Finish
                  </button>
                  <button
                    onClick={handleDrop}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-rose-900/85 hover:bg-rose-700 px-2.5 py-1 text-[10px] font-bold text-rose-100"
                  >
                    <Flag className="h-3 w-3" /> Drop
                  </button>
                </>
              )}
            </div>
          </div>
        }
      />
    </GameShell>
  );
}
