import { routePartykitRequest } from "partyserver";
import pinWorker from "./index.js";
import { GameRoom, type RoomEnv } from "./room";
import { SessionRegistry } from "./registry";
import {
  isCharacterKey,
  type SessionRecord,
  type TableRollSubject,
} from "./sessions";

export { GameRoom, SessionRegistry };

type Env = RoomEnv & {
  SESSION_PINS?: KVNamespace;
  PLAYER_MAP_PUSH_SECRET?: string;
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

function registry(env: Env): DurableObjectStub {
  return env.SessionRegistry.get(env.SessionRegistry.idFromName("global"));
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

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return json(null, 204);
    }

    if (url.pathname === "/api/create" && request.method === "POST") {
      return createSession(request, env, url.origin);
    }

    if (url.pathname === "/api/sessions" && request.method === "GET") {
      const asKey = url.searchParams.get("as") || "";
      if (asKey !== "storyteller" && !isCharacterKey(asKey)) {
        return json({ error: "Unknown character" }, 400);
      }
      const response = await registry(env).fetch(`https://registry/list?as=${asKey}`);
      return json(await response.json(), response.status);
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
