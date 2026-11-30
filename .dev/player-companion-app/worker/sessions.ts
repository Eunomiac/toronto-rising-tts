export const CHARACTER_KEYS = [
  "aishe",
  "blackCaesar",
  "fomorach",
  "lordLucien",
  "rashid",
] as const;

export type CharacterKey = (typeof CHARACTER_KEYS)[number];

export type TableRollSubject = {
  rollId: string;
  color: string;
  rollType: string;
  playerLabel: string;
  margin: number;
  result?: string;
};

/** Present-day style date on a project draft (R20). */
export type ProjectDate = {
  year: number;
  month: number;
  day: number;
};

/** Project Launch draft fields (U7). Later stages add dice/result in U8–U9. */
export type ProjectDraft = {
  goal: string;
  title: string;
  increment: string;
  scope: number | null;
  startDate: ProjectDate | null;
  launchSkill: string;
  launchAdvantage: string;
  difficulty: number | null;
  contributors: number;
};

export type SessionStage =
  | "goal"
  | "open"
  | "roll"
  | "outcome"
  | "storyteller-finish"
  | "complications"
  | "collected-pending";

export type SessionRecord = {
  id: string;
  charKey: CharacterKey;
  kind: "table-roll" | "project-launch";
  stage: SessionStage;
  /** Table-roll subject; for project-launch, a display stub (playerLabel) until Lock & Begin. */
  subject: TableRollSubject;
  deckRoomId?: string;
  draft?: ProjectDraft;
  playerToken: string;
  observerToken: string;
  stToken: string;
  status: "open" | "finished";
  finalTotal: number | null;
  createdAt: number;
};

export type LibraryViewer = CharacterKey | "storyteller";

export type PublicSession = {
  id: string;
  charKey: CharacterKey;
  kind: SessionRecord["kind"];
  stage: SessionStage;
  subject: TableRollSubject;
  deckRoomId?: string;
  draft?: ProjectDraft;
  status: "open" | "finished";
  finalTotal: number | null;
  join: { role: "player" | "observer" | "storyteller"; token: string };
};

export function isCharacterKey(value: string): value is CharacterKey {
  return (CHARACTER_KEYS as readonly string[]).includes(value);
}

export function emptyProjectDraft(goal = ""): ProjectDraft {
  return {
    goal,
    title: "",
    increment: "",
    scope: null,
    startDate: null,
    launchSkill: "",
    launchAdvantage: "",
    difficulty: null,
    contributors: 1,
  };
}

export function projectLabel(session: Pick<SessionRecord, "draft" | "subject" | "kind">): string {
  if (session.kind !== "project-launch") return session.subject.playerLabel;
  const title = session.draft?.title?.trim();
  if (title) return title;
  const goal = session.draft?.goal?.trim();
  if (goal) return goal;
  return "New project";
}

/** R20 fields required before Open Roll lights. */
export function r20Complete(draft: ProjectDraft | undefined): boolean {
  if (!draft) return false;
  if (!draft.goal.trim() || !draft.title.trim()) return false;
  if (!draft.increment.trim()) return false;
  if (draft.scope === null || !Number.isFinite(draft.scope)) return false;
  if (!draft.startDate) return false;
  if (!draft.launchSkill.trim()) return false;
  // Advantage may be empty string (none) — still "filled" once chosen as intentional blank? Spec says eight fields including launch advantage. Empty string means unset until ST picks; allow empty advantage as valid (no advantage).
  if (draft.difficulty === null || !Number.isFinite(draft.difficulty)) return false;
  if (!Number.isFinite(draft.contributors) || draft.contributors < 1) return false;
  return true;
}

export function addSession(list: readonly SessionRecord[], session: SessionRecord): SessionRecord[] {
  return [...list, session];
}

export function updateSession(
  list: readonly SessionRecord[],
  sessionId: string,
  patch: Partial<SessionRecord>,
): SessionRecord[] {
  return list.map((session) =>
    session.id === sessionId ? { ...session, ...patch, id: session.id } : session,
  );
}

export function finishSession(
  list: readonly SessionRecord[],
  sessionId: string,
  finalTotal: number | null,
): SessionRecord[] {
  return list.map((session) =>
    session.id === sessionId
      ? { ...session, status: "finished", finalTotal }
      : session,
  );
}

export function removeSession(list: readonly SessionRecord[], sessionId: string): SessionRecord[] {
  return list.filter((session) => session.id !== sessionId);
}

/**
 * Owner sees open and finished games. Other characters see others' open games as observers.
 * Storyteller sees every session and joins with the storyteller token (library / ST board).
 */
export function publicSessions(list: readonly SessionRecord[], asKey: LibraryViewer): PublicSession[] {
  if (asKey === "storyteller") {
    return list.map((session) => toPublic(session, "storyteller", session.stToken));
  }
  return list.flatMap((session) => {
    const own = session.charKey === asKey;
    if (!own && session.status !== "open") return [];
    // Watchers only see table-roll decks in progress, not project drafts.
    if (!own && session.kind === "project-launch") return [];
    return [toPublic(
      session,
      own ? "player" : "observer",
      own ? session.playerToken : session.observerToken,
    )];
  });
}

function toPublic(
  session: SessionRecord,
  role: "player" | "observer" | "storyteller",
  token: string,
): PublicSession {
  return {
    id: session.id,
    charKey: session.charKey,
    kind: session.kind,
    stage: session.stage,
    subject: session.subject,
    ...(session.deckRoomId ? { deckRoomId: session.deckRoomId } : {}),
    ...(session.draft ? { draft: session.draft } : {}),
    status: session.status,
    finalTotal: session.finalTotal,
    join: { role, token },
  };
}

/** Shape a single project (or deck) row for an authenticated join role. */
export function publicForRole(
  session: SessionRecord,
  role: "player" | "observer" | "storyteller",
): PublicSession {
  const token = role === "storyteller"
    ? session.stToken
    : role === "player"
      ? session.playerToken
      : session.observerToken;
  return toPublic(session, role, token);
}

export function finishedSessions(list: readonly SessionRecord[]) {
  return list
    .filter((session) => session.status === "finished")
    .map((session) => ({
      sessionId: session.id,
      roomId: session.deckRoomId ?? session.id,
      charKey: session.charKey,
      kind: session.kind,
      subject: session.subject,
      finalTotal: session.finalTotal,
    }));
}

/** Library sort for a PC: own projects, own decks, then watching. */
export function sortLibraryForPlayer(
  list: readonly PublicSession[],
  asKey: CharacterKey,
): PublicSession[] {
  const ownProjects = list.filter((row) => row.charKey === asKey && row.kind === "project-launch");
  const ownDecks = list.filter((row) => row.charKey === asKey && row.kind === "table-roll");
  const watching = list.filter((row) => row.charKey !== asKey);
  return [...ownProjects, ...ownDecks, ...watching];
}
