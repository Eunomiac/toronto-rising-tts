import { routePartykitRequest } from "partyserver";
import pinWorker from "./index.js";
import { handleChronicleRequest } from "./chronicleStore.js";
import { GameRoom, type RoomEnv } from "./room";
import { SessionRegistryV2 } from "./registry";
import {
  isCharacterKey,
  publicSessions,
  type LibraryViewer,
  type SessionRecord,
  type TableRollSubject,
} from "./sessions";

export { GameRoom, SessionRegistryV2 };

type Env = RoomEnv & {
  SESSION_PINS?: KVNamespace;
  PLAYER_MAP_PUSH_SECRET?: string;
  HOST_SECRET?: string;
};

function randomToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hostOk(request: Request, env: Env): boolean {
  const secret = request.headers.get("x-host-secret") || new URL(request.url).searchParams.get("secret") || "";
  return Boolean(env.HOST_SECRET) && secret === env.HOST_SECRET;
}

/** Bump this name when a stuck registry isolate must be retired (storage does not follow). */
const REGISTRY_NAME = "registry-v3";

function registry(env: Env): DurableObjectStub {
  return env.SessionRegistry.get(env.SessionRegistry.idFromName(REGISTRY_NAME));
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, x-host-secret",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (
      url.pathname === "/api/health" ||
      /^\/api\/session\/[^/]+\/pins$/.test(url.pathname)
    ) {
      return pinWorker.fetch(request, env);
    }

    const chronicleResponse = await handleChronicleRequest(request, env, {
      hostOk: (req: Request) => hostOk(req, env),
    });
    if (chronicleResponse) return chronicleResponse;

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return json(null, 204);
    }

    if (url.pathname === "/api/create" && request.method === "POST") {
      return createSession(request, env, url.origin);
    }

    if (url.pathname === "/api/sessions/reregister" && request.method === "POST") {
      return reregisterSession(request, env, url.origin);
    }

    if (url.pathname === "/api/sessions" && request.method === "GET") {
      const asKey = url.searchParams.get("as") || "";
      if (asKey !== "storyteller" && !isCharacterKey(asKey)) {
        return json({ error: "Unknown character" }, 400);
      }
      const response = await registry(env).fetch("https://registry/list-raw");
      if (response.status === 404) {
        // Pre-v2 registry only shaped lists when `as` was set; Storyteller joins need list-raw.
        return json({
          error: "Session registry is still on an old code path. Retry in a few seconds.",
          sessions: [],
        }, 503);
      }
      if (!response.ok) return json(await response.json(), response.status);
      const body = (await response.json()) as { sessions?: SessionRecord[]; registryRev?: number };
      const raw = body.sessions ?? [];
      // Guard: a still-warm legacy `/list` body has `join` and no `stToken`.
      if (raw[0] && "join" in raw[0] && !("stToken" in raw[0])) {
        return json({
          error: "Session registry returned a legacy shaped list without Storyteller tokens.",
          sessions: [],
        }, 503);
      }
      return json({
        sessions: publicSessions(raw, asKey as LibraryViewer),
        registryRev: body.registryRev ?? null,
      });
    }

    if (url.pathname === "/api/sessions/finished" && request.method === "GET") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      const response = await registry(env).fetch("https://registry/finished");
      return json(await response.json(), response.status);
    }

    const ack = url.pathname.match(/^\/api\/sessions\/([^/]+)\/(?:ack|discard)$/);
    if (ack && request.method === "POST") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      const response = await registry(env).fetch(
        new Request("https://registry/remove", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: decodeURIComponent(ack[1] ?? "") }),
        }),
      );
      return json(await response.json(), response.status);
    }

    if (url.pathname === "/api/host" && request.headers.get("Upgrade") === "websocket") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      const hostUrl = new URL(request.url);
      hostUrl.pathname = "/ws";
      return registry(env).fetch(new Request(hostUrl, request));
    }

    const party = await routePartykitRequest(request, env as never);
    if (party) return party;

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return json({ error: "Not found" }, 404);
  },
} satisfies ExportedHandler<Env>;

/** Re-list an existing GameRoom in the session registry (host-only recovery). */
async function reregisterSession(request: Request, env: Env, origin: string): Promise<Response> {
  if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
  let body: { roomId?: string; charKey?: string; result?: string };
  try {
    body = (await request.json()) as { roomId?: string; charKey?: string; result?: string };
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body.roomId) return json({ error: "Missing roomId" }, 400);
  if (!body.charKey || !isCharacterKey(body.charKey)) {
    return json({ error: "That seat has no character." }, 400);
  }

  const stub = env.GameRoom.get(env.GameRoom.idFromName(body.roomId));
  const metaResponse = await stub.fetch(
    new Request(`https://room/parties/game-room/${body.roomId}/host-meta`, {
      headers: { "x-host-secret": env.HOST_SECRET },
    }),
  );
  if (!metaResponse.ok) {
    return json(
      { error: "Could not read that room", detail: await metaResponse.text() },
      metaResponse.status === 404 ? 404 : 500,
    );
  }
  const meta = (await metaResponse.json()) as {
    sessionId: string;
    stToken: string;
    playerToken: string;
    observerToken: string;
    target: TableRollSubject;
    status: "open" | "finished";
    finalTotal: number | null;
  };

  const session: SessionRecord = {
    id: meta.sessionId || body.roomId,
    charKey: body.charKey,
    kind: "table-roll",
    stage: "complications",
    subject: {
      ...meta.target,
      ...(typeof body.result === "string" && body.result ? { result: body.result } : {}),
    },
    deckRoomId: body.roomId,
    playerToken: meta.playerToken,
    observerToken: meta.observerToken,
    stToken: meta.stToken,
    status: meta.status,
    finalTotal: meta.finalTotal,
    createdAt: Date.now(),
  };
  const added = await registry(env).fetch(
    new Request("https://registry/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(session),
    }),
  );
  if (!added.ok) return json({ error: "Failed to store the session" }, 500);

  const verify = await registry(env).fetch("https://registry/list-raw");
  const verifyBody = (await verify.json().catch(() => ({}))) as {
    sessions?: SessionRecord[];
    count?: number;
    registryRev?: number;
  };
  const listed = (verifyBody.sessions ?? []).some((row) => row.id === session.id);

  const publicOrigin = env.PUBLIC_ORIGIN || origin;
  return json({
    roomId: body.roomId,
    sessionId: session.id,
    stUrl: `${publicOrigin}/g/${body.roomId}?role=storyteller&token=${meta.stToken}`,
    playerUrl: `${publicOrigin}/g/${body.roomId}?role=player&token=${meta.playerToken}`,
    registryCount: verifyBody.count ?? (verifyBody.sessions?.length ?? null),
    registryRev: verifyBody.registryRev ?? null,
    listed,
  });
}

async function createSession(request: Request, env: Env, origin: string): Promise<Response> {
  if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
  let body: { charKey?: string; result?: string; target?: TableRollSubject };
  try {
    body = (await request.json()) as { charKey?: string; result?: string; target?: TableRollSubject };
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body.charKey || !isCharacterKey(body.charKey)) {
    return json({ error: "That seat has no character." }, 400);
  }
  const target = body.target;
  if (
    !target ||
    typeof target.margin !== "number" ||
    !target.rollId ||
    !target.rollType ||
    !target.color
  ) {
    return json({ error: "Missing target roll fields" }, 400);
  }

  const roomId = randomToken().slice(0, 12);
  const stToken = randomToken();
  const playerToken = randomToken();
  const observerToken = randomToken();
  const publicOrigin = env.PUBLIC_ORIGIN || origin;
  const stub = env.GameRoom.get(env.GameRoom.idFromName(roomId));
  const init = await stub.fetch(
    new Request(`https://room/parties/game-room/${roomId}/init`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-host-secret": env.HOST_SECRET,
      },
      body: JSON.stringify({
        target,
        stToken,
        playerToken,
        observerToken,
        sessionId: roomId,
      }),
    }),
  );
  if (!init.ok) {
    return json({ error: "Failed to initialize room", detail: await init.text() }, 500);
  }

  const session: SessionRecord = {
    id: roomId,
    charKey: body.charKey,
    kind: "table-roll",
    stage: "complications",
    subject: {
      ...target,
      ...(typeof body.result === "string" && body.result ? { result: body.result } : {}),
    },
    deckRoomId: roomId,
    playerToken,
    observerToken,
    stToken,
    status: "open",
    finalTotal: null,
    createdAt: Date.now(),
  };
  const added = await registry(env).fetch(
    new Request("https://registry/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(session),
    }),
  );
  if (!added.ok) return json({ error: "Failed to store the session" }, 500);

  return json({
    roomId,
    sessionId: roomId,
    stUrl: `${publicOrigin}/g/${roomId}?role=storyteller&token=${stToken}`,
    playerUrl: `${publicOrigin}/g/${roomId}?role=player&token=${playerToken}`,
    stToken,
    playerToken,
  });
}
