/**
 * poker.js — Client-side Poker game object for boardgame.io Client().
 *
 * boardgame.io runs moves locally (optimistic updates) before the server
 * confirms them. The client needs the move definitions for this to work.
 *
 * This is a standalone ESM module — it does not import from the server-side
 * CJS files. The `name` must match exactly what is registered in src/server.js.
 */
import { INVALID_MOVE } from 'boardgame.io/core';

const SMALL_BLIND = 10;
const BIG_BLIND = 20;
const STARTING_CHIPS = 1000;

export const Poker = {
  name: 'poker',

  setup: ({ ctx }) => {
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
      currentBet: 0,
      phase: 'waiting',
      dealerIndex: 0,
      smallBlindIndex: 1,
      bigBlindIndex: 2,
      winners: [],
      winnerMessage: '',
      players,
    };
  },

  moves: {
    check: {
      move: ({ G, ctx }) => {
        const player = G.players[ctx.currentPlayer];
        if (player.folded) return INVALID_MOVE;
        if (G.currentBet > player.totalBetThisRound) return INVALID_MOVE;
      },
    },
    call: {
      move: ({ G, ctx }) => {
        const player = G.players[ctx.currentPlayer];
        if (player.folded) return INVALID_MOVE;
        const toCall = Math.min(G.currentBet - player.totalBetThisRound, player.chips);
        player.chips -= toCall;
        player.currentBet += toCall;
        player.totalBetThisRound += toCall;
        G.pot += toCall;
        if (player.chips === 0) player.isAllIn = true;
      },
    },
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
    fold: {
      move: ({ G, ctx }) => {
        G.players[ctx.currentPlayer].folded = true;
      },
    },
  },
};
