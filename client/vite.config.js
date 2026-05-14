import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * vite.config.js — Build tool configuration for the React client.
 *
 * LEARNING NOTE — What is Vite?
 * Vite is a build tool and dev server. In development it serves files
 * instantly without bundling. For production, it compiles and bundles
 * everything into optimised static files (JS, CSS, HTML) in /dist.
 *
 * The proxy below forwards API requests to the boardgame.io server during
 * development so the browser never has to deal with CORS when running
 * `npm run dev` locally. In production (on the tablet), everything comes
 * from the same server so no proxy is needed.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    // Expose dev server on all network interfaces so phones on the same
    // WiFi can reach it (e.g. http://192.168.x.x:5173).
    host: '0.0.0.0',
    port: 5173,
    // Development proxy: forwards API + WebSocket calls to the boardgame.io
    // server on port 8000. The ws:true flag is required so Socket.io
    // connections from phones are tunnelled through Vite to the game server.
    proxy: {
      '/games': 'http://localhost:8000',
      '/matches': 'http://localhost:8000',
      '/hostinfo': 'http://localhost:8000',
      '/socket.io': {
        target: 'http://localhost:8000',
        ws: true,           // upgrade to WebSocket — required for live game state
        changeOrigin: true,
      },
    },
  },
  build: {
    // Vite writes the production build here.
    // server.js tells koa-static to serve from this folder.
    outDir: 'dist',
  },
});
