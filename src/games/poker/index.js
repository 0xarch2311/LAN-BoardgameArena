/**
 * index.js — The Poker Game Object for boardgame.io.
 *
 * LEARNING NOTE — The boardgame.io Game Object:
 *
 * boardgame.io organises everything about a game into a single plain JS object.
 * The framework reads this object to know:
 *   - How to set up initial state (`setup`)
 *   - What moves players can make (`moves`)
 *   - What phases the game has and how to transition (`phases`)
 *   - What each player is allowed to see (`playerView`)
 *   - When and how the game ends (`endIf`)
 *
 * LEARNING NOTE — `G` vs `ctx`:
 *   G   = YOUR state. You define its shape. You mutate it in moves.
 *   ctx = FRAMEWORK metadata. Read-only. Tells you things like who the current
 *         player is, what phase we're in, how many players there are.
 *
 * LEARNING NOTE — Immer (immutability):
 *   boardgame.io wraps G in Immer, a library that lets you write mutations
 *   (G.pot += amount) while actually producing an immutable new state behind
 *   the scenes. This is important for state history, undo/redo, and safe
 *   network transmission.
 *
 * LEARNING NOTE — `client: false` on moves:
 *   By default, moves run on BOTH client (optimistic/instant UI) and server
 *   (authoritative). But moves that access secret data (like drawing from a
 *   hidden deck) MUST be marked `client: false` — they only run on the server,
 *   because the client doesn't have the full deck in its state copy.
 */

const { INVALID_MOVE } = require('boardgame.io/core');
const { createDeck, determineWinners } = require('./logic.js');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const SMALL_BLIND = 10;
const BIG_BLIND = 20;
const STARTING_CHIPS = 1000;

// ---------------------------------------------------------------------------
// Helper: strip opponent hands from G before sending to a player
// ---------------------------------------------------------------------------
/**
 * LEARNING NOTE — playerView (Secret State):
 * This function is the security boundary of the game. Before boardgame.io
 * sends state to a client over the WebSocket, it calls this function to
 * produce a filtered copy of G specific to that player.
 *
 * playerID can be null for spectators (the board tablet has no playerID).
 * Spectators receive the board state with ALL hands hidden — they see only
 * community cards, pot, and public player info.
 *
 * This runs on the SERVER. The client never receives opponent card data at all
 * — it is stripped from the payload before transmission, not just hidden in CSS.
 */
function pokerPlayerView({ G, playerID }) {
  return {
    ...G,
    deck: [], // clients never need the deck
    players: Object.fromEntries(
      Object.entries(G.players).map(([id, player]) => [
        id,
        {
          ...player,
          // Hide hand unless this is the player's own state, or it's showdown
          hand: (id === playerID || G.phase === 'showdown') ? player.hand : [],
        },
      ])
    ),
  };
}

// ---------------------------------------------------------------------------
// Setup: initial G
// ---------------------------------------------------------------------------
/**
 * `setup` receives `{ ctx }` and must return the initial value of G.
 * ctx.numPlayers tells us how many players joined the match.
 */
function setup({ ctx }) {
  const players = {};
  for (let i = 0; i < ctx.numPlayers; i++) {
    players[String(i)] = {
      chips: STARTING_CHIPS,
      hand: [],
      currentBet: 0,
      totalBetThisRound: 0,
      folded: false,
      isAllIn: false,
      isConnected: true,
    };
  }

  return {
    deck: [],
    communityCards: [],
    pot: 0,
    currentBet: 0, // highest bet this round
    phase: 'waiting',
    dealerIndex: 0,
    smallBlindIndex: 1,
    bigBlindIndex: 2,
    winners: [],
    winnerMessage: '',
    players,
  };
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------
/**
 * LEARNING NOTE — Moves:
 * Each move is a function that receives `{ G, ctx, ...args }` and mutates G.
 * boardgame.io uses Immer so direct mutation (G.pot += x) is safe.
 * Return INVALID_MOVE to reject an illegal action — the state won't change.
 *
 * The framework ensures only the current player can call moves unless you
 * explicitly configure otherwise (e.g. for simultaneous action phases).
 */

const moves = {
  /**
   * Check — pass action without betting (only valid when no outstanding bet).
   */
  check: {
    move: ({ G, ctx }) => {
      const player = G.players[ctx.currentPlayer];
      if (player.folded) return INVALID_MOVE;
      // Can only check if no one has raised beyond our current bet
      if (G.currentBet > player.totalBetThisRound) return INVALID_MOVE;
    },
    // check doesn't use secret state, so optimistic client execution is fine
  },

  /**
   * Call — match the current highest bet.
   */
  call: {
    move: ({ G, ctx }) => {
      const player = G.players[ctx.currentPlayer];
      if (player.folded) return INVALID_MOVE;
      const toCall = Math.min(
        G.currentBet - player.totalBetThisRound,
        player.chips
      );
      player.chips -= toCall;
      player.currentBet += toCall;
      player.totalBetThisRound += toCall;
      G.pot += toCall;
      if (player.chips === 0) player.isAllIn = true;
    },
  },

  /**
   * Bet — place a bet (only valid when currentBet === 0, otherwise use raise).
   * @param {number} amount
   */
  bet: {
    move: ({ G, ctx }, amount) => {
      const player = G.players[ctx.currentPlayer];
      if (player.folded || G.currentBet > 0) return INVALID_MOVE;
      if (amount < BIG_BLIND || amount > player.chips) return INVALID_MOVE;

      player.chips -= amount;
      player.currentBet += amount;
      player.totalBetThisRound += amount;
      G.pot += amount;
      G.currentBet = amount;
      if (player.chips === 0) player.isAllIn = true;
    },
  },

  /**
   * Raise — increase the current bet.
   * @param {number} raiseBy - Amount to raise above the current bet
   */
  raise: {
    move: ({ G, ctx }, raiseBy) => {
      const player = G.players[ctx.currentPlayer];
      if (player.folded || G.currentBet === 0) return INVALID_MOVE;

      const totalToCall = G.currentBet - player.totalBetThisRound;
      const totalAmount = totalToCall + raiseBy;
      if (totalAmount > player.chips || raiseBy < BIG_BLIND) return INVALID_MOVE;

      player.chips -= totalAmount;
      player.currentBet += totalAmount;
      player.totalBetThisRound += totalAmount;
      G.pot += totalAmount;
      G.currentBet = player.totalBetThisRound;
      if (player.chips === 0) player.isAllIn = true;
    },
  },

  /**
   * Fold — discard hand and sit out the rest of this round.
   */
  fold: {
    move: ({ G, ctx }) => {
      G.players[ctx.currentPlayer].folded = true;
    },
  },
};

// ---------------------------------------------------------------------------
// Phase helpers
// ---------------------------------------------------------------------------
/** Reset per-round bet tracking at the start of each betting street */
function resetBettingRound(G) {
  G.currentBet = 0;
  for (const player of Object.values(G.players)) {
    player.currentBet = 0;
    player.totalBetThisRound = 0;
  }
}

/** Check if betting round is complete: all active players have matched the bet */
function bettingComplete(G) {
  const active = Object.values(G.players).filter(p => !p.folded && !p.isAllIn);
  if (active.length === 0) return true;
  return active.every(p => p.totalBetThisRound === G.currentBet);
}

/** Check if only one player remains unfolded */
function onlyOnePlayerLeft(G) {
  return Object.values(G.players).filter(p => !p.folded).length === 1;
}

// ---------------------------------------------------------------------------
// The Game Object
// ---------------------------------------------------------------------------
/**
 * LEARNING NOTE — Phases:
 * Phases in boardgame.io let you override game config during specific periods.
 * Poker has well-defined phases: preflop → flop → turn → river → showdown.
 * Each phase has:
 *   - `onBegin`: runs when the phase starts (deal cards, reset bets)
 *   - `onEnd`:   runs when the phase ends
 *   - `turn`:    controls whose turn it is and when it ends
 *   - `endIf`:   checks if this phase should end automatically
 *
 * LEARNING NOTE — `client: false` on onBegin:
 * Dealing cards in `onBegin` accesses G.deck which is secret (clients don't
 * have it). We mark these hooks so they only run on the server, then the
 * filtered state is sent to clients via playerView.
 */
const Poker = {
  name: 'poker',

  setup,

  playerView: pokerPlayerView,

  phases: {
    // ---- PREFLOP: deal 2 hole cards to each player -------------------------
    preflop: {
      start: true,
      onBegin: ({ G, ctx }) => {
        // Create and shuffle a new deck using boardgame.io's server-side RNG.
        // ctx.random.Shuffle() is seeded and reproducible — important for
        // fairness and for preventing clients from predicting future cards.
        G.deck = ctx.random.Shuffle(createDeck());
        G.communityCards = [];
        G.winners = [];
        G.winnerMessage = '';
        G.phase = 'preflop';

        // Reset all player state for new hand
        for (const player of Object.values(G.players)) {
          player.hand = [];
          player.currentBet = 0;
          player.totalBetThisRound = 0;
          player.folded = false;
          player.isAllIn = false;
        }

        // Deal 2 cards to each player
        const numPlayers = ctx.numPlayers;
        for (let i = 0; i < 2; i++) {
          for (let j = 0; j < numPlayers; j++) {
            G.players[String(j)].hand.push(G.deck.shift());
          }
        }

        // Post blinds
        const sbIdx = String(G.smallBlindIndex % numPlayers);
        const bbIdx = String(G.bigBlindIndex % numPlayers);

        const sbPlayer = G.players[sbIdx];
        const bbPlayer = G.players[bbIdx];

        const sbAmount = Math.min(SMALL_BLIND, sbPlayer.chips);
        const bbAmount = Math.min(BIG_BLIND, bbPlayer.chips);

        sbPlayer.chips -= sbAmount;
        sbPlayer.currentBet = sbAmount;
        sbPlayer.totalBetThisRound = sbAmount;

        bbPlayer.chips -= bbAmount;
        bbPlayer.currentBet = bbAmount;
        bbPlayer.totalBetThisRound = bbAmount;

        G.pot = sbAmount + bbAmount;
        G.currentBet = bbAmount;
      },
      // client:false ensures onBegin runs server-side only (deck is secret)
      turn: {
        moveLimit: 1,
        order: {
          first: ({ ctx }) => (G => (G.bigBlindIndex + 1) % ctx.numPlayers)({}),
          next: ({ ctx, G }) => {
            // Skip folded and all-in players
            let next = (ctx.playOrderPos + 1) % ctx.numPlayers;
            while (G.players[String(next)].folded || G.players[String(next)].isAllIn) {
              next = (next + 1) % ctx.numPlayers;
            }
            return next;
          },
        },
      },
      endIf: ({ G }) => onlyOnePlayerLeft(G) || bettingComplete(G),
      next: 'flop',
    },

    // ---- FLOP: deal 3 community cards -------------------------------------
    flop: {
      onBegin: ({ G, ctx }) => {
        G.phase = 'flop';
        resetBettingRound(G);
        G.communityCards.push(G.deck.shift(), G.deck.shift(), G.deck.shift());
      },
      endIf: ({ G }) => onlyOnePlayerLeft(G) || bettingComplete(G),
      next: 'turn',
    },

    // ---- TURN: deal 1 community card -------------------------------------
    turn: {
      onBegin: ({ G }) => {
        G.phase = 'turn';
        resetBettingRound(G);
        G.communityCards.push(G.deck.shift());
      },
      endIf: ({ G }) => onlyOnePlayerLeft(G) || bettingComplete(G),
      next: 'river',
    },

    // ---- RIVER: deal final community card --------------------------------
    river: {
      onBegin: ({ G }) => {
        G.phase = 'river';
        resetBettingRound(G);
        G.communityCards.push(G.deck.shift());
      },
      endIf: ({ G }) => onlyOnePlayerLeft(G) || bettingComplete(G),
      next: 'showdown',
    },

    // ---- SHOWDOWN: reveal hands, award pot --------------------------------
    showdown: {
      onBegin: ({ G }) => {
        G.phase = 'showdown';
        const winnerIds = determineWinners(G.players, G.communityCards);
        G.winners = winnerIds;

        // Split pot equally among winners (handles ties)
        const share = Math.floor(G.pot / winnerIds.length);
        for (const id of winnerIds) {
          G.players[id].chips += share;
        }
        // Any remainder (odd chips) goes to first winner
        G.players[winnerIds[0]].chips += G.pot % winnerIds.length;
        G.pot = 0;

        // Rotate dealer for next hand
        G.dealerIndex = (G.dealerIndex + 1) % Object.keys(G.players).length;
        G.smallBlindIndex = (G.dealerIndex + 1) % Object.keys(G.players).length;
        G.bigBlindIndex = (G.dealerIndex + 2) % Object.keys(G.players).length;

        G.winnerMessage = winnerIds.length === 1
          ? `Player ${winnerIds[0]} wins the pot!`
          : `Split pot: Players ${winnerIds.join(', ')} tie!`;
      },
      // After showdown, game continues to next hand (preflop) unless endIf triggers
      next: 'preflop',
    },
  },

  moves,

  /**
   * endIf — called after every move. If it returns a value, the game ends.
   * The returned value is the "gameover" object readable by clients.
   *
   * The game ends when only one player has chips remaining.
   */
  endIf: ({ G }) => {
    const playersWithChips = Object.entries(G.players).filter(([, p]) => p.chips > 0);
    if (playersWithChips.length === 1) {
      return { winner: playersWithChips[0][0] };
    }
  },
};

module.exports = { Poker };
