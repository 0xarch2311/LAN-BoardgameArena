/**
 * logic.js — Pure game logic for Poker.
 *
 * LEARNING NOTE — Separation of Concerns:
 * This file contains ZERO framework code. No boardgame.io, no Socket.io,
 * no React. It's just plain JavaScript functions that transform data.
 *
 * Why does this matter?
 *   - These functions are independently testable (pass in data, check output)
 *   - They can be reused by the server AND by the client for local validation
 *   - Bugs in game logic are isolated from bugs in networking or UI
 *
 * This is one of the most important patterns in backend development:
 * separate your RULES (what can happen) from your TRANSPORT (how it's sent)
 * from your VIEW (how it's displayed).
 */

// ---------------------------------------------------------------------------
// Deck generation
// ---------------------------------------------------------------------------

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/**
 * Creates a fresh, ordered 52-card deck.
 * Each card is a plain object: { suit: '♠', rank: 'A', id: 'A♠' }
 * Using plain objects (not classes) keeps state JSON-serializable —
 * boardgame.io requires this because state is sent over the network as JSON.
 */
function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank, id: `${rank}${suit}` });
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle — the correct way to shuffle an array.
 * Works by iterating backwards and swapping each element with a random
 * earlier element. Produces a uniformly random permutation.
 *
 * NOTE: boardgame.io provides `ctx.random.Shuffle()` which is server-side
 * seeded randomness (reproducible and cheat-proof). We use that in index.js.
 * This function is kept here for testing and reference.
 *
 * @param {Array} deck - Array to shuffle (mutates a copy)
 * @returns {Array} Shuffled copy
 */
function shuffle(deck) {
  const d = [...deck];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

/**
 * Deals `count` cards from the top of the deck.
 * Returns { cards: [...], remaining: [...] } so the original deck isn't mutated.
 */
function deal(deck, count) {
  return {
    cards: deck.slice(0, count),
    remaining: deck.slice(count),
  };
}

// ---------------------------------------------------------------------------
// Hand Evaluation
// ---------------------------------------------------------------------------

// Numeric rank values for comparison (2=2, ..., A=14)
const RANK_VALUE = Object.fromEntries(
  RANKS.map((r, i) => [r, i + 2])
);

/**
 * Evaluates a 5–7 card hand and returns its ranking.
 * For 7 cards (2 hole + 5 community), finds the best 5-card combination.
 *
 * Hand rankings (higher = better):
 *   8 = Royal Flush
 *   7 = Straight Flush
 *   6 = Four of a Kind
 *   5 = Full House
 *   4 = Flush
 *   3 = Straight
 *   2 = Three of a Kind
 *   1 = Two Pair
 *   0 = One Pair / High Card  (tiebreaker by kickers)
 *
 * @param {Array} cards - Array of card objects ({ suit, rank })
 * @returns {{ rank: number, name: string, tiebreakers: number[] }}
 */
function evaluateHand(cards) {
  if (cards.length > 5) {
    // Try all C(n,5) combinations and return the best
    return bestHand(cards);
  }
  return evaluate5(cards);
}

/** Finds the best 5-card hand from a set of cards */
function bestHand(cards) {
  let best = null;
  const combos = combinations(cards, 5);
  for (const combo of combos) {
    const result = evaluate5(combo);
    if (!best || compareHands(result, best) > 0) {
      best = result;
    }
  }
  return best;
}

/** Generate all k-combinations of an array */
function combinations(arr, k) {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [first, ...rest] = arr;
  const withFirst = combinations(rest, k - 1).map(c => [first, ...c]);
  const withoutFirst = combinations(rest, k);
  return [...withFirst, ...withoutFirst];
}

/** Evaluate exactly 5 cards */
function evaluate5(cards) {
  const values = cards.map(c => RANK_VALUE[c.rank]).sort((a, b) => b - a);
  const suits = cards.map(c => c.suit);
  const isFlush = new Set(suits).size === 1;
  const isStraight = checkStraight(values);

  const counts = countBy(values);
  const groups = Object.values(counts).sort((a, b) => b - a);

  if (isFlush && isStraight) {
    const isRoyal = values[0] === 14 && values[4] === 10;
    return isRoyal
      ? { rank: 8, name: 'Royal Flush', tiebreakers: values }
      : { rank: 7, name: 'Straight Flush', tiebreakers: values };
  }
  if (groups[0] === 4) return { rank: 6, name: 'Four of a Kind', tiebreakers: sortedByCount(values, counts) };
  if (groups[0] === 3 && groups[1] === 2) return { rank: 5, name: 'Full House', tiebreakers: sortedByCount(values, counts) };
  if (isFlush) return { rank: 4, name: 'Flush', tiebreakers: values };
  if (isStraight) return { rank: 3, name: 'Straight', tiebreakers: values };
  if (groups[0] === 3) return { rank: 2, name: 'Three of a Kind', tiebreakers: sortedByCount(values, counts) };
  if (groups[0] === 2 && groups[1] === 2) return { rank: 1, name: 'Two Pair', tiebreakers: sortedByCount(values, counts) };
  return { rank: 0, name: groups[0] === 2 ? 'One Pair' : 'High Card', tiebreakers: sortedByCount(values, counts) };
}

function checkStraight(sortedValues) {
  // Standard straight
  if (sortedValues[0] - sortedValues[4] === 4 && new Set(sortedValues).size === 5) return true;
  // Wheel: A-2-3-4-5 (Ace counts as low)
  const wheel = [14, 5, 4, 3, 2];
  return JSON.stringify(sortedValues) === JSON.stringify(wheel);
}

function countBy(values) {
  return values.reduce((acc, v) => { acc[v] = (acc[v] || 0) + 1; return acc; }, {});
}

/** Returns values ordered by group size desc, then value desc — for tiebreakers */
function sortedByCount(values, counts) {
  return values.sort((a, b) => {
    const countDiff = counts[b] - counts[a];
    return countDiff !== 0 ? countDiff : b - a;
  });
}

/**
 * Compares two hand evaluation results.
 * @returns positive if h1 > h2, negative if h1 < h2, 0 if tie
 */
function compareHands(h1, h2) {
  if (h1.rank !== h2.rank) return h1.rank - h2.rank;
  for (let i = 0; i < Math.max(h1.tiebreakers.length, h2.tiebreakers.length); i++) {
    const diff = (h1.tiebreakers[i] || 0) - (h2.tiebreakers[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Pot & Chip Helpers
// ---------------------------------------------------------------------------

/**
 * Determines winner(s) among players still in the hand.
 * Returns an array of playerIDs to handle split pots (ties).
 *
 * @param {Object} players - Map of playerID → { hand, folded }
 * @param {Array} communityCards - The 5 shared cards
 * @returns {string[]} Array of winning playerIDs
 */
function determineWinners(players, communityCards) {
  const activePlayers = Object.entries(players).filter(([, p]) => !p.folded);
  if (activePlayers.length === 1) return [activePlayers[0][0]];

  let winners = [];
  let bestHandResult = null;

  for (const [id, player] of activePlayers) {
    const allCards = [...player.hand, ...communityCards];
    const result = evaluateHand(allCards);

    if (!bestHandResult || compareHands(result, bestHandResult) > 0) {
      winners = [id];
      bestHandResult = result;
    } else if (compareHands(result, bestHandResult) === 0) {
      winners.push(id);
    }
  }

  return winners;
}

module.exports = { createDeck, shuffle, deal, evaluateHand, compareHands, determineWinners };
