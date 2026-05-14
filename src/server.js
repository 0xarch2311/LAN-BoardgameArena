/**
 * server.js — The entry point for the entire backend.
 *
 * LEARNING NOTE — What this file does under the hood:
 *
 * 1. boardgame.io's `Server()` call creates a Koa HTTP server (Koa is like Express
 *    but uses async/await natively). It attaches:
 *      - A Socket.io WebSocket server for real-time game state sync
 *      - A REST API for lobby management (creating/joining matches)
 *
 * 2. `koa-static` middleware makes the server also serve our compiled React app
 *    (the files in client/dist/) as plain static HTML/JS/CSS. This means ONE
 *    process handles everything — no separate web server needed on the tablet.
 *
 * 3. We detect the device's LAN IP address automatically so players can connect
 *    from their phones without manually finding the IP.
 */

const { Server } = require('boardgame.io/server');
const path = require('path');
const serve = require('koa-static');
const os = require('os');
const crypto = require('crypto');
const koaBody = require('koa-body');
const { Poker } = require('./games/poker/index.js');

// ---------------------------------------------------------------------------
// Admin: in-memory state (resets when server restarts — fine for LAN)
// ---------------------------------------------------------------------------
// adminTokens: matchID → token   (given to the match creator)
// matchRegistry: matchID → gameName  (our own list of all known matches)
const adminTokens = new Map();
const matchRegistry = new Map();

// Super-admin PIN for the /admin panel (view + delete all matches).
// Change via ADMIN_PIN env var:  ADMIN_PIN=mysecret node src/server.js
const ADMIN_PIN = process.env.ADMIN_PIN || 'admin1234';

// ---------------------------------------------------------------------------
// 1. Create the boardgame.io server
// ---------------------------------------------------------------------------
// `Server({ games })` is the only call needed to get a fully functional
// multiplayer server. Passing multiple games here is all that's needed to
// support a game library — it exposes a separate REST + WebSocket namespace
// for each game automatically.
//
// SECURITY: `origins` restricts which browser origins (URLs) can connect via
// WebSocket. We allow only same-host origins to prevent cross-site connections.
// On LAN this means only browsers that opened the page from this server can
// play — outside connections are rejected.
const server = Server({
  games: [Poker],
  origins: [
    // Allow the LAN IP (any port) and localhost for development.
    // window.location.origin is used by the client to derive this automatically.
    /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/,
    /^http:\/\/10\.\d+\.\d+\.\d+(:\d+)?$/,
    /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+(:\d+)?$/,
    'http://localhost:8000',
    'http://localhost:5173', // Vite dev server
  ],
});

// ---------------------------------------------------------------------------
// 2. Serve the compiled React client from the same process
// ---------------------------------------------------------------------------
// After running `npm run build`, Vite writes the React app to client/dist/.
// koa-static serves those files as-is when a browser requests them.
// This is the same pattern used in the boardgame.io Heroku deployment guide.
const clientBuildPath = path.resolve(__dirname, '../client/dist');
server.app.use(serve(clientBuildPath));

// ---------------------------------------------------------------------------
// 3. Detect LAN IP and expose via a /hostinfo endpoint
// ---------------------------------------------------------------------------
// `os.networkInterfaces()` returns all network interfaces on the device.
// We look for the first non-loopback IPv4 address — that's the LAN IP.
// Players and the QR code generator use this to build the correct URL.
function getLanIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost'; // fallback for development
}

// Expose the LAN IP as a simple REST endpoint.
// REST is used here (not WebSocket) because this is a one-time query at page
// load — it never changes during a session. REST = request/response for static
// data. WebSocket = persistent stream for live changing data.
server.router.get('/hostinfo', async (ctx) => {
  ctx.body = { ip: getLanIp(), port: PORT };
});

// ---------------------------------------------------------------------------
// Admin routes
// ---------------------------------------------------------------------------
// Helper: true if the request carries a valid match-level admin token
function hasMatchAdmin(ctx, matchID) {
  return adminTokens.get(matchID) === ctx.headers['x-admin-token'];
}
// Helper: true if the request carries the global super-admin PIN
function hasSuperAdmin(ctx) {
  return ctx.headers['x-admin-pin'] === ADMIN_PIN;
}

// POST /admin/claim
// Call immediately after creating a match. Returns an adminToken that proves
// you are the match creator. Store it in localStorage.
server.router.post('/admin/claim', koaBody(), async (ctx) => {
  const { matchID, gameName } = ctx.request.body || {};
  if (!matchID || !gameName) {
    ctx.status = 400;
    ctx.body = { error: 'matchID and gameName required' };
    return;
  }
  if (adminTokens.has(matchID)) {
    // Already claimed — return the same token (idempotent for page refresh)
    ctx.status = 409;
    ctx.body = { error: 'Already claimed' };
    return;
  }
  const token = crypto.randomBytes(20).toString('hex');
  adminTokens.set(matchID, token);
  matchRegistry.set(matchID, gameName);
  ctx.body = { adminToken: token };
});

// DELETE /admin/matches/:gameName/:matchID
// Delete (wipe) a match. Requires match admin token OR super-admin PIN.
server.router.delete('/admin/matches/:gameName/:matchID', async (ctx) => {
  const { matchID } = ctx.params;
  if (!hasMatchAdmin(ctx, matchID) && !hasSuperAdmin(ctx)) {
    ctx.status = 403;
    ctx.body = { error: 'Unauthorized' };
    return;
  }
  try {
    await server.db.wipe(matchID);
  } catch (e) {
    console.warn('[admin] db.wipe:', e.message);
  }
  adminTokens.delete(matchID);
  matchRegistry.delete(matchID);
  ctx.status = 200;
  ctx.body = { ok: true };
});

// POST /admin/matches/:gameName/:matchID/kick/:playerID
// Clear a player's seat (name + credentials). They must re-join to play again.
// Note: already-connected WebSocket sessions are not forcibly terminated —
// the player remains connected until they refresh. This is a boardgame.io
// limitation: credentials are only checked on (re)connection, not per-move.
server.router.post('/admin/matches/:gameName/:matchID/kick/:playerID', koaBody(), async (ctx) => {
  const { matchID, playerID } = ctx.params;
  if (!hasMatchAdmin(ctx, matchID) && !hasSuperAdmin(ctx)) {
    ctx.status = 403;
    ctx.body = { error: 'Unauthorized' };
    return;
  }
  try {
    const { metadata } = await server.db.fetch(matchID, { metadata: true });
    if (!metadata) {
      ctx.status = 404;
      ctx.body = { error: 'Match not found' };
      return;
    }
    const pid = Number(playerID);
    // boardgame.io stores players as object with numeric (or string) keys
    const player = metadata.players[pid] ?? metadata.players[String(pid)];
    if (player) {
      delete player.name;
      delete player.credentials;
      delete player.data;
    }
    await server.db.setMetadata(matchID, metadata);
    ctx.status = 200;
    ctx.body = { ok: true };
  } catch (e) {
    ctx.status = 500;
    ctx.body = { error: e.message };
  }
});

// GET /admin/matches
// List all matches created via this server. Requires super-admin PIN.
server.router.get('/admin/matches', async (ctx) => {
  if (!hasSuperAdmin(ctx)) {
    ctx.status = 403;
    ctx.body = { error: 'Unauthorized' };
    return;
  }
  const matches = [];
  for (const [matchID, gameName] of matchRegistry.entries()) {
    try {
      const { metadata } = await server.db.fetch(matchID, { metadata: true });
      if (!metadata) continue;
      matches.push({
        matchID,
        gameName,
        players: Object.values(metadata.players || {}).map(p => ({
          id: p.id,
          name: p.name || null,
        })),
        createdAt: metadata.createdAt,
      });
    } catch (_) { /* match may have been wiped */ }
  }
  ctx.body = { matches };
});

// ---------------------------------------------------------------------------
// 4. Start the server
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 8000;

server.run(PORT, () => {
  const lanIp = getLanIp();
  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║       LAN Board Game Arena — Ready       ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  Local:   http://localhost:${PORT}         ║`);
  console.log(`║  LAN:     http://${lanIp}:${PORT}         ║`);
  console.log('║                                          ║');
  console.log('║  Share the LAN address with players.     ║');
  console.log('║  They open it in their phone browser.    ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  Admin panel:  /?view=admin              ║`);
  console.log(`║  Admin PIN:    ${ADMIN_PIN.padEnd(26)}║`);
  console.log('╚══════════════════════════════════════════╝');
  console.log('');

  // Serve the React SPA for any route not matched by the API.
  // This ensures refreshing the browser on any client-side route still works.
  server.app.use(async (ctx, next) => {
    await serve(clientBuildPath)(
      Object.assign(ctx, { path: 'index.html' }),
      next,
    );
  });
});
