import { routePartykitRequest } from "partyserver";
import pinWorker from "./index.js";
import { handleChronicleRequest, isStorytellerClaim, readChronicle } from "./chronicleStore.js";
import type { ChronicleSnapshot } from "../src/chronicleSnapshot";
import { GameRoom, type RoomEnv } from "./room";
import { SessionRegistryV2 } from "./registry";
import {
  buildDebugProjectFixtures,
  DEBUG_COMPLICATIONS_TITLE,
  DEBUG_PRESENT_DAY,
} from "./projectDebugFixtures";
import { projectSnap } from "./deckProjects";
import { withAutomaticLaunchStake } from "./projectStake";
import {
  approveComplete,
  CHARACTER_KEYS,
  CHARACTER_LABEL,
  CHARACTER_SEAT_COLOR,
  coerceLaunchOutcome,
  DEFAULT_SESSION_CODE,
  emptyProjectDraft,
  emptyVisibilityByPc,
  isCharacterKey,
  mergeProjectDraft,
  normalizeSession,
  broadcastType,
  NPC_PROJECT_CHAR_KEY,
  publicForRole,
  publicSessions,
  sessionOwnerLabel,
  type LibraryViewer,
  type ProjectDraft,
  type ProjectLaunchOutcome,
  type SessionRecord,
  type TableRollSubject,
} from "./sessions";
import {
  adminReplaceSession,
  coerceVisibilityMap,
  isNpcOwnedProject,
  isStakeBoardPatch,
  npcAdminAdvanceFromStake,
  removeQueuedEffect,
  resolveNpcCreateStage,
  stepBackStage,
} from "./projectAdmin";
import { authorizeStorytellerMutation } from "./storytellerAuth";
import {
  canActorRush,
  confirmRush,
  recordRushDie,
  recordRushGoal,
  resolveRushPresentDay,
} from "./rushResolution";
import type { RushDieRoll } from "../src/rushRoll";
import { effectiveLaunchModifier } from "../src/launchRoll";
import { coerceNpcPartialPresentation } from "./npcPartialPresentation";

function seatColorForSession(session: SessionRecord): string {
  return isCharacterKey(session.charKey) ? CHARACTER_SEAT_COLOR[session.charKey] : "Black";
}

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
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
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
      storytellerOk: async (req: Request) => {
        if (await authorizeDebugSeed(req, env)) return true;
        return isStorytellerClaim(req);
      },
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

    if (url.pathname === "/api/projects/npc" && request.method === "POST") {
      return createNpcProject(request, env, url.origin);
    }

    if (url.pathname === "/api/projects" && request.method === "GET") {
      return listProjectLaunches(request, env, url.origin);
    }

    if (url.pathname === "/api/projects/pending-collect" && request.method === "GET") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      const all = url.searchParams.get("all") === "1" ? "?all=1" : "";
      const response = await registry(env).fetch(`https://registry/pending-collect${all}`);
      return json(await response.json(), response.status);
    }

    if (url.pathname === "/api/projects/pending-broadcast" && request.method === "GET") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      const response = await registry(env).fetch("https://registry/pending-broadcast");
      return json(await response.json(), response.status);
    }

    const ackCollected = url.pathname.match(/^\/api\/projects\/([^/]+)\/ack-collected$/);
    if (ackCollected && request.method === "POST") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      let revision: string | undefined;
      try {
        const body = (await request.json()) as { revision?: string };
        if (typeof body.revision === "string") revision = body.revision;
      } catch {
        revision = undefined;
      }
      const response = await registry(env).fetch(
        new Request("https://registry/ack-collected", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: decodeURIComponent(ackCollected[1] ?? ""),
            revision,
          }),
        }),
      );
      return json(await response.json(), response.status);
    }

    const ackBroadcast = url.pathname.match(/^\/api\/projects\/([^/]+)\/ack-broadcast$/);
    if (ackBroadcast && request.method === "POST") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      const response = await registry(env).fetch(
        new Request("https://registry/ack-broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: decodeURIComponent(ackBroadcast[1] ?? ""),
          }),
        }),
      );
      return json(await response.json(), response.status);
    }

    if (url.pathname === "/api/projects/debug-seed" && request.method === "POST") {
      return seedDebugProjects(request, env, url.origin);
    }

    const noticeMatch = url.pathname.match(/^\/api\/projects\/([^/]+)\/notices\/([^/]+)$/);
    if (noticeMatch && request.method === "DELETE") {
      const project = decodeURIComponent(noticeMatch[1] ?? "");
      const noticeId = decodeURIComponent(noticeMatch[2] ?? "");
      const session = await readRegistrySession(env, project);
      if (!session || session.kind !== "project-launch") return json({ error: "Unknown project" }, 404);
      const role = authorizeProject(request, session, env);
      if (role !== "storyteller" && role !== "host") return json({ error: "Unauthorized" }, 401);
      const response = await registry(env).fetch("https://registry/delete-storyteller-notice", {
        method: "POST",
        body: JSON.stringify({ project, noticeId }),
      });
      return json(await response.json(), response.status);
    }

    const queueRemoveMatch = url.pathname.match(/^\/api\/projects\/([^/]+)\/queue\/([^/]+)$/);
    if (queueRemoveMatch && request.method === "DELETE") {
      const sessionId = decodeURIComponent(queueRemoveMatch[1] ?? "");
      const effectId = decodeURIComponent(queueRemoveMatch[2] ?? "");
      return removeProjectQueueEffect(request, env, sessionId, effectId, url.origin);
    }

    const projectMatch = url.pathname.match(
      /^\/api\/projects\/([^/]+)(?:\/(submit|approve|return|withdraw|abandon|delete|confirm|retry|complicate|launch|record-roll|st-reset-roll|st-set-outcome|step-back|replace|rush-record-goal|rush-record-die|rush-confirm))?$/,
    );
    if (projectMatch) {
      const sessionId = decodeURIComponent(projectMatch[1] ?? "");
      const action = projectMatch[2];
      if (action && request.method === "POST") {
        return projectAction(request, env, sessionId, action, url.origin);
      }
      if (request.method === "GET") {
        return getProjectSession(request, env, sessionId);
      }
      if (request.method === "PATCH") {
        return patchProjectSession(request, env, sessionId, url.origin);
      }
      if (request.method === "DELETE") {
        return projectAction(request, env, sessionId, "delete", url.origin);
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

    const ack = url.pathname.match(/^\/api\/sessions\/([^/]+)\/(ack|discard)$/);
    if (ack && request.method === "POST") {
      if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
      const response = await registry(env).fetch(
        new Request(ack[2] === "ack" ? "https://registry/ack" : "https://registry/remove", {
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
        charKey: body.charKey,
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

async function writeProjectStake(
  env: Env, sessionId: string, auth: NonNullable<ReturnType<typeof authorizeProject>>, origin: string,
  update: { patch: Record<string, unknown> } | { launch: true },
): Promise<Response> {
  const response = await registry(env).fetch("https://registry/stake", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId, ...update,
      canAddNpc: auth === "storyteller" || auth === "host", canEditOwnerExtra: auth !== "contributor",
    }),
  });
  if (!response.ok) return response;
  const { session } = await response.json() as { session: SessionRecord };
  return json({ session: publicAuthSession(session, auth), ...projectUrls(env.PUBLIC_ORIGIN || origin, session) });
}

function projectUrls(publicOrigin: string, session: SessionRecord) {
  const char = isCharacterKey(session.charKey) ? session.charKey : "storyteller";
  const hub = `${publicOrigin}/projects?user=${char}`;
  return {
    playerUrl: `${hub}&role=player&token=${encodeURIComponent(session.playerToken)}&focus=${session.id}`,
    stUrl: `${publicOrigin}/projects?user=storyteller&role=storyteller&token=${encodeURIComponent(session.stToken)}&char=${
      isNpcOwnedProject(session) ? "storyteller" : session.charKey
    }&focus=${session.id}`,
  };
}

async function listProjectLaunches(request: Request, env: Env, origin: string): Promise<Response> {
  if (!hostOk(request, env)) return json({ error: "Unauthorized" }, 401);
  const response = await registry(env).fetch("https://registry/list-raw");
  if (!response.ok) return json({ sessions: [] }, response.status === 404 ? 200 : response.status);
  const body = (await response.json()) as { sessions?: SessionRecord[] };
  const publicOrigin = env.PUBLIC_ORIGIN || origin;
  const sessions = (body.sessions ?? [])
    .map(normalizeSession)
    .filter((session) => session.kind === "project-launch" && session.status === "open")
    // Dashboard "Open hub" alerts: only when the Storyteller must act (not READY! / player roll).
    .filter((session) => (
      session.stage === "submitted"
      || session.stage === "for-review"
    ))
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
): "host" | "player" | "storyteller" | "contributor" | null {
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
  // Non-owner PC contributors receive the observer token for stake / ongoing visibility.
  if (token && token === session.observerToken) return "contributor";
  return null;
}

async function authorizeDebugSeed(request: Request, env: Env): Promise<boolean> {
  const url = new URL(request.url);
  const token = request.headers.get("x-project-token")
    || url.searchParams.get("token")
    || "";
  const role = url.searchParams.get("role") || request.headers.get("x-project-role") || "";
  const response = await registry(env).fetch("https://registry/list-raw");
  if (!response.ok) return false;
  const body = (await response.json()) as { sessions?: SessionRecord[] };
  const projectStTokens = (body.sessions ?? [])
    .filter((session) => session.kind === "project-launch")
    .map((session) => session.stToken);
  return authorizeStorytellerMutation({
    hostOk: hostOk(request, env),
    role,
    token,
    projectStTokens,
  });
}

async function seedDebugProjects(request: Request, env: Env, origin: string): Promise<Response> {
  if (env.DECK_HELPERS !== "true") {
    return json({ error: "Debug project fixtures are available on the local companion only." }, 404);
  }
  if (!(await authorizeDebugSeed(request, env))) {
    return json({ error: "Unauthorized" }, 401);
  }

  const stToken = randomToken();
  const chronicle = await readChronicle(env, DEFAULT_SESSION_CODE) as ChronicleSnapshot | null;
  const fixtures = buildDebugProjectFixtures({
    stToken,
    nextId: () => randomToken().slice(0, 12),
    nextPlayerToken: () => randomToken(),
    nextObserverToken: () => randomToken(),
  }, chronicle);

  const complications = fixtures.find(
    (row) => row.stage === "complications" && row.draft?.title === DEBUG_COMPLICATIONS_TITLE,
  );
  // Store the project before the room starts. The room reads the registry while it
  // opens, and "In the Red" can only add a stake when this row is the current project.
  const replaced = await registry(env).fetch(
    new Request("https://registry/replace-projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessions: fixtures }),
    }),
  );
  if (!replaced.ok) {
    return json({ error: "Failed to replace project library", detail: await replaced.text() }, 500);
  }

  if (complications?.draft) {
    const roomId = randomToken().slice(0, 12);
    const roomPlayerToken = randomToken();
    const roomObserverToken = randomToken();
    // GameRoom catalog keys are RollType values (`launch`), not session kind.
    // Use the shared library stToken so Watch / deckHref (storyteller + session.stToken) authorize.
    const target: TableRollSubject = {
      rollId: complications.id,
      color: seatColorForSession(complications),
      rollType: "launch",
      playerLabel: sessionOwnerLabel(complications),
      margin: complications.subject.margin || -2,
      result: complications.subject.result || "Failure",
    };
    const stub = env.GameRoom.get(env.GameRoom.idFromName(roomId));
    const init = await stub.fetch(
      new Request(`https://room/parties/game-room/${roomId}/init`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-host-secret": env.HOST_SECRET || "",
        },
        body: JSON.stringify({
          target,
          charKey: complications.charKey,
          stToken,
          playerToken: roomPlayerToken,
          observerToken: roomObserverToken,
          sessionId: complications.id,
          currentProject: projectSnap(complications, true),
        }),
      }),
    );
    if (!init.ok) {
      return json({
        error: "Failed to start Deck of Complications for the debug seed",
        detail: await init.text(),
      }, 500);
    }
    const patched = await writeRegistryPatch(env, complications.id, {
      deckRoomId: roomId,
      playerToken: roomPlayerToken,
      observerToken: roomObserverToken,
      subject: target,
    });
    if (!patched) return json({ error: "Failed to attach the Complications deck" }, 500);
    complications.deckRoomId = roomId;
    complications.playerToken = roomPlayerToken;
    complications.observerToken = roomObserverToken;
    complications.subject = target;
  }

  const publicOrigin = env.PUBLIC_ORIGIN || origin;
  return json({
    ok: true,
    count: fixtures.length,
    stToken,
    sessions: fixtures.map((session) => ({
      ...publicForRole(normalizeSession(session), "storyteller"),
      ...projectUrls(publicOrigin, session),
    })),
  });
}

async function createProjectLaunch(request: Request, env: Env, origin: string): Promise<Response> {
  let body: { charKey?: string; title?: string };
  try {
    body = (await request.json()) as { charKey?: string; title?: string };
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body.charKey || !isCharacterKey(body.charKey)) {
    return json({ error: "Unknown character" }, 400);
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return json({ error: "Title is required" }, 400);

  const id = randomToken().slice(0, 12);
  const session: SessionRecord = {
    id,
    charKey: body.charKey,
    kind: "project-launch",
    stage: "draft",
    subject: {
      rollId: "",
      color: "",
      rollType: "project-launch",
      playerLabel: CHAR_LABELS[body.charKey] ?? body.charKey,
      margin: 0,
    },
    draft: emptyProjectDraft(title, body.charKey),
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
  return json({
    sessionId: id,
    ...projectUrls(publicOrigin, session),
    session: publicForRole(session, "player"),
  });
}

function publicAuthSession(
  session: SessionRecord,
  auth: "host" | "player" | "storyteller" | "contributor",
) {
  if (auth === "player") return publicForRole(session, "player");
  if (auth === "contributor") return publicForRole(session, "observer");
  return publicForRole(session, "storyteller");
}

async function getProjectSession(request: Request, env: Env, sessionId: string): Promise<Response> {
  const session = await readRegistrySession(env, sessionId);
  if (!session || session.kind !== "project-launch") {
    return json({ error: "Unknown project" }, 404);
  }
  const auth = authorizeProject(request, session, env);
  if (!auth) return json({ error: "Unauthorized" }, 401);
  return json({ session: publicAuthSession(normalizeSession(session), auth) });
}

const PLAYER_DRAFT_KEYS = new Set([
  "title", "notes", "goal", "proposedStake", "proposedTraits", "proposedRewards", "launchNotes",
]);

async function patchProjectSession(
  request: Request,
  env: Env,
  sessionId: string,
  origin: string,
): Promise<Response> {
  const raw = await readRegistrySession(env, sessionId);
  if (!raw || raw.kind !== "project-launch") {
    return json({ error: "Unknown project" }, 404);
  }
  const session = normalizeSession(raw);
  const auth = authorizeProject(request, session, env);
  if (!auth) return json({ error: "Unauthorized" }, 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  // A classification change must never submit the rest of a modal's draft,
  // move a Project back a stage, or touch a Stake board.
  if ("broadcastType" in body) {
    if (auth !== "storyteller" && auth !== "host") return json({ error: "Storyteller only." }, 403);
    const type = broadcastType(body.broadcastType);
    if (Object.keys(body).length !== 1 || type !== body.broadcastType || !isCharacterKey(session.charKey)) {
      return json({ error: "Expected a valid PC Project broadcast type." }, 400);
    }
    const updated = await writeRegistryPatch(env, sessionId, { broadcastType: type });
    if (!updated) return json({ error: "Could not save the broadcast type." }, 500);
    return json({ session: publicAuthSession(updated, auth) });
  }

  const draft = session.draft ?? emptyProjectDraft("", isCharacterKey(session.charKey) ? session.charKey : null);
  // Stake-board commits only — Admin Modal full-draft saves also include stakeRows.
  if (session.stage === "stake" && isStakeBoardPatch(body)) {
    return writeProjectStake(env, sessionId, auth, origin, { patch: body });
  }
  if (auth === "player") {
    if (session.stage === "draft" || session.stage === "returned") {
      const filtered: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(body)) {
        if (PLAYER_DRAFT_KEYS.has(key)) filtered[key] = value;
      }
      const nextDraft = mergeProjectDraft(draft, filtered, { scopeResetsDifficulty: false });
      // Stay on `returned` until Submit so the pulse/flash remains until the player acts.
      const updated = await writeRegistryPatch(env, sessionId, {
        draft: nextDraft,
        stage: session.stage,
      });
      if (!updated) return json({ error: "Failed to update" }, 500);
      return json({
        session: publicAuthSession(updated, auth),
        ...projectUrls(env.PUBLIC_ORIGIN || origin, updated),
      });
    }
    if (session.stage === "ready" && !draft.isFinalDecision && typeof body.forReview === "string") {
      const nextDraft = { ...draft, forReview: body.forReview };
      const updated = await writeRegistryPatch(env, sessionId, { draft: nextDraft });
      if (!updated) return json({ error: "Failed to update" }, 500);
      return json({
        session: publicAuthSession(updated, auth),
        ...projectUrls(env.PUBLIC_ORIGIN || origin, updated),
      });
    }
    return json({ error: "Players cannot edit this project in its current stage" }, 400);
  }

  if (auth === "contributor") {
    return json({ error: "Contributors can only update stakes during Stake" }, 400);
  }

  // Storyteller / host — Admin Modal may edit draft fields at any stage.
  if (auth !== "storyteller" && auth !== "host") {
    return json({ error: "Unauthorized" }, 401);
  }

  const draftBody = (body.draft && typeof body.draft === "object" && !Array.isArray(body.draft))
    ? body.draft as Record<string, unknown>
    : body;
  const nextDraft = mergeProjectDraft(draft, draftBody, {
    scopeResetsDifficulty: session.stage === "submitted" || session.stage === "for-review",
  });
  if (isCharacterKey(session.charKey) && !nextDraft.pcContributors.includes(session.charKey)) {
    nextDraft.pcContributors = [session.charKey, ...nextDraft.pcContributors];
  }

  const sessionPatch: Partial<SessionRecord> = {
    draft: nextDraft,
    stage: session.stage,
  };
  if (body.visibilityByPc !== undefined) {
    sessionPatch.visibilityByPc = coerceVisibilityMap(body.visibilityByPc);
  }
  if (body.partialPresentation !== undefined) {
    sessionPatch.partialPresentation = body.partialPresentation === null
      ? undefined
      : coerceNpcPartialPresentation(body.partialPresentation);
  }
  if (typeof body.npcOwnerKey === "string" || body.npcOwnerKey === null) {
    sessionPatch.npcOwnerKey = typeof body.npcOwnerKey === "string" ? body.npcOwnerKey : undefined;
  }
  if (typeof body.npcOwnerLabel === "string") {
    sessionPatch.npcOwnerLabel = body.npcOwnerLabel.trim();
  }
  if (typeof body.finalTotal === "number" && Number.isFinite(body.finalTotal)) {
    sessionPatch.finalTotal = Math.trunc(body.finalTotal);
  }
  let resultLabel = session.subject.result;
  let margin = session.finalTotal ?? session.subject.margin ?? 0;
  if (typeof body.resultLabel === "string" || typeof body.margin === "number") {
    resultLabel = typeof body.resultLabel === "string" ? body.resultLabel : session.subject.result;
    margin = typeof body.margin === "number" ? Math.trunc(body.margin) : session.finalTotal ?? session.subject.margin ?? 0;
    sessionPatch.finalTotal = margin;
    sessionPatch.subject = { ...session.subject, margin, result: resultLabel };
    if (nextDraft.launchOutcome) {
      nextDraft.launchOutcome = {
        ...nextDraft.launchOutcome,
        margin,
        label: (resultLabel as ProjectLaunchOutcome["label"]) || nextDraft.launchOutcome.label,
        hasCriticalPair: resultLabel === "Critical Win" || nextDraft.launchOutcome.hasCriticalPair,
      };
      sessionPatch.draft = nextDraft;
    } else if (typeof resultLabel === "string" && resultLabel) {
      // NPC Admin sets Result/Margin before a full launchOutcome exists.
      nextDraft.launchOutcome = {
        dice: [],
        pairedCrit: [],
        poolSize: 0,
        difficulty: nextDraft.difficulty ?? 0,
        successes: 0,
        tens: 0,
        margin,
        label: resultLabel as ProjectLaunchOutcome["label"],
        hasCriticalPair: resultLabel === "Critical Win",
      };
      sessionPatch.draft = nextDraft;
    }
  }

  // NPC projects open Admin (not the PC Stake Launch button). When stake is met
  // (or Critical Win), promote Stake → Ongoing on the same Admin save.
  if (isNpcOwnedProject(session)) {
    const chronicle = await readChronicle(env, DEFAULT_SESSION_CODE) as ChronicleSnapshot | null;
    const advance = npcAdminAdvanceFromStake(session, nextDraft, {
      margin,
      resultLabel,
      presentDay: chronicle?.presentDay ?? null,
    });
    if (advance) Object.assign(sessionPatch, advance);
  }

  const updated = await writeRegistryPatch(env, sessionId, sessionPatch);
  if (!updated) return json({ error: "Failed to update" }, 500);
  return json({
    session: publicAuthSession(updated, auth),
    ...projectUrls(env.PUBLIC_ORIGIN || origin, updated),
  });
}

async function projectAction(
  request: Request,
  env: Env,
  sessionId: string,
  action: string,
  origin: string,
): Promise<Response> {
  const raw = await readRegistrySession(env, sessionId);
  if (!raw || raw.kind !== "project-launch") {
    return json({ error: "Unknown project" }, 404);
  }
  const session = normalizeSession(raw);
  const auth = authorizeProject(request, session, env);
  if (!auth) return json({ error: "Unauthorized" }, 401);
  const draft = session.draft ?? emptyProjectDraft("", isCharacterKey(session.charKey) ? session.charKey : null);
  const publicOrigin = env.PUBLIC_ORIGIN || origin;

  const respond = async (patch: Partial<SessionRecord>) => {
    const updated = await writeRegistryPatch(env, sessionId, patch);
    if (!updated) return json({ error: "Failed to update" }, 500);
    return json({
      session: publicAuthSession(updated, auth),
      ...projectUrls(publicOrigin, updated),
    });
  };

  if (action === "submit") {
    if (auth !== "player" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "draft" && session.stage !== "returned") {
      return json({ error: "Only drafts can be submitted" }, 400);
    }
    if (!draft.goal.trim()) return json({ error: "Goal is required to submit" }, 400);
    return respond({ stage: "submitted", draft: { ...draft, forReview: "" } });
  }

  if (action === "approve") {
    if (auth !== "storyteller" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "submitted" && session.stage !== "for-review") {
      return json({ error: "Only Submitted projects can be approved" }, 400);
    }
    if (!approveComplete(draft)) return json({ error: "Fill all required fields before Approve" }, 400);
    return respond({ stage: "ready", draft: { ...draft, forReview: "" } });
  }

  if (action === "return") {
    if (auth === "storyteller" || auth === "host") {
      if (session.stage !== "submitted" && session.stage !== "for-review") {
        return json({ error: "Return to draft only from Submitted" }, 400);
      }
      if (!draft.reviewNotes.trim()) return json({ error: "reviewNotes required to Return" }, 400);
      return respond({ stage: "returned", draft });
    }
    if (auth === "player") {
      if (session.stage !== "ready") return json({ error: "Return for review only from Ready" }, 400);
      if (draft.isFinalDecision) return json({ error: "Storyteller marked this as final" }, 400);
      if (!draft.forReview.trim()) return json({ error: "forReview required to Return" }, 400);
      return respond({ stage: "for-review", draft });
    }
    return json({ error: "Unauthorized" }, 401);
  }

  if (action === "withdraw") {
    if (
      session.stage !== "submitted"
      && session.stage !== "for-review"
      && session.stage !== "ready"
    ) {
      return json({ error: "Withdraw only from Submitted or Ready" }, 400);
    }
    return respond({
      stage: "draft",
      draft: { ...draft, forReview: "", reviewNotes: draft.reviewNotes },
    });
  }

  if (action === "abandon") {
    if (auth !== "player" && auth !== "host" && auth !== "storyteller") {
      return json({ error: "Unauthorized" }, 401);
    }
    return respond({
      stage: "abandoned",
      status: "abandoned",
      deckBroadcastAcked: false,
      draft: { ...draft, reviewLaunchOutcome: draft.launchOutcome ?? draft.reviewLaunchOutcome, launchOutcome: null },
    });
  }

  if (action === "record-roll") {
    if (auth !== "player" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "ready" && session.stage !== "roll" && session.stage !== "outcome") {
      return json({ error: "Record roll only from Ready / pending Launch decision" }, 400);
    }
    let body: { outcome?: unknown } = {};
    try {
      body = (await request.json()) as { outcome?: unknown };
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const outcome = coerceLaunchOutcome(body.outcome);
    if (!outcome) return json({ error: "Invalid launch outcome" }, 400);
    const subject: TableRollSubject = {
      ...session.subject,
      rollId: session.subject.rollId || session.id,
      color: session.subject.color || seatColorForSession(session),
      rollType: session.subject.rollType || "project-launch",
      playerLabel: session.subject.playerLabel || sessionOwnerLabel(session),
      margin: outcome.margin,
      result: outcome.label,
    };
    return respond({
      stage: "outcome",
      status: "open",
      subject,
      finalTotal: outcome.margin,
      draft: {
        ...draft,
        launchOutcome: outcome,
      },
    });
  }

  if (action === "st-reset-roll") {
    if (auth !== "storyteller" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "ready" && session.stage !== "roll" && session.stage !== "outcome") {
      return json({ error: "Reset roll only from Ready / pending Launch decision" }, 400);
    }
    // Clear the roll but keep any prior retryDifficultyBonus (do not increment).
    return respond({
      stage: "ready",
      subject: { ...session.subject, margin: 0, result: undefined },
      finalTotal: null,
      draft: { ...draft, launchOutcome: null },
    });
  }

  if (action === "st-set-outcome") {
    if (auth !== "storyteller" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "ready" && session.stage !== "roll" && session.stage !== "outcome") {
      return json({ error: "Adjust outcome only from Ready / pending Launch decision" }, 400);
    }
    let body: {
      outcome?: unknown;
      difficulty?: number;
      retryDifficultyBonus?: number;
    } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const outcome = coerceLaunchOutcome(body.outcome);
    if (!outcome) return json({ error: "Invalid launch outcome" }, 400);
    const pool = draft.launchOutcome?.pool;
    const nextDraft = { ...draft, launchOutcome: pool ? { ...outcome, pool } : outcome };
    if (typeof body.difficulty === "number" && Number.isFinite(body.difficulty)) {
      nextDraft.difficulty = Math.max(0, Math.floor(body.difficulty));
    }
    if (typeof body.retryDifficultyBonus === "number" && Number.isFinite(body.retryDifficultyBonus)) {
      nextDraft.retryDifficultyBonus = Math.max(0, Math.floor(body.retryDifficultyBonus));
    }
    const subject: TableRollSubject = {
      ...session.subject,
      rollId: session.subject.rollId || session.id,
      color: session.subject.color || seatColorForSession(session),
      rollType: session.subject.rollType || "project-launch",
      playerLabel: session.subject.playerLabel || sessionOwnerLabel(session),
      margin: outcome.margin,
      result: outcome.label,
    };
    return respond({
      stage: "outcome",
      status: "open",
      subject,
      finalTotal: outcome.margin,
      draft: nextDraft,
    });
  }

  if (action === "retry") {
    if (auth !== "player" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "ready" && session.stage !== "roll" && session.stage !== "outcome") {
      return json({ error: "Retry only after a Launch roll" }, 400);
    }
    return respond({
      stage: "ready",
      subject: { ...session.subject, margin: 0, result: undefined },
      finalTotal: null,
      draft: {
        ...draft,
        launchOutcome: null,
        retryDifficultyBonus: Math.max(0, Math.floor(draft.retryDifficultyBonus || 0)) + 1,
      },
    });
  }

  if (action === "confirm") {
    if (auth !== "player" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "ready" && session.stage !== "roll" && session.stage !== "outcome") {
      return json({ error: "Confirm only after a Launch roll" }, 400);
    }
    let body: { resultLabel?: string; margin?: number } = {};
    try {
      body = (await request.json()) as { resultLabel?: string; margin?: number };
    } catch {
      body = {};
    }
    const resultLabel = typeof body.resultLabel === "string" ? body.resultLabel : "";
    const margin = typeof body.margin === "number" && Number.isFinite(body.margin) ? body.margin : 0;
    const subject: TableRollSubject = {
      ...session.subject,
      rollId: session.subject.rollId || session.id,
      color: session.subject.color || seatColorForSession(session),
      rollType: session.subject.rollType || "project-launch",
      playerLabel: session.subject.playerLabel || sessionOwnerLabel(session),
      margin,
      result: resultLabel || session.subject.result,
    };
    const confirmedDraft = {
      ...draft,
      reviewLaunchOutcome: draft.launchOutcome ?? draft.reviewLaunchOutcome,
      launchOutcome: null,
    };
    const chronicle = subject.result === "Win"
      ? await readChronicle(env, DEFAULT_SESSION_CODE) as ChronicleSnapshot | null
      : null;
    // Critical Win with no card-imposed stake skips Stake and becomes lasting ongoing
    // (TTS sheet mirror after Dashboard Broadcast). Win (and Critical Win with requiredStakeMods)
    // goes to Stake, then Companion Launch.
    const critical = /critical/i.test(resultLabel);
    const needsStake = critical && Object.keys(confirmedDraft.requiredStakeMods ?? {}).length > 0;
    const ongoingNow = critical && !needsStake;
    return respond({
      stage: ongoingNow ? "ongoing" : "stake",
      status: "open",
      subject,
      finalTotal: margin,
      ...(ongoingNow ? { deckBroadcastAcked: false } : {}),
      draft: subject.result === "Win" && isCharacterKey(session.charKey)
        ? withAutomaticLaunchStake(confirmedDraft, session.charKey, margin, chronicle?.advantages)
        : confirmedDraft,
    });
  }

  if (action === "launch") {
    if (auth !== "player" && auth !== "host" && auth !== "storyteller" && auth !== "contributor") {
      return json({ error: "Unauthorized" }, 401);
    }
    if (session.stage !== "stake") {
      return json({ error: "Launch only after Stake is complete" }, 400);
    }
    return writeProjectStake(env, sessionId, auth, origin, { launch: true });
  }

  if (action === "complicate") {
    if (auth !== "player" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    if (session.stage !== "ready" && session.stage !== "roll" && session.stage !== "outcome") {
      return json({ error: "Complicate only after a failed Launch roll" }, 400);
    }
    let body: { resultLabel?: string; margin?: number } = {};
    try {
      body = (await request.json()) as { resultLabel?: string; margin?: number };
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const margin = typeof body.margin === "number" && Number.isFinite(body.margin) ? body.margin : 0;
    const resultLabel = typeof body.resultLabel === "string" ? body.resultLabel : "Failure";

    const roomId = randomToken().slice(0, 12);
    const stToken = randomToken();
    const playerToken = randomToken();
    const observerToken = randomToken();
    // Deck engine filters catalog by RollType (`launch`); session kind stays project-launch.
    const target: TableRollSubject = {
      rollId: session.id,
      color: seatColorForSession(session),
      rollType: "launch",
      playerLabel: sessionOwnerLabel(session),
      margin,
      result: resultLabel,
    };
    const stub = env.GameRoom.get(env.GameRoom.idFromName(roomId));
    const init = await stub.fetch(
      new Request(`https://room/parties/game-room/${roomId}/init`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-host-secret": env.HOST_SECRET || "",
        },
        body: JSON.stringify({
          target,
          charKey: session.charKey,
          stToken,
          playerToken,
          observerToken,
          sessionId: session.id,
        }),
      }),
    );
    if (!init.ok) {
      return json({ error: "Failed to start Deck of Complications", detail: await init.text() }, 500);
    }

    // Keep launchOutcome so a pair of tens can promote a repaired margin to Critical Win.
    return respond({
      stage: "complications",
      deckRoomId: roomId,
      playerToken,
      observerToken,
      stToken,
      subject: target,
      status: "open",
      draft,
    });
  }

  if (action === "rush-record-goal" || action === "rush-record-die" || action === "rush-confirm") {
    let body: { rusherKey?: unknown; goal?: unknown; die?: unknown } = {};
    try {
      body = (await request.json()) as { rusherKey?: unknown; goal?: unknown; die?: unknown };
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const rusherKey = typeof body.rusherKey === "string" ? body.rusherKey : "";
    if (!isCharacterKey(rusherKey)) return json({ error: "Rush needs the rolling player." }, 400);
    const ownerRush = rusherKey === session.charKey;
    if (auth === "player" && !ownerRush) return json({ error: "Unauthorized" }, 401);
    if (auth === "contributor" && ownerRush) return json({ error: "Unauthorized" }, 401);
    if (auth !== "player" && auth !== "contributor" && auth !== "host") {
      return json({ error: "Unauthorized" }, 401);
    }
    if (!canActorRush(session, rusherKey) && !(action === "rush-confirm" && draft.rushAttempt?.rusherKey === rusherKey)) {
      return json({ error: "This player cannot Rush that Project." }, 400);
    }
    if (action === "rush-record-goal") {
      if (session.stage !== "ongoing" || session.status !== "open") {
        return json({ error: "Rush only from an ongoing Project." }, 400);
      }
      if (draft.rushAttempt && draft.rushAttempt.confirmed !== true) {
        return json({ error: "A Rush is already in progress." }, 400);
      }
      const goal = coerceRushDieRoll(body.goal);
      if (!goal) return json({ error: "Invalid Goal roll." }, 400);
      const next = recordRushGoal(session, rusherKey, goal);
      return respond({ draft: next.draft });
    }
    if (action === "rush-record-die") {
      if (!draft.rushAttempt?.goal) return json({ error: "Record the Goal roll first." }, 400);
      if (draft.rushAttempt.rusherKey !== rusherKey) return json({ error: "Unauthorized" }, 401);
      if (draft.rushAttempt.die) {
        return json({
          session: publicAuthSession(session, auth),
          ...projectUrls(publicOrigin, session),
        });
      }
      const die = coerceRushDieRoll(body.die);
      if (!die) return json({ error: "Invalid Project Die roll." }, 400);
      const chronicle = await readChronicle(env, DEFAULT_SESSION_CODE).catch(() => null) as ChronicleSnapshot | null;
      const presentDay = resolveRushPresentDay(
        chronicle?.presentDay,
        env.DECK_HELPERS === "true" ? DEBUG_PRESENT_DAY : null,
      );
      if (!presentDay) return json({ error: "The chronicle present day is required to settle a Rush." }, 400);
      const next = recordRushDie(session, die, presentDay);
      return respond({
        draft: next.draft,
        stage: next.stage,
        status: next.status,
        storytellerNotices: next.storytellerNotices,
        pendingBroadcasts: next.pendingBroadcasts,
      });
    }
    if (!draft.rushAttempt?.kind) return json({ error: "Settle the Rush before Confirm." }, 400);
    if (draft.rushAttempt.rusherKey !== rusherKey) return json({ error: "Unauthorized" }, 401);
    if (draft.rushAttempt.confirmed) return json({ error: "This Rush is already confirmed." }, 400);
    const next = confirmRush(session);
    return respond({ draft: next.draft });
  }

  if (action === "delete") {
    const stDelete = auth === "storyteller" || auth === "host";
    if (!stDelete && auth !== "player") return json({ error: "Unauthorized" }, 401);
    if (!stDelete && session.stage !== "draft" && session.stage !== "returned") {
      return json({ error: "Only drafts can be deleted" }, 400);
    }
    const removed = await registry(env).fetch(
      new Request("https://registry/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      }),
    );
    if (!removed.ok) return json({ error: "Failed to delete" }, 500);
    return json({ ok: true });
  }

  if (action === "step-back") {
    if (auth !== "storyteller" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    const result = stepBackStage(session);
    if (result.error) return json({ error: result.error }, 400);
    // Clear optional fields that JSON omit may not delete — patch through registry.
    const patch = { ...result.patch };
    if ("deckRoomId" in patch && patch.deckRoomId === undefined) {
      (patch as { deckRoomId?: string | null }).deckRoomId = "";
    }
    return respond(patch);
  }

  if (action === "replace") {
    if (auth !== "storyteller" && auth !== "host") return json({ error: "Unauthorized" }, 401);
    let body: Partial<SessionRecord> & { draft?: ProjectDraft };
    try {
      body = (await request.json()) as Partial<SessionRecord> & { draft?: ProjectDraft };
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const result = adminReplaceSession(session, body);
    if (result.error) return json({ error: result.error }, 400);
    const { playerToken: _p, observerToken: _o, stToken: _s, createdAt: _c, id: _id, ...rest } = result.session;
    return respond(rest);
  }

  return json({ error: "Unknown action" }, 404);
}

async function createNpcProject(request: Request, env: Env, origin: string): Promise<Response> {
  // Host secret, matching ST token on any open project, or empty-library bootstrap.
  if (!(await authorizeDebugSeed(request, env))) {
    return json({ error: "Unauthorized" }, 401);
  }

  let body: {
    title?: string;
    goal?: string;
    npcOwnerKey?: string;
    npcOwnerLabel?: string;
    draft?: Partial<ProjectDraft>;
    resultLabel?: string;
    margin?: number;
    visibilityByPc?: Record<string, string>;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const label = typeof body.npcOwnerLabel === "string" ? body.npcOwnerLabel.trim() : "";
  if (!title) return json({ error: "Title is required" }, 400);
  if (!label && !body.npcOwnerKey) return json({ error: "NPC owner is required" }, 400);
  const margin = typeof body.margin === "number" && Number.isFinite(body.margin) ? Math.trunc(body.margin) : NaN;
  const resultLabel = typeof body.resultLabel === "string" ? body.resultLabel.trim() : "";
  if (!resultLabel || !Number.isFinite(margin)) {
    return json({ error: "Result and margin are required for NPC projects" }, 400);
  }

  let draft = emptyProjectDraft(title, null);
  if (body.draft) draft = mergeProjectDraft(draft, body.draft as Record<string, unknown>, { scopeResetsDifficulty: false });
  if (typeof body.goal === "string") draft = { ...draft, goal: body.goal };
  draft = {
    ...draft,
    title,
    launchOutcome: {
      dice: [],
      pairedCrit: [],
      poolSize: (draft.launchSkillDots ?? 0) + (draft.launchAdvantageDots ?? 0) + (draft.specialty ? 1 : 0) + effectiveLaunchModifier(draft),
      difficulty: draft.difficulty ?? 0,
      successes: 0,
      tens: 0,
      margin,
      label: resultLabel as ProjectLaunchOutcome["label"],
      hasCriticalPair: resultLabel === "Critical Win",
    },
  };

  const chronicle = await readChronicle(env, DEFAULT_SESSION_CODE) as ChronicleSnapshot | null;
  const presentDay = chronicle?.presentDay ?? null;
  const staging = resolveNpcCreateStage(draft, margin, presentDay);

  const id = randomToken().slice(0, 12);
  const session: SessionRecord = {
    id,
    charKey: NPC_PROJECT_CHAR_KEY,
    ownerKind: "npc",
    npcOwnerKey: typeof body.npcOwnerKey === "string" ? body.npcOwnerKey.trim() || undefined : undefined,
    npcOwnerLabel: label || body.npcOwnerKey || "NPC",
    visibilityByPc: coerceVisibilityMap(body.visibilityByPc ?? emptyVisibilityByPc()),
    kind: "project-launch",
    stage: staging.stage,
    subject: {
      rollId: "",
      color: "",
      rollType: "project-launch",
      playerLabel: label || body.npcOwnerKey || "NPC",
      margin,
      result: resultLabel,
    },
    draft,
    playerToken: randomToken(),
    observerToken: randomToken(),
    stToken: randomToken(),
    status: staging.status,
    finalTotal: staging.finalTotal,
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
  return json({
    sessionId: id,
    ...projectUrls(publicOrigin, session),
    session: publicForRole(normalizeSession(session), "storyteller"),
  });
}

async function removeProjectQueueEffect(
  request: Request,
  env: Env,
  sessionId: string,
  effectId: string,
  origin: string,
): Promise<Response> {
  const raw = await readRegistrySession(env, sessionId);
  if (!raw || raw.kind !== "project-launch") return json({ error: "Unknown project" }, 404);
  const session = normalizeSession(raw);
  const auth = authorizeProject(request, session, env);
  if (auth !== "storyteller" && auth !== "host") return json({ error: "Unauthorized" }, 401);
  const chronicle = await readChronicle(env, DEFAULT_SESSION_CODE) as ChronicleSnapshot | null;
  const result = removeQueuedEffect(session, effectId, chronicle?.presentDay ?? null);
  if (result.error) return json({ error: result.error }, 400);
  const updated = await writeRegistryPatch(env, sessionId, {
    draft: result.session.draft,
    finalizedDeckQueue: result.session.finalizedDeckQueue ?? { roomId: "", queue: [] },
    ...(result.session.finalizedDeckQueue ? {} : { deckBroadcastAcked: undefined }),
  });
  if (!updated) return json({ error: "Failed to update" }, 500);
  // Clear empty queue
  if (!result.session.finalizedDeckQueue) {
    await writeRegistryPatch(env, sessionId, {
      finalizedDeckQueue: undefined,
      deckBroadcastAcked: undefined,
    } as Partial<SessionRecord>);
  }
  const fresh = await readRegistrySession(env, sessionId);
  return json({
    session: publicAuthSession(normalizeSession(fresh ?? result.session), auth),
    ...projectUrls(env.PUBLIC_ORIGIN || origin, fresh ?? result.session),
  });
}

function coerceRushDieRoll(raw: unknown): RushDieRoll | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!Array.isArray(row.dice) || !Array.isArray(row.pairedCrit)) return null;
  const dice: RushDieRoll["dice"] = [];
  for (const die of row.dice) {
    if (!die || typeof die !== "object") return null;
    const value = (die as { value?: unknown }).value;
    const face = (die as { face?: unknown }).face;
    if (typeof value !== "number" || (face !== "blank" && face !== "success" && face !== "crit")) return null;
    dice.push({ value, face });
  }
  if (dice.length !== row.dice.length) return null;
  const pairedCrit = row.pairedCrit.map((flag) => flag === true);
  if (pairedCrit.length !== dice.length) return null;
  if (typeof row.poolSize !== "number" || typeof row.successes !== "number" || typeof row.tens !== "number") {
    return null;
  }
  return {
    dice,
    pairedCrit,
    poolSize: Math.max(0, Math.floor(row.poolSize)),
    successes: Math.max(0, Math.floor(row.successes)),
    tens: Math.max(0, Math.floor(row.tens)),
  };
}
