# LAN Board Game Arena — Technical Plan

> **Purpose:** This document is the permanent technical reference for the project.
> Read it alongside the code. It explains *why* decisions were made, not just *what* the code does.
> It also serves as a learning guide for backend development concepts.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture Diagram](#2-architecture-diagram)
3. [Tech Stack](#3-tech-stack)
4. [Folder Structure](#4-folder-structure)
5. [Backend Concepts — Learning Guide](#5-backend-concepts--learning-guide)
6. [boardgame.io Concept Glossary](#6-boardgameio-concept-glossary)
7. [REST API Reference](#7-rest-api-reference)
8. [WebSocket Event Flow](#8-websocket-event-flow)
9. [Poker Game Design](#9-poker-game-design)
10. [Security Decisions](#10-security-decisions)
11. [Android Deployment (Termux)](#11-android-deployment-termux)
12. [Development Workflow (Windows PC)](#12-development-workflow-windows-pc)
13. [Adding a New Game](#13-adding-a-new-game)
14. [Future Considerations](#14-future-considerations)

---

## 1. Project Overview

**What it is:** A local WiFi multiplayer board game platform. One Android tablet acts as the shared game board (host + display). Players join from their own phones by scanning a QR code — no app install needed, just a browser.

**Design goals:**
- Works entirely on LAN — no internet required during play
- Browser-only clients — zero friction for players
- Extensible — adding a new game = implementing one module, not touching networking code
- Learning resource — code is documented to teach backend development concepts

**Scope (v1):** Texas Hold'em Poker. Future games plug in without changing any infrastructure code.

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────┐
│         Android Tablet (host)           │
│                                         │
│  ┌─────────────────┐  ┌──────────────┐  │
│  │  Termux / Node  │  │   Chrome     │  │
│  │                 │  │              │  │
│  │  server.js      │  │  BoardView   │  │
│  │  ├─ boardgame.io│◄─┤  (spectator) │  │
│  │  │  REST API    │  │              │  │
│  │  │  Socket.io   │  └──────────────┘  │
│  │  └─ koa-static  │                    │
│  │     (React app) │                    │
│  └────────┬────────┘                    │
└───────────┼─────────────────────────────┘
            │  WiFi LAN (same router)
   ┌─────────┴──────────────────┐
   │                            │
   ▼                            ▼
┌──────────────┐        ┌──────────────┐
│  Player 1    │        │  Player 2    │
│  (phone)     │  ...   │  (phone)     │
│              │        │              │
│  Chrome      │        │  Chrome      │
│  PlayerView  │        │  PlayerView  │
└──────────────┘        └──────────────┘
```

**Data flow for a move:**
1. Player taps "Fold" in PlayerView → React calls `moves.fold()`
2. boardgame.io client sends move to server via WebSocket
3. Server validates move, runs `fold()` against authoritative `G`
4. Server runs `playerView()` for each connected client → strips opponent hands
5. Filtered `G` is broadcast to each client via Socket.io
6. All views re-render with new state

---

## 3. Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Server framework | **boardgame.io 0.50** | Handles WebSocket sync, state management, secret filtering, lobby API — everything we'd otherwise write from scratch |
| HTTP server | **Koa** (used by boardgame.io internally) | Async/await native; boardgame.io uses Koa under the hood |
| Static file serving | **koa-static** | Serves the compiled React app from the same process — one command starts everything |
| Frontend | **React 19 + Vite** | Component model maps naturally to game views; Vite is fast to build |
| Real-time transport | **Socket.io** (bundled with boardgame.io) | WebSocket with automatic reconnection and polling fallback |
| QR code | **qrcode** npm package | Generates QR images client-side from a URL string |
| Runtime on tablet | **Node.js via Termux** | Termux gives full Linux environment on Android without root |

---

## 4. Folder Structure

```
lan-boardgame-arena/
│
├── PLAN.md                        ← This file
├── ADDING_A_GAME.md               ← Step-by-step guide for adding new games
├── package.json                   ← Server dependencies + build scripts
│
├── src/                           ← Server-side code
│   ├── server.js                  ← Entry point: boots server, serves static files
│   └── games/
│       └── poker/
│           ├── index.js           ← boardgame.io Game object (rules)
│           └── logic.js           ← Pure game logic (deck, evaluator)
│
└── client/                        ← React frontend
    ├── package.json               ← Client dependencies
    ├── vite.config.js             ← Build config + dev proxy
    ├── index.html                 ← Single HTML shell
    └── src/
        ├── main.jsx               ← React entry point
        ├── App.jsx                ← URL-based view router
        ├── games/
        │   └── poker.js           ← Re-exports Poker game object for the client
        ├── views/
        │   ├── GameSelectView.jsx ← Landing: game grid
        │   ├── LobbyView.jsx      ← Host waiting room + QR code
        │   ├── BoardView.jsx      ← Tablet shared display (spectator)
        │   └── PlayerView.jsx     ← Phone private view
        └── components/
            ├── Card.jsx           ← Playing card visual
            ├── ChipStack.jsx      ← Chip count display
            ├── QRCodeDisplay.jsx  ← QR code image generator
            └── GameCard.jsx       ← Game selection tile
```

---

## 5. Backend Concepts — Learning Guide

### HTTP vs WebSocket — When to use which

**HTTP (REST)** is a request/response protocol:
- Client sends a request → server responds once → connection closes
- Good for: fetching data once (game list, match info), creating resources (new match)
- Used in this project for: `GET /games`, `POST /games/poker/create`, `GET /hostinfo`

**WebSocket** is a persistent, bidirectional channel:
- Connection stays open after the HTTP handshake "upgrades" to WebSocket
- Server can push data to clients at any time without them asking
- Good for: live game state that changes frequently
- Used in this project for: all real-time game state during a match

**Rule of thumb:** If the data changes many times per second or needs to be pushed without a request, use WebSocket. Otherwise, use HTTP.

---

### Event-Driven Architecture

Node.js and boardgame.io are built on an event-driven model. Instead of "thread X handles request Y", everything works through events and callbacks:

```
Client emits:  MAKE_MOVE { type: 'fold', playerID: '2' }
Server hears:  socket.on('MAKE_MOVE', handler)
Handler:       validates move → updates G → emits STATE_UPDATE to all clients
Clients hear:  socket.on('STATE_UPDATE', render)
```

boardgame.io wraps this pattern so you don't write `socket.on(...)` manually — you just define `moves` and `phases` and the framework does the event wiring.

---

### State Management

All authoritative state lives on the server in memory (`G`):
- Clients get **filtered copies** of `G` via `playerView()`
- Clients can run moves **optimistically** (instant UI), which is overridden by server if wrong
- If the server crashes, the game state is lost (acceptable for LAN party use; see §14 for persistence)

This is called **server-authoritative state** — a critical pattern in multiplayer games to prevent cheating.

---

### Separation of Concerns

The project is split into three distinct layers:

```
src/games/poker/logic.js   → RULES    (pure functions, no framework, no UI)
src/games/poker/index.js   → TRANSPORT INTEGRATION (boardgame.io Game object)
client/src/views/          → PRESENTATION (React components)
```

This means you can test game rules without starting a server, and change the UI without touching game logic.

---

### Middleware (Koa)

boardgame.io's server is built on **Koa**, a Node.js HTTP framework. Koa uses a "middleware stack" — a series of async functions chained together to handle each request:

```
Request → [koa-static] → [boardgame.io router] → [SPA fallback] → Response
```

`koa-static` is added first: if it finds a matching file in `client/dist/`, it serves it. Otherwise, the request passes to the next middleware. This is how the server serves both the API and the React app from the same port.

---

## 6. boardgame.io Concept Glossary

| Term | What it is |
|---|---|
| `G` | Your game state. A plain JSON-serializable object. You define its shape in `setup()` and mutate it in `moves`. |
| `ctx` | Framework metadata. Read-only. Contains: `currentPlayer`, `numPlayers`, `phase`, `turn`, `random`. |
| `moves` | Functions that receive `{ G, ctx, ...args }` and mutate `G`. Run on server (authoritative) + optionally on client (optimistic). |
| `phases` | Named game periods. Each phase can override `moves`, `turn order`, and has `onBegin`/`onEnd` hooks. |
| `playerView` | A function `({ G, ctx, playerID }) => filteredG`. Called before sending state to each client. This is your security boundary — strip secrets here. |
| `endIf` | Called after every move. If it returns a value, the game ends and `ctx.gameover` is set. |
| `setup` | Called once when a match is created. Returns the initial `G`. |
| `Client()` | React HOC from boardgame.io. Connects to server, injects `{ G, ctx, moves, events }` as props into your board component. |
| `Server()` | Creates the Koa + Socket.io + REST API server. Accepts `{ games, origins }`. |
| `SocketIO()` | Multiplayer transport for `Client()`. Pass `{ server: 'http://...' }` for remote play. |
| `matchID` | Unique string identifying a game session. All clients with the same `matchID` share state. |
| `playerID` | String identifying a player seat ('0', '1', ...). A client without `playerID` is a spectator. |
| `INVALID_MOVE` | Return this from a move to reject it. boardgame.io will not apply the move and will log a warning. |
| `client: false` | On a move object, prevents the move from running locally. Required for moves that access secret server-only state (like drawing from a hidden deck). |

---

## 7. REST API Reference

These endpoints are provided automatically by boardgame.io's `Server()`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/games` | Returns `["poker", ...]` — array of registered game names |
| `POST` | `/games/:gameName/create` | Creates a new match. Body: `{ numPlayers }`. Returns `{ matchID }` |
| `GET` | `/games/:gameName/:matchID` | Returns match metadata: player list, match status |
| `POST` | `/games/:gameName/:matchID/join` | Assigns a player to a seat. Body: `{ playerID, playerName }`. Returns `{ playerCredentials }` |
| `POST` | `/games/:gameName/:matchID/leave` | Removes a player from a seat |
| `GET` | `/hostinfo` | Custom endpoint. Returns `{ ip, port }` — the tablet's LAN IP address |

**`playerCredentials`** is a token returned on join. It must be passed back to the server with moves to prove the player is who they claim to be. Stored in `localStorage` by the client.

---

## 8. WebSocket Event Flow

boardgame.io handles all WebSocket events internally. Understanding what happens under the hood:

```
CLIENT                                SERVER
  │                                     │
  │──── connect (Socket.io) ──────────►│
  │◄─── { type: 'sync', state: G } ────│  (server sends current state on connect)
  │                                     │
  │──── { type: 'MAKE_MOVE',            │
  │       payload: { type: 'fold' } }──►│
  │                                     │  validates credentials
  │                                     │  runs fold() on authoritative G
  │                                     │  runs playerView() for each client
  │◄─── { type: 'update', state: filtG }│  (sends filtered state to this client)
  │                                     │──► (also sends to all other clients)
  │                                     │
  │──── disconnect ───────────────────►│
  │                                     │  game state preserved in memory
  │──── reconnect ────────────────────►│
  │◄─── { type: 'sync', state: G } ────│  (state rehydrated automatically)
```

**Reconnection:** Socket.io automatically reconnects if a phone screen locks mid-game. The server preserves state and re-syncs on reconnect. No extra code needed for this.

---

## 9. Poker Game Design

### State Shape (`G`)

```js
G = {
  deck: [],              // Hidden from clients (stripped in playerView)
  communityCards: [],    // 0–5 cards visible to all
  pot: 0,                // Total chips in the pot
  currentBet: 0,         // Highest bet this street (must be matched to call)
  phase: 'preflop',      // Current phase name
  dealerIndex: 0,        // Seat index of the dealer button
  smallBlindIndex: 1,
  bigBlindIndex: 2,
  winners: [],           // Set during showdown
  winnerMessage: '',     // Human-readable result string
  players: {
    '0': {
      chips: 1000,
      hand: [],              // Stripped for opponents in playerView
      currentBet: 0,         // Bet placed this action
      totalBetThisRound: 0,  // Total bet this street (for call calculation)
      folded: false,
      isAllIn: false,
      isConnected: true,
    },
    '1': { ... },
    ...
  }
}
```

### Phase State Machine

```
       ┌─────────────┐
       │   waiting   │  (match created, waiting for players to join)
       └──────┬──────┘
              │ game starts
       ┌──────▼──────┐
   ┌──►│   preflop   │  deal 2 hole cards, post blinds
   │   └──────┬──────┘
   │          │ betting complete or 1 player left
   │   ┌──────▼──────┐
   │   │    flop     │  deal 3 community cards
   │   └──────┬──────┘
   │          │
   │   ┌──────▼──────┐
   │   │    turn     │  deal 1 community card
   │   └──────┬──────┘
   │          │
   │   ┌──────▼──────┐
   │   │    river    │  deal 1 community card
   │   └──────┬──────┘
   │          │
   │   ┌──────▼──────┐
   │   │  showdown   │  evaluate hands, award pot, rotate dealer
   └───┴─────────────┘
        next hand →
```

### Hand Rankings (logic.js)

| Rank | Name |
|---|---|
| 8 | Royal Flush |
| 7 | Straight Flush |
| 6 | Four of a Kind |
| 5 | Full House |
| 4 | Flush |
| 3 | Straight |
| 2 | Three of a Kind |
| 1 | Two Pair |
| 0 | One Pair / High Card |

The evaluator uses brute-force C(7,5) combination checking for 7-card hands (2 hole + 5 community). 21 combinations — fast enough to run synchronously.

---

## 10. Security Decisions

### Secret State (opponent hands)
Opponent hands are stripped **server-side** in `playerView()` before transmitting state. Clients never receive hidden card data — it is absent from the socket payload, not merely hidden in CSS. Verified by inspecting WebSocket frames in browser DevTools.

### CORS Restriction
`Server({ origins: [...] })` restricts WebSocket connections to LAN IP ranges (192.168.x.x, 10.x.x.x, 172.16-31.x.x) and localhost. Connections from arbitrary origins are rejected. This prevents someone outside the LAN from connecting even if they knew the match ID.

### Player Credentials
When a player joins a seat, boardgame.io returns a `playerCredentials` token. This token must be included with every move. Stored in `localStorage`. Without it, the server rejects moves — you can't act as another player even if you know their `playerID`.

### Known Dependency Vulnerabilities
boardgame.io 0.50.x has reported vulnerabilities in transitive dependencies (`@koa/cors`, `koa-socket-2`, `svelte`). The only fix available from npm is a downgrade to 0.22.1 (breaking change). Since this app runs only on a private LAN and these vulnerabilities require external network access to exploit, this is an accepted risk for this use case. For internet-facing deployment, evaluate alternatives before publishing.

---

## 11. Android Deployment (Termux)

### One-time setup on the tablet

```bash
# 1. Install Termux from F-Droid (NOT Google Play — the Play version is outdated)
# 2. Open Termux and run:

pkg update && pkg upgrade -y
pkg install nodejs git -y

# 3. Transfer the project to the tablet
# Option A: USB cable — copy folder to /sdcard/LAN-BoardgameArena
# Option B: WiFi — use a file sharing app or scp

# 4. Move to internal storage (Termux can't always execute from /sdcard)
cp -r /sdcard/LAN-BoardgameArena ~/lan-boardgame-arena
cd ~/lan-boardgame-arena
```

### Build the React app (do this on Windows PC first)

```bash
# On Windows PC:
cd client
npm install
npm run build
# This creates client/dist/ — include it when transferring to the tablet
```

### Running the server

```bash
# On the tablet in Termux:
cd ~/lan-boardgame-arena
npm install
node src/server.js

# The server will print:
# ╔══════════════════════════════════════════╗
# ║  LAN:  http://192.168.x.x:8000          ║
# ╚══════════════════════════════════════════╝
```

### Players join

1. All devices must be on the **same WiFi network**
2. Host opens `http://192.168.x.x:8000` on the tablet browser
3. Host creates a match → shows QR code
4. Players scan QR code with their phone camera → opens PlayerView in browser
5. Host opens the board display (new tab) → tablet shows board

### Keeping the server alive (screen-off)

By default Termux may pause when the screen locks. To prevent this:
- Enable "Acquire Wakelock" in Termux notification panel
- Or run `termux-wake-lock` from the command line

---

## 12. Development Workflow (Windows PC)

### Run server in development

```bash
# Terminal 1 — server
npm start
# → starts boardgame.io server on port 8000

# Terminal 2 — client dev server
cd client
npm run dev
# → starts Vite on port 5173
# → proxies /games, /matches, /hostinfo to localhost:8000

# Open http://localhost:5173 in browser
```

### Build for production / tablet

```bash
cd client
npm run build
# → writes compiled app to client/dist/

# Then on tablet Termux:
node src/server.js
# → serves everything from port 8000
```

### Testing a multi-device setup locally

Open multiple browser tabs, each with a different `playerID` in the URL:
```
Tab 1: localhost:5173/?role=board&matchID=default
Tab 2: localhost:5173/?role=player&matchID=default&playerID=0
Tab 3: localhost:5173/?role=player&matchID=default&playerID=1
```
All tabs will sync in real time. Inspect the WebSocket frames in DevTools → Network → WS to see the filtered state payloads.

---

## 13. Adding a New Game

See [ADDING_A_GAME.md](./ADDING_A_GAME.md) for the complete step-by-step guide.

**Summary:**
1. Create `src/games/<name>/logic.js` — pure game logic
2. Create `src/games/<name>/index.js` — boardgame.io `Game` object implementing `setup`, `moves`, `phases`, `playerView`, `endIf`
3. Register the game in `src/server.js`: `Server({ games: [Poker, YourGame] })`
4. Create `client/src/games/<name>.js` — re-export for client
5. Create board and player React views
6. Add metadata entry in `GameSelectView.jsx`'s `GAME_METADATA` object

The `GameSelectView` automatically shows new games via the `/games` REST endpoint — no other changes needed.

---

## 14. Future Considerations

### Persistence
Currently all game state is in-memory. If the server crashes, games are lost. boardgame.io supports pluggable storage backends (SQLite, PostgreSQL, etc.) via the `db` option in `Server({ db: ... })`. Relevant for long games or tournament tracking.

### Reconnection edge cases
Socket.io reconnects automatically. boardgame.io re-syncs state on reconnect. However, if a player's `playerID` changes (e.g. they clear the URL), they'll be treated as a new spectator. Storing `playerID` in `localStorage` (alongside credentials) handles this gracefully.

### Side pots
Current implementation awards the full pot to the winner(s). Proper side pot calculation (when multiple players are all-in at different amounts) requires tracking contribution per player. This is a known simplification in v1.

### Responsive design
Views are functional but not fully optimised for all screen sizes. The `BoardView` works best on a landscape tablet. A future pass can add proper responsive breakpoints.

### Internet play
The architecture supports internet deployment with minimal changes: deploy `src/server.js` to any Node.js host (Heroku, Railway, Render), update the CORS `origins` list, and change the `SocketIO({ server })` URL in the client to the hosted URL.
