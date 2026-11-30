import { routePartykitRequest } from "partyserver";
import pinWorker from "./index.js";
import { handleChronicleRequest } from "./chronicleStore.js";
import { GameRoom, type RoomEnv } from "./room";
import { SessionRegistryV2 } from "./registry";
import {
  emptyProjectDraft,
  isCharacterKey,
  publicForRole,
  publicSessions,
  r20Complete,
  type LibraryViewer,
  type ProjectDraft,
  type ProjectDate,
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
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, x-host-secret, x-project-token, x-project-role",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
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

    if (url.pathname === "/api/projects" && request.method === "POST") {
      return createProjectLaunch(request, env, url.origin);
    }

    if (url.pathname === "/api/projects" && request.method === "GET") {
      return listProjectLaunches(request, env, url.origin);
    }

    const projectMatch = url.pathname.match(/^\/api\/projects\/([^/]+)(?:\/(open-roll))?$/);
    if (projectMatch) {
      const sessionId = decodeURIComponent(projectMatch[1] ?? "");
      if (projectMatch[2] === "open-roll" && request.method === "POST") {
        return openRollProject(request, env, sessionId, url.origin);
      }
      if (request.method === "GET") {
        return getProjectSession(request, env, sessionId);
      }
      if (request.method === "PATCH") {
        return patchProjectSession(request, env, sessionId, url.origin);
      }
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

const CHAR_LABELS: Record<string, string> = {
  aishe: "Aishe",
  blackCaesar: "Black Caesar",
  fomorach: "Fomorach",
  lordLucien: "Lord Lucien",
  rashid: "Rashid",
};

async function readRegistrySession(env: Env, sessionId: string): Promise<SessionRecord | null> {
  const response = await registry(env).fetch(
    `https://registry/session/${encodeURIComponent(sessionId)}`,
  );
  if (!response.ok) return null;
  const body = (await response.json()) as { session?: SessionRecord };
  return body.session ?? null;
}

async function writeRegistryPatch(
  env: Env,
  sessionId: string,
  patch: Partial<SessionRecord>,
): Promise<SessionRecord | null> {
  const response = await registry(env).fetch(
    new Request("https://registry/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, patch }),
    }),
  );
  if (!response.ok) return null;
  const body = (await response.json()) as { session?: SessionRecord };
  return body.session ?? null;
}

function projectUrls(publicOrigin: string, session: SessionRecord) {
  return {
    playerUrl: `${publicOrigin}/project/${session.id}?role=player&token=${encodeURIComponent(session.playerToken)}`,
    stUrl: `${publicOrigin}/project/${session.id}?role=storyteller&token=${encodeURIComponent(session.stToken)}`,
  };
}

async function listProjectLaunches(request: Request, env: Env, origin: string): Promise<Response> {
  if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
  const response = await registry(env).fetch("https://registry/list-raw");
  if (!response.ok) return json({ sessions: [] }, response.status === 404 ? 200 : response.status);
  const body = (await response.json()) as { sessions?: SessionRecord[] };
  const publicOrigin = env.PUBLIC_ORIGIN || origin;
  const sessions = (body.sessions ?? [])
    .filter((session) => session.kind === "project-launch" && session.status === "open")
    .map((session) => ({
      ...publicForRole(session, "storyteller"),
      ...projectUrls(publicOrigin, session),
    }));
  return json({ sessions });
}

function authorizeProject(
  request: Request,
  session: SessionRecord,
  env: Env,
): "host" | "player" | "storyteller" | null {
  if (hostOk(request, env)) return "host";
  const url = new URL(request.url);
  const token = request.headers.get("x-project-token")
    || url.searchParams.get("token")
    || "";
  const role = url.searchParams.get("role") || request.headers.get("x-project-role") || "";
  if (token && token === session.stToken && (role === "storyteller" || role === "")) {
    return "storyteller";
  }
  if (token && token === session.playerToken) return "player";
  return null;
}

async function createProjectLaunch(request: Request, env: Env, origin: string): Promise<Response> {
  let body: { charKey?: string; goal?: string };
  try {
    body = (await request.json()) as { charKey?: string; goal?: string };
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body.charKey || !isCharacterKey(body.charKey)) {
    return json({ error: "Unknown character" }, 400);
  }
  const goal = typeof body.goal === "string" ? body.goal.trim() : "";
  if (!goal) return json({ error: "Goal is required" }, 400);

  const id = randomToken().slice(0, 12);
  const session: SessionRecord = {
    id,
    charKey: body.charKey,
    kind: "project-launch",
    stage: "goal",
    subject: {
      rollId: "",
      color: "",
      rollType: "project-launch",
      playerLabel: CHAR_LABELS[body.charKey] ?? body.charKey,
      margin: 0,
    },
    draft: emptyProjectDraft(goal),
    playerToken: randomToken(),
    observerToken: randomToken(),
    stToken: randomToken(),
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
  const publicOrigin = env.PUBLIC_ORIGIN || origin;
  const publicSession = publicForRole(session, "player");
  return json({
    sessionId: id,
    ...projectUrls(publicOrigin, session),
    session: publicSession,
  });
}

function publicAuthSession(
  session: SessionRecord,
  auth: "host" | "player" | "storyteller",
) {
  if (auth === "player") return publicForRole(session, "player");
  return publicForRole(session, "storyteller");
}

async function getProjectSession(request: Request, env: Env, sessionId: string): Promise<Response> {
  const session = await readRegistrySession(env, sessionId);
  if (!session || session.kind !== "project-launch") {
    return json({ error: "Unknown project" }, 404);
  }
  const auth = authorizeProject(request, session, env);
  if (!auth) return json({ error: "Unauthorized" }, 401);
  return json({ session: publicAuthSession(session, auth) });
}

function parseDate(value: unknown): ProjectDate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.year !== "number" || typeof row.month !== "number" || typeof row.day !== "number") {
    return null;
  }
  return { year: row.year, month: row.month, day: row.day };
}

function mergeDraft(current: ProjectDraft, patch: Record<string, unknown>): ProjectDraft {
  const next: ProjectDraft = { ...current };
  if (typeof patch.goal === "string") next.goal = patch.goal;
  if (typeof patch.title === "string") next.title = patch.title;
  if (typeof patch.increment === "string") next.increment = patch.increment;
  if (patch.scope === null) next.scope = null;
  else if (typeof patch.scope === "number" && Number.isFinite(patch.scope)) next.scope = patch.scope;
  if (patch.startDate === null) next.startDate = null;
  else if (patch.startDate !== undefined) next.startDate = parseDate(patch.startDate);
  if (typeof patch.launchSkill === "string") next.launchSkill = patch.launchSkill;
  if (typeof patch.launchAdvantage === "string") next.launchAdvantage = patch.launchAdvantage;
  if (patch.difficulty === null) next.difficulty = null;
  else if (typeof patch.difficulty === "number" && Number.isFinite(patch.difficulty)) {
    next.difficulty = patch.difficulty;
  }
  if (typeof patch.contributors === "number" && Number.isFinite(patch.contributors)) {
    next.contributors = Math.max(1, Math.floor(patch.contributors));
  }
  return next;
}

async function patchProjectSession(
  request: Request,
  env: Env,
  sessionId: string,
  origin: string,
): Promise<Response> {
  const session = await readRegistrySession(env, sessionId);
  if (!session || session.kind !== "project-launch") {
    return json({ error: "Unknown project" }, 404);
  }
  const auth = authorizeProject(request, session, env);
  if (!auth) return json({ error: "Unauthorized" }, 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const draft = session.draft ?? emptyProjectDraft();
  if (auth === "player") {
    if (session.stage !== "goal") {
      return json({ error: "Goal is locked" }, 400);
    }
    if (typeof body.goal !== "string") {
      return json({ error: "Players may only edit the goal" }, 400);
    }
    const nextDraft = { ...draft, goal: body.goal };
    const updated = await writeRegistryPatch(env, sessionId, { draft: nextDraft });
    if (!updated) return json({ error: "Failed to update" }, 500);
    return json({
      session: publicAuthSession(updated, auth),
      ...projectUrls(env.PUBLIC_ORIGIN || origin, updated),
    });
  }

  // Host or storyteller token: R20 fields while still in goal (before Open Roll).
  if (session.stage !== "goal") {
    return json({ error: "Open Roll already locked these fields" }, 400);
  }
  const nextDraft = mergeDraft(draft, body);
  const updated = await writeRegistryPatch(env, sessionId, { draft: nextDraft });
  if (!updated) return json({ error: "Failed to update" }, 500);
  return json({
    session: publicAuthSession(updated, auth),
    ...projectUrls(env.PUBLIC_ORIGIN || origin, updated),
  });
}

async function openRollProject(
  request: Request,
  env: Env,
  sessionId: string,
  origin: string,
): Promise<Response> {
  const session = await readRegistrySession(env, sessionId);
  if (!session || session.kind !== "project-launch") {
    return json({ error: "Unknown project" }, 404);
  }
  const auth = authorizeProject(request, session, env);
  if (auth !== "host" && auth !== "storyteller") {
    return json({ error: "Unauthorized" }, 401);
  }
  if (session.stage !== "goal") {
    return json({ error: "Open Roll already pressed" }, 400);
  }
  const draft = session.draft ?? emptyProjectDraft();
  if (!r20Complete(draft)) {
    return json({ error: "Fill all project fields before Open Roll" }, 400);
  }
  const updated = await writeRegistryPatch(env, sessionId, { stage: "open", draft });
  if (!updated) return json({ error: "Failed to update" }, 500);
  return json({
    session: publicAuthSession(updated, auth),
    ...projectUrls(env.PUBLIC_ORIGIN || origin, updated),
  });
}
