# Adding a New Game — Step-by-Step Guide

This guide walks through adding a new board game to the platform.
Use Poker (`src/games/poker/`) as your reference implementation at every step.

---

## Overview

Adding a game requires touching exactly **5 locations**:

```
src/games/<name>/logic.js         ← 1. Pure game logic
src/games/<name>/index.js         ← 2. boardgame.io Game object
src/server.js                     ← 3. Register game on server (1 line)
client/src/games/<name>.js        ← 4. Re-export for client
client/src/views/                 ← 5. Board + Player React views
client/src/views/GameSelectView.jsx  ← 6. Add metadata (appears in game grid automatically)
```

---

## Step 1 — Write pure game logic (`logic.js`)

Create `src/games/<name>/logic.js`.

This file should contain **only pure JavaScript functions** — no boardgame.io, no React, no network code.

```js
// src/games/mygame/logic.js

/**
 * Returns the initial game pieces/state data.
 * Called by setup() in index.js.
 */
export function createInitialBoard() {
  return { /* ... */ };
}

/**
 * Determines if a move is valid given the current state.
 * Pure function: takes state, returns boolean.
 */
export function isValidMove(board, playerID, move) {
  // ...
  return true;
}

/**
 * Determines winner(s) from current state.
 * Returns array of playerIDs.
 */
export function determineWinners(board, players) {
  // ...
  return ['0'];
}
```

**Why pure functions?**
- Testable without starting a server
- Reusable by both server (game logic) and client (move validation)
- Easy to reason about — no side effects

---

## Step 2 — Create the boardgame.io Game object (`index.js`)

Create `src/games/<name>/index.js`.

Every game must implement this interface:

```js
// src/games/mygame/index.js
import { INVALID_MOVE } from 'boardgame.io/core';
import { createInitialBoard, isValidMove, determineWinners } from './logic.js';

export const MyGame = {
  // 1. REQUIRED: unique name used in URLs and API calls
  name: 'mygame',

  // 2. REQUIRED: return the initial G object
  setup: ({ ctx }) => ({
    board: createInitialBoard(),
    players: Object.fromEntries(
      Array.from({ length: ctx.numPlayers }, (_, i) => [
        String(i),
        { chips: 100, /* other player state */ }
      ])
    ),
    winner: null,
  }),

  // 3. REQUIRED: strip G before sending to each client
  // playerID is null for spectators (board display)
  playerView: ({ G, playerID }) => {
    return {
      ...G,
      // hide data other players shouldn't see:
      players: Object.fromEntries(
        Object.entries(G.players).map(([id, p]) => [
          id,
          {
            ...p,
            secretField: id === playerID ? p.secretField : undefined,
          }
        ])
      ),
    };
  },

  // 4. REQUIRED: define what players can do
  moves: {
    myMove: ({ G, ctx }, arg1, arg2) => {
      if (!isValidMove(G.board, ctx.currentPlayer, { arg1, arg2 })) {
        return INVALID_MOVE; // rejects the move — state unchanged
      }
      // mutate G directly (Immer handles immutability)
      G.board[arg1] = arg2;
    },
  },

  // 5. OPTIONAL: named phases with different rules
  // phases: { phase1: { onBegin, moves, turn, endIf, next }, ... },

  // 6. REQUIRED: return a value when the game is over
  endIf: ({ G }) => {
    const winners = determineWinners(G.board, G.players);
    if (winners) return { winner: winners[0] };
  },
};
```

### Key rules:
- `G` must be a plain JSON-serializable object — no classes, no functions, no `undefined` values
- Moves that draw from a hidden deck or access server-only data must have `client: false`
- `playerView` is your security boundary — it runs on the server before transmission

---

## Step 3 — Register on the server (1 line)

Open `src/server.js` and add your game to the `games` array:

```js
// Before:
import { Poker } from './games/poker/index.js';
const server = Server({ games: [Poker], ... });

// After:
import { Poker } from './games/poker/index.js';
import { MyGame } from './games/mygame/index.js';
const server = Server({ games: [Poker, MyGame], ... });
```

That's it. boardgame.io now exposes:
- `GET /games` → returns `["poker", "mygame"]`
- `POST /games/mygame/create` → creates a match
- WebSocket namespace for live game state

The `GameSelectView` will show your game automatically on the next page load — no other server changes needed.

---

## Step 4 — Re-export for the client

Create `client/src/games/<name>.js`:

```js
// client/src/games/mygame.js
export { MyGame } from '../../src/games/mygame/index.js';
```

The boardgame.io `Client()` needs the game object to run moves locally for optimistic updates.

---

## Step 5 — Create React views

You need two views: one for the shared board display (tablet) and one for each player (phone).

### Board view (tablet — spectator)

```jsx
// client/src/views/MyGameBoardView.jsx
import React from 'react';
import { Client } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { MyGame } from '../games/mygame.js';

const server = `${window.location.protocol}//${window.location.hostname}:${window.location.port || 8000}`;

// Inner component receives live filtered G as props
function MyGameBoard({ G, ctx }) {
  if (!G) return <div>Connecting...</div>;
  return (
    <div>
      {/* Render shared board state here */}
      <pre>{JSON.stringify(G.board, null, 2)}</pre>
    </div>
  );
}

// No playerID = spectator (read-only)
const BoardClient = Client({
  game: MyGame,
  board: MyGameBoard,
  multiplayer: SocketIO({ server }),
  debug: false,
});

export default function MyGameBoardView({ matchID }) {
  return <BoardClient matchID={matchID} />;
}
```

### Player view (phone — interactive)

```jsx
// client/src/views/MyGamePlayerView.jsx
import React from 'react';
import { Client } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { MyGame } from '../games/mygame.js';

const server = `${window.location.protocol}//${window.location.hostname}:${window.location.port || 8000}`;

function MyGamePlayer({ G, ctx, moves, playerID }) {
  if (!G) return <div>Connecting...</div>;
  const isMyTurn = ctx.currentPlayer === playerID;
  return (
    <div>
      {/* Show player's private state (G is already filtered by playerView) */}
      <p>{isMyTurn ? 'Your turn!' : 'Waiting...'}</p>
      <button
        disabled={!isMyTurn}
        onClick={() => moves.myMove('arg1value', 'arg2value')}
      >
        Make Move
      </button>
    </div>
  );
}

const PlayerClient = Client({
  game: MyGame,
  board: MyGamePlayer,
  multiplayer: SocketIO({ server }),
  debug: false,
});

export default function MyGamePlayerView({ matchID, playerID }) {
  const credentials = localStorage.getItem(`creds_${matchID}_${playerID}`);
  return <PlayerClient matchID={matchID} playerID={playerID} credentials={credentials} />;
}
```

---

## Step 6 — Wire views into App.jsx and GameSelectView

### App.jsx

Add cases for your game's board and player views:

```jsx
// In App.jsx, the existing routing pattern handles it automatically
// because views use the ?game= URL param to determine which game is active.
// Import and render your new views conditionally:

import MyGameBoardView from './views/MyGameBoardView.jsx';
import MyGamePlayerView from './views/MyGamePlayerView.jsx';

// Then in the routing logic:
if (role === 'board' && gameName === 'mygame') return <MyGameBoardView matchID={matchID} />;
if (role === 'player' && gameName === 'mygame') return <MyGamePlayerView matchID={matchID} playerID={playerID} />;
```

### GameSelectView.jsx

Add your game's metadata to `GAME_METADATA`:

```js
const GAME_METADATA = {
  poker: { /* existing */ },
  mygame: {
    title: 'My Game',
    description: 'A short description of the game and how many players.',
    minPlayers: 2,
    maxPlayers: 6,
    emoji: '🎯',
    color: '#1a2e1a',  // card background colour
  },
};
```

Your game now appears in the game selection grid.

---

## Checklist

- [ ] `src/games/<name>/logic.js` — pure logic functions
- [ ] `src/games/<name>/index.js` — Game object with `name`, `setup`, `playerView`, `moves`, `endIf`
- [ ] `src/server.js` — imported and added to `games` array
- [ ] `client/src/games/<name>.js` — re-export
- [ ] `client/src/views/<Name>BoardView.jsx` — spectator view
- [ ] `client/src/views/<Name>PlayerView.jsx` — player view
- [ ] `client/src/App.jsx` — routing cases added
- [ ] `client/src/views/GameSelectView.jsx` — `GAME_METADATA` entry added
- [ ] Tested: board view receives no secret state (verify in DevTools → WS frames)
- [ ] Tested: invalid moves return `INVALID_MOVE` and state is unchanged

---

## Tips

- **Start with `debug: true`** in `Client()` while developing — boardgame.io renders a debug panel showing live `G`, `ctx`, and move history. Switch to `false` before deploying.
- **Test `playerView` by opening two tabs** at different `playerID` values. Use DevTools → Network → WS to inspect the socket payload for each tab. Confirm secret data is absent.
- **Use `ctx.random.Shuffle()` and `ctx.random.Die()`** for any in-game randomness. These are seeded server-side and prevent clients from predicting outcomes.
- **Use `INVALID_MOVE`** liberally — it's better to reject a move than to silently allow a bad state.
