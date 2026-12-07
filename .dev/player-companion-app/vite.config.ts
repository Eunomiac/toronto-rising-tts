import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { debugNotesPlugin } from './scripts/debug-notes-plugin.ts';
import { sessionPinsPlugin } from './scripts/session-pins-plugin.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

const WORKER_DOWN_JSON = JSON.stringify({
  error:
    "Companion API worker is not running on port 8789. From .dev/player-companion-app run: npm run dev:worker",
});

function attachWorkerDownHandler(proxy: { on: (event: string, listener: (...args: unknown[]) => void) => void }) {
  proxy.on("error", (_err, _req, res) => {
    const response = res as ServerResponse | undefined;
    if (!response || typeof response.writeHead !== "function" || response.headersSent) return;
    response.writeHead(503, { "Content-Type": "application/json" });
    response.end(WORKER_DOWN_JSON);
  });
}

function sessionList(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const path = req.url?.split('?')[0] ?? '';
  if (req.method !== 'GET' || path !== '/api/sessions') {
    next();
    return;
  }
  const upstream = http.request(
    {
      hostname: '127.0.0.1',
      port: 8789,
      path: req.url,
      method: 'GET',
      headers: { ...req.headers, host: '127.0.0.1:8789' },
    },
    (response) => {
      res.writeHead(response.statusCode ?? 502, response.headers);
      response.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (res.headersSent) return;
    res.statusCode = 200;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ sessions: [] }));
  });
  upstream.end();
}

export default defineConfig(({ command }) => ({
  server: {
    host: "127.0.0.1",
    port: 5174,
    proxy: {
      "/api/create": {
        target: "http://127.0.0.1:8789",
        configure: attachWorkerDownHandler,
      },
      "/api/projects": {
        target: "http://127.0.0.1:8789",
        configure: attachWorkerDownHandler,
      },
      "/api/sessions": {
        target: "http://127.0.0.1:8789",
        configure: attachWorkerDownHandler,
      },
      // /api/session/*/chronicle and /pins stay on sessionPinsPlugin (local Vite store + offline fixture).
      "/api/host": { target: "http://127.0.0.1:8789", ws: true, configure: attachWorkerDownHandler },
      "/parties": { target: "http://127.0.0.1:8789", ws: true, configure: attachWorkerDownHandler },
    },
  },
  // Preview is the built site without the worker. An empty proxy stops Vite from
  // reusing the dev proxy and logging a failed load for the session poll.
  preview: {
    proxy: {},
  },
  plugins: [
    react(),
    debugNotesPlugin(root),
    sessionPinsPlugin(),
    {
      name: "companion-session-list",
      configureServer(server) {
        server.middlewares.use(sessionList);
      },
      configurePreviewServer(server) {
        server.middlewares.use(sessionList);
      },
    },
  ],
  resolve: {
    alias: {
      '#debug-notes': fileURLToPath(new URL(
        command === 'serve' ? './src/debug/DebugNotesSlot.dev.tsx' : './src/debug/DebugNotesSlot.tsx',
        import.meta.url,
      )),
    },
  },
  build: {
    sourcemap: true,
    // MapLibre is a single large module (~1.06MB minified) and cannot be split further.
    // Vendor grouping below keeps app/react/gsap under the default; this limit only
    // covers MapLibre itself so the full build stays quiet.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      // Emptying dist is most of this build. Rolldown's timing report then
      // lands in the Full build review even though the build succeeded.
      checks: {
        bundlerTimings: false,
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'maplibre',
              test: /node_modules[\\/]maplibre-gl[\\/]/,
              priority: 30,
            },
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: 'gsap',
              test: /node_modules[\\/](gsap|@gsap)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor',
              test: /node_modules[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
}));
