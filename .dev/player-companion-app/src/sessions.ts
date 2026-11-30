import type { CharacterKey, CompanionUser } from "./identity";
import { sortLibraryForPlayer, type ProjectDraft, type SessionStage } from "../worker/sessions";

export type { ProjectDraft, SessionStage };

export type LibrarySession = {
  id: string;
  charKey: CharacterKey;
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
  status: "open" | "finished";
  finalTotal: number | null;
  join: { role: "player" | "observer" | "storyteller"; token: string };
};

export async function fetchLibrary(asKey: CompanionUser): Promise<LibrarySession[]> {
  const response = await fetch(`/api/sessions?as=${encodeURIComponent(asKey)}`);
  if (!response.ok) throw new Error("Could not load games.");
  const body = (await response.json()) as { sessions?: LibrarySession[] };
  const list = body.sessions ?? [];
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

/** Project-launch rows in goal do not flash the token (R8 / U7). */
export function libraryRowNeedsPlayerAction(row: LibrarySession): boolean {
  if (row.status !== "open") return false;
  if (row.kind === "project-launch") {
    return row.stage === "open" || row.stage === "roll" || row.stage === "outcome";
  }
  return Boolean(row.deckRoomId);
}

export function projectHref(
  row: LibrarySession,
  user: CompanionUser,
  session: string | null,
): string {
  const qs = new URLSearchParams();
  qs.set("role", row.join.role);
  qs.set("token", row.join.token);
  qs.set("user", user);
  if (session) qs.set("session", session);
  if (row.kind === "project-launch") {
    return `/project/${row.id}?${qs.toString()}`;
  }
  return `/g/${row.deckRoomId}?${qs.toString()}`;
}

export async function createProjectLaunch(charKey: CharacterKey, goal: string): Promise<LibrarySession> {
  const response = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ charKey, goal }),
  });
  const body = (await response.json()) as { session?: LibrarySession; error?: string };
  if (!response.ok || !body.session) {
    throw new Error(body.error || "Could not start the project.");
  }
  return body.session;
}

export async function fetchProjectSession(
  sessionId: string,
  role: string,
  token: string,
): Promise<LibrarySession> {
  const qs = new URLSearchParams({ role, token });
  const response = await fetch(`/api/projects/${encodeURIComponent(sessionId)}?${qs}`);
  const body = (await response.json()) as { session?: LibrarySession; error?: string };
  if (!response.ok || !body.session) {
    throw new Error(body.error || "Could not load the project.");
  }
  return body.session;
}

export async function patchProjectSession(
  sessionId: string,
  role: string,
  token: string,
  patch: Record<string, unknown>,
): Promise<LibrarySession> {
  const qs = new URLSearchParams({ role, token });
  const response = await fetch(`/api/projects/${encodeURIComponent(sessionId)}?${qs}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "x-project-token": token,
      "x-project-role": role,
    },
    body: JSON.stringify(patch),
  });
  const body = (await response.json()) as { session?: LibrarySession; error?: string };
  if (!response.ok || !body.session) {
    throw new Error(body.error || "Could not save.");
  }
  return body.session;
}

export async function openRollProject(
  sessionId: string,
  role: string,
  token: string,
): Promise<LibrarySession> {
  const qs = new URLSearchParams({ role, token });
  const response = await fetch(`/api/projects/${encodeURIComponent(sessionId)}/open-roll?${qs}`, {
    method: "POST",
    headers: {
      "x-project-token": token,
      "x-project-role": role,
    },
  });
  const body = (await response.json()) as { session?: LibrarySession; error?: string };
  if (!response.ok || !body.session) {
    throw new Error(body.error || "Could not open the roll.");
  }
  return body.session;
}

export { projectLabel, r20Complete, emptyProjectDraft } from "../worker/sessions";
