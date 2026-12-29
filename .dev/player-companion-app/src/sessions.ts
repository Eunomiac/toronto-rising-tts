import { isStoryteller, type CharacterKey, type CompanionUser } from "./identity";
import {
  approveComplete,
  baseRequiredStake,
  compareProjectDates,
  endDateFrom,
  emptyProjectDraft,
  isCompletedProject,
  isProjectContributor,
  isProjectDue,
  normalizeSession,
  ongoingProgressFilled,
  remainingProjectDie,
  projectDashboardTitle,
  projectLabel,
  projectSection,
  requiredStake,
  sortLibraryForPlayer,
  stakeNeedsAttention,
  stakeRequirementsMet,
  sumStake,
  sourcePaid,
  V5_SKILLS,
  type ProjectDraft,
  type ProjectSection,
  type ProjectStakeRow,
  type ProjectVisibilityMap,
  type SessionStage,
  type StorytellerNotice,
} from "../worker/sessions";

export type {
  ProjectDraft,
  ProjectSection,
  ProjectStakeRow,
  ProjectVisibilityMap,
  SessionStage,
  StorytellerNotice,
};

export {
  baseRequiredStake,
  isProjectContributor,
  requiredStake,
  stakeNeedsAttention,
  stakeRequirementsMet,
  sumStake,
  sourcePaid,
};

export type LibrarySession = {
  broadcastType?: import("../worker/sessions").BroadcastType;
  id: string;
  charKey: CharacterKey | "npc";
  kind: "table-roll" | "project-launch";
  stage: SessionStage;
  subject: {
    rollId: string;
    color: string;
    rollType: string;
    playerLabel: string;
    margin: number;
    result?: string;
  };
  deckRoomId?: string;
  draft?: ProjectDraft;
  status: "open" | "finished" | "abandoned";
  finalTotal: number | null;
  createdAt?: number;
  stageEnteredAt?: number;
  join: { role: "player" | "observer" | "storyteller"; token: string };
  storytellerNotices?: StorytellerNotice[];
  ownerKind?: "pc" | "npc";
  npcOwnerKey?: string;
  npcOwnerLabel?: string;
  visibilityByPc?: ProjectVisibilityMap;
  partialPresentation?: import("../worker/npcPartialPresentation").NpcPartialPresentation;
  partialPlayerUi?: import("../worker/npcPartialPresentation").NpcPartialPlayerUi;
  finalizedDeckQueue?: import("../worker/sessions").SessionRecord["finalizedDeckQueue"];
};

export async function deleteStorytellerNotice(projectId: string, token: string, noticeId: string): Promise<void> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/notices/${encodeURIComponent(noticeId)}`, {
    method: "DELETE",
    headers: { "x-project-role": "storyteller", "x-project-token": token },
  });
  if (!response.ok) throw new Error("Could not delete the notice.");
}

export async function fetchLibrary(asKey: CompanionUser): Promise<LibrarySession[]> {
  const response = await fetch(`/api/sessions?as=${encodeURIComponent(asKey)}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the project dashboard.");
  const body = (await response.json()) as { sessions?: LibrarySession[] };
  const list = (body.sessions ?? []).map((row) => {
    if (row.kind !== "project-launch") return row;
    const normalized = normalizeSession(row as never);
    return {
      ...row,
      stage: normalized.stage,
      draft: normalized.draft,
      status: normalized.status,
      createdAt: normalized.createdAt,
      stageEnteredAt: normalized.stageEnteredAt ?? normalized.createdAt,
    };
  });
  if (asKey === "storyteller") return list;
  return sortLibraryForPlayer(list, asKey);
}

export function waitingOnPlayer(state: { mode?: string; ended?: boolean } | null): boolean {
  return state?.ended !== true && state?.mode === "stop";
}

export async function roomNeedsPlayer(roomId: string): Promise<boolean> {
  const response = await fetch(`/parties/game-room/${encodeURIComponent(roomId)}/state`);
  if (!response.ok) return false;
  const body = (await response.json()) as { mode?: string; ended?: boolean };
  return waitingOnPlayer(body);
}

/**
 * Whether this library row should flash the map Project Dashboard token for `viewer`.
 * Must match Project Dashboard card attention for that viewer (plus live unfinished decks).
 */
export function libraryRowNeedsPlayerAction(
  row: LibrarySession,
  viewer: CompanionUser,
): boolean {
  if (row.status !== "open") return false;
  if (row.kind === "project-launch") {
    const stage = row.stage;
    const storyteller = isStoryteller(viewer);
    // Submitted / For Review: Storyteller turn — same as card attention.
    if (stage === "submitted" || stage === "for-review") {
      return storyteller;
    }
    // Returned drafts: owning player only.
    if (stage === "returned") {
      return !storyteller && row.charKey === viewer;
    }
    // Ready / Launch / outcome: player turn — never Storyteller.
    if (stage === "ready" || stage === "roll" || stage === "outcome") {
      return !storyteller;
    }
    if (stage === "complications-failed") {
      return !storyteller;
    }
    if (stage === "stake" || stage === "storyteller-finish") {
      return stakeNeedsAttention(row, viewer);
    }
    // Open Complications decks are player-owned — never Storyteller-actionable.
    if (stage === "complications" && row.deckRoomId) {
      return !storyteller && row.charKey === viewer;
    }
    return false;
  }
  // Table-roll / standalone decks: flash for the owning player only (not Storyteller).
  if (!row.deckRoomId) return false;
  return !isStoryteller(viewer) && row.charKey === viewer;
}

export function deckHref(row: LibrarySession, user: CompanionUser): string {
  const qs = new URLSearchParams();
  qs.set("role", row.join.role);
  qs.set("token", row.join.token);
  qs.set("user", user);
  // Project / table-roll library id — not chronicle `session=` (always tts-tr).
  qs.set("project", row.id);
  return `/g/${row.deckRoomId}?${qs.toString()}`;
}

export function hubHref(user: CompanionUser, extra?: Record<string, string>): string {
  const qs = new URLSearchParams();
  qs.set("user", user);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) qs.set(key, value);
  }
  return `/projects?${qs.toString()}`;
}

const WORKER_DOWN_HINT =
  "Companion API worker is not running on port 8789. From .dev/player-companion-app run: npm run dev:worker";

async function readApiJson<T extends { error?: string }>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text.trim()) {
    throw new Error(
      response.status === 502 || response.status === 503 || response.status === 504
        ? WORKER_DOWN_HINT
        : `Empty response from the API (HTTP ${response.status}).`,
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      response.status >= 500
        ? WORKER_DOWN_HINT
        : `The API returned a non-JSON response (HTTP ${response.status}).`,
    );
  }
}

async function projectJson(
  path: string,
  init: RequestInit & { role: string; token: string },
): Promise<LibrarySession> {
  const qs = new URLSearchParams({ role: init.role, token: init.token });
  const response = await fetch(`${path}?${qs}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-project-token": init.token,
      "x-project-role": init.role,
      ...(init.headers ?? {}),
    },
  });
  const body = await readApiJson<{ session?: LibrarySession; error?: string; ok?: boolean }>(response);
  if (path.endsWith("/delete") || init.method === "DELETE") {
    if (!response.ok) throw new Error(body.error || "Could not delete.");
    return body.session as LibrarySession;
  }
  if (!response.ok || !body.session) {
    throw new Error(body.error || "Could not update the project.");
  }
  return body.session;
}

export async function createProject(charKey: CharacterKey, title: string): Promise<LibrarySession> {
  const response = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ charKey, title }),
  });
  const body = await readApiJson<{ session?: LibrarySession; error?: string }>(response);
  if (!response.ok || !body.session) {
    throw new Error(body.error || "Could not start the project.");
  }
  return body.session;
}

export async function fetchProject(
  sessionId: string,
  role: string,
  token: string,
): Promise<LibrarySession> {
  return projectJson(`/api/projects/${encodeURIComponent(sessionId)}`, {
    method: "GET",
    role,
    token,
  });
}

export async function patchProject(
  sessionId: string,
  role: string,
  token: string,
  patch: Record<string, unknown>,
): Promise<LibrarySession> {
  return projectJson(`/api/projects/${encodeURIComponent(sessionId)}`, {
    method: "PATCH",
    role,
    token,
    body: JSON.stringify(patch),
  });
}

export type ProjectActionName =
  | "submit"
  | "approve"
  | "return"
  | "withdraw"
  | "abandon"
  | "delete"
  | "confirm"
  | "retry"
  | "complicate"
  | "launch"
  | "record-roll"
  | "st-reset-roll"
  | "st-set-outcome"
  | "step-back"
  | "replace"
  | "rush-record-goal"
  | "rush-record-die"
  | "rush-confirm";

export async function projectAction(
  sessionId: string,
  role: string,
  token: string,
  action: ProjectActionName,
  body: Record<string, unknown> = {},
): Promise<LibrarySession | null> {
  if (action === "delete") {
    await projectJson(`/api/projects/${encodeURIComponent(sessionId)}/delete`, {
      method: "POST",
      role,
      token,
      body: "{}",
    });
    return null;
  }
  return projectJson(`/api/projects/${encodeURIComponent(sessionId)}/${action}`, {
    method: "POST",
    role,
    token,
    body: JSON.stringify(body),
  });
}

export async function createNpcProject(
  token: string,
  payload: Record<string, unknown>,
): Promise<LibrarySession> {
  // Empty library bootstrap (and overview with no ?token=) still need a non-blank claim token.
  const authToken = token.trim() || "storyteller";
  const qs = new URLSearchParams({ role: "storyteller", token: authToken });
  const response = await fetch(`/api/projects/npc?${qs}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-project-token": authToken,
      "x-project-role": "storyteller",
    },
    body: JSON.stringify(payload),
  });
  const body = await readApiJson<{ session?: LibrarySession; error?: string }>(response);
  if (!response.ok || !body.session) {
    throw new Error(body.error || "Could not create the NPC project.");
  }
  return body.session;
}

export async function removeProjectQueueEffect(
  sessionId: string,
  token: string,
  effectId: string,
): Promise<LibrarySession> {
  return projectJson(
    `/api/projects/${encodeURIComponent(sessionId)}/queue/${encodeURIComponent(effectId)}`,
    { method: "DELETE", role: "storyteller", token },
  );
}

/** Wipe every project-launch session and load the Storyteller debug fixture matrix. */
export async function seedDebugProjects(token: string): Promise<{
  count: number;
  stToken: string;
  sessions: LibrarySession[];
}> {
  const authToken = token.trim() || "debug-seed";
  const qs = new URLSearchParams({ role: "storyteller", token: authToken });
  const response = await fetch(`/api/projects/debug-seed?${qs}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-project-token": authToken,
      "x-project-role": "storyteller",
    },
    body: "{}",
  });
  const body = await readApiJson<{
    ok?: boolean;
    count?: number;
    stToken?: string;
    sessions?: LibrarySession[];
    error?: string;
  }>(response);
  if (!response.ok || !body.ok || !body.stToken) {
    throw new Error(body.error || "Could not load debug projects.");
  }
  return {
    count: body.count ?? body.sessions?.length ?? 0,
    stToken: body.stToken,
    sessions: body.sessions ?? [],
  };
}

export {
  approveComplete,
  compareProjectDates,
  emptyProjectDraft,
  endDateFrom,
  isCompletedProject,
  isProjectDue,
  ongoingProgressFilled,
  remainingProjectDie,
  projectDashboardTitle,
  projectLabel,
  projectSection,
  V5_SKILLS,
};
