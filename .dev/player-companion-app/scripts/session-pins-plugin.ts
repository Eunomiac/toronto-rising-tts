import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import worker from '../worker/index.js';
import { handleChronicleRequest, isStorytellerClaim, writeChronicle } from '../worker/chronicleStore.js';
import { devChronicleFixture } from './dev-chronicle-fixture.ts';

/**
 * Local Vite stand-in for the Cloudflare Worker session-pin and chronicle routes so
 * `?session=` and Dashboard POSTs can be exercised without wrangler.
 *
 * Chronicle GET returns a rich offline fixture until the Dashboard pushes a live
 * snapshot (so Project Launch can exercise present-day / skills / advantages locally).
 */
export function sessionPinsPlugin(): Plugin {
  const hostSecret = process.env.COMPLICATIONS_HOST_SECRET
    ?? process.env.HOST_SECRET
    ?? 'local-dev-host-secret';
  // Sessions whose local chronicle came from the fixture rather than a Dashboard push.
  const seededSessions = new Set<string>();
  const environment = {
    PLAYER_MAP_PUSH_SECRET: process.env.PLAYER_MAP_PUSH_SECRET ?? 'local-dev-push-secret',
    HOST_SECRET: hostSecret,
    ASSETS: {
      fetch: async () => new Response('Not found', { status: 404 }),
    },
  };

  return {
    name: 'player-map-session-pins',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://player-map.local');
        const isPins = /^\/api\/session\/[^/]+\/pins$/.test(url.pathname);
        const isChronicle = /^\/api\/session\/[^/]+\/chronicle$/.test(url.pathname);
        const isHealth = url.pathname === '/api/health';
        if (!isPins && !isChronicle && !isHealth) {
          next();
          return;
        }
        try {
          const body = ['POST', 'PUT', 'PATCH'].includes(request.method ?? '')
            ? await readBody(request)
            : undefined;
          const headers = new Headers();
          for (const [key, value] of Object.entries(request.headers)) {
            if (typeof value === 'string') headers.set(key, value);
            else if (Array.isArray(value)) headers.set(key, value.join(', '));
          }
          // A Request body can be read once; the chronicle PATCH may need a second attempt.
          const makeWorkerRequest = () => new Request(`https://player-map.local${url.pathname}${url.search}`, {
            method: request.method,
            headers,
            body,
          });
          const workerRequest = makeWorkerRequest();
          let workerResponse: Response;
          if (isChronicle) {
            const chronicleAuth = {
              hostOk: (req: Request) => {
                const secret = req.headers.get('x-host-secret')
                  || new URL(req.url).searchParams.get('secret')
                  || '';
                return Boolean(environment.HOST_SECRET) && secret === environment.HOST_SECRET;
              },
              storytellerOk: isStorytellerClaim,
            };
            workerResponse = await handleChronicleRequest(workerRequest, environment, chronicleAuth)
              ?? new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
            // The local store is empty until a Dashboard push lands here, while GET serves a
            // fixture (or Wrangler's live snapshot). Give PATCH the same fallbacks: Wrangler
            // when it holds a snapshot, otherwise seed the local store from the fixture.
            if (request.method === 'PATCH' && workerResponse.status === 404) {
              const sessionCode = decodeURIComponent(url.pathname.split('/')[3] ?? 'tts-tr');
              let upstream: Response | null = null;
              try {
                upstream = await fetch(`http://127.0.0.1:8789${url.pathname}${url.search}`, {
                  method: 'PATCH',
                  headers: {
                    'content-type': headers.get('content-type') ?? 'application/json',
                    'x-project-role': headers.get('x-project-role') ?? '',
                    'x-project-token': headers.get('x-project-token') ?? '',
                  },
                  body,
                  signal: AbortSignal.timeout(1000),
                });
              } catch {
                // Wrangler is optional for map and chronicle-only development.
              }
              if (upstream && upstream.status !== 404) {
                // Rebuilt without upstream headers: fetch already decoded the body.
                workerResponse = new Response(await upstream.text(), {
                  status: upstream.status,
                  headers: { 'content-type': 'application/json; charset=utf-8' },
                });
              } else {
                await writeChronicle(environment, sessionCode, devChronicleFixture(sessionCode));
                seededSessions.add(sessionCode);
                workerResponse = await handleChronicleRequest(makeWorkerRequest(), environment, chronicleAuth)
                  ?? workerResponse;
              }
            }
            // Local UI work: serve / fill an offline fixture when the store is empty or
            // only has a sparse shell (present day, no PC skills / advantages yet).
            if (request.method === 'GET') {
              const sessionCode = decodeURIComponent(url.pathname.split('/')[3] ?? 'tts-tr');
              const fixture = devChronicleFixture(sessionCode);
              // A fixture-seeded store (from a session-number PATCH) must not hide a live
              // snapshot the Dashboard later pushes to Wrangler.
              if (workerResponse.status === 404 || seededSessions.has(sessionCode)) {
                // Dashboard pushes usually target Wrangler, while the browser loads this Vite route.
                // Keep the local fixture as the fallback when only Vite is running.
                try {
                  const upstream = await fetch(`http://127.0.0.1:8789${url.pathname}`, {
                    signal: AbortSignal.timeout(1000),
                  });
                  if (upstream.ok) workerResponse = upstream;
                } catch {
                  // Wrangler is optional for map and chronicle-only development.
                }
              }
              if (workerResponse.status === 404) {
                workerResponse = new Response(JSON.stringify(fixture), {
                  status: 200,
                  headers: { 'content-type': 'application/json; charset=utf-8' },
                });
              } else if (workerResponse.ok) {
                const stored = await workerResponse.json() as {
                  presentDay?: unknown;
                  pcs?: Record<string, { convictions?: unknown; disciplines?: unknown }>;
                  advantages?: Record<string, unknown>;
                  chronicleTenets?: Record<string, unknown>;
                  source?: string;
                  updatedAt?: string;
                };
                const pcsEmpty = !stored.pcs || Object.keys(stored.pcs).length === 0;
                const advEmpty = !stored.advantages || Object.keys(stored.advantages).length === 0;
                const tenetsEmpty = !stored.chronicleTenets || Object.keys(stored.chronicleTenets).length === 0;
                const pcs = { ...(pcsEmpty ? fixture.pcs : stored.pcs) };
                if (!pcsEmpty) {
                  for (const [key, stockPc] of Object.entries(fixture.pcs)) {
                    const live = pcs[key];
                    if (!live) {
                      pcs[key] = stockPc;
                      continue;
                    }
                    const convictions = Array.isArray(live.convictions) && live.convictions.length > 0
                      ? live.convictions
                      : stockPc.convictions;
                    const disciplines = Array.isArray(live.disciplines) && live.disciplines.length > 0
                      ? live.disciplines
                      : stockPc.disciplines;
                    pcs[key] = { ...live, convictions, disciplines };
                  }
                }
                workerResponse = new Response(JSON.stringify({
                  ...fixture,
                  ...stored,
                  presentDay: stored.presentDay ?? fixture.presentDay,
                  source: stored.source === 'live' ? 'live' : 'offline',
                  updatedAt: stored.updatedAt || fixture.updatedAt,
                  pcs,
                  advantages: advEmpty ? fixture.advantages : stored.advantages,
                  chronicleTenets: tenetsEmpty ? fixture.chronicleTenets : stored.chronicleTenets,
                }), {
                  status: 200,
                  headers: { 'content-type': 'application/json; charset=utf-8' },
                });
              }
            }
          } else {
            workerResponse = await worker.fetch(workerRequest, environment);
          }
          await writeResponse(response, workerResponse);
        } catch (error: unknown) {
          response.statusCode = 500;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(JSON.stringify({
            error: error instanceof Error ? error.message : String(error),
          }));
        }
      });
    },
  };
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function writeResponse(response: ServerResponse, workerResponse: Response) {
  response.statusCode = workerResponse.status;
  workerResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'transfer-encoding') return;
    response.setHeader(key, value);
  });
  const buffer = Buffer.from(await workerResponse.arrayBuffer());
  response.end(buffer);
}
