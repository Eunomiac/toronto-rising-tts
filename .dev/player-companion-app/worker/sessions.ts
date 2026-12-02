/**
 * Hard-coded chronicle pin + snapshot bucket for the live Toronto Rising table.
 * Companion and Dashboard always use this; `?session=` is not part of the product URL.
 */
export const DEFAULT_SESSION_CODE = "tts-tr";

export const CHARACTER_KEYS = [
  "aishe",
  "blackCaesar",
  "fomorach",
  "lordLucien",
  "rashid",
] as const;

export type CharacterKey = (typeof CHARACTER_KEYS)[number];

/** TTS seat color name per PC — used when opening an embedded Deck of Complications. */
export const CHARACTER_SEAT_COLOR: Record<CharacterKey, string> = {
  lordLucien: "Red",
  rashid: "Orange",
  aishe: "Pink",
  fomorach: "Brown",
  blackCaesar: "Purple",
};

export const CHARACTER_LABEL: Record<CharacterKey, string> = {
  lordLucien: "Lord Lucien",
  rashid: "Rashid",
  aishe: "Aishe",
  fomorach: "Fomórach",
  blackCaesar: "Black Caesar",
};

export type TableRollSubject = {
  rollId: string;
  color: string;
  rollType: string;
  playerLabel: string;
  margin: number;
  result?: string;
};

export type ProjectDate = {
  year: number;
  month: number;
  day: number;
};

export type IncrementUnit =
  | "days"
  | "weeks"
  | "fortnights"
  | "months"
  | "seasons"
  | "years"
  | "decades";

/** Full project fields (From Project Start to Roll). */
export type ProjectDraft = {
  title: string;
  notes: string;
  goal: string;
  proposedStake: string;
  proposedTraits: string;
  proposedRewards: string;
  launchNotes: string;
  incrementUnit: IncrementUnit | "";
  incrementNum: number;
  startDate: ProjectDate | null;
  projectDie: number;
  projectDieModifier: number;
  scope: number | null;
  difficulty: number | null;
  launchSkill: string;
  specialty: boolean;
  launchAdvantage: string;
  launchModifier: number;
  pcContributors: CharacterKey[];
  otherContributors: string[];
  rewards: string;
  reviewNotes: string;
  isFinalDecision: boolean;
  forReview: string;
  retryDifficultyBonus: number;
};

export type SessionStage =
  | "draft"
  | "returned"
  | "submitted"
  | "for-review"
  | "ready"
  | "roll"
  | "outcome"
  | "storyteller-finish"
  | "complications"
  | "collected-pending"
  | "abandoned"
  /** Legacy U7 — normalized on read. */
  | "goal"
  | "open";

export type SessionRecord = {
  id: string;
  charKey: CharacterKey;
  kind: "table-roll" | "project-launch";
  stage: SessionStage;
  subject: TableRollSubject;
  deckRoomId?: string;
  draft?: ProjectDraft;
  playerToken: string;
  observerToken: string;
  stToken: string;
  status: "open" | "finished" | "abandoned";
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
  status: SessionRecord["status"];
  finalTotal: number | null;
  join: { role: "player" | "observer" | "storyteller"; token: string };
};

export const PROJECT_DASHBOARD_TITLES: Record<CharacterKey, string> = {
  lordLucien: "Lucien's Levers",
  aishe: "Aishe's Ambitions",
  fomorach: "Fomórach's Fixations",
  blackCaesar: "Caesar's Conspiracies",
  rashid: "Rashid's Resolutions",
};

/** V5 skills for Launch dropdown (plan default: full list). */
export const V5_SKILLS = [
  "athletics",
  "brawl",
  "craft",
  "drive",
  "firearms",
  "larceny",
  "melee",
  "stealth",
  "survival",
  "animalKen",
  "etiquette",
  "insight",
  "intimidation",
  "leadership",
  "performance",
  "persuasion",
  "streetwise",
  "subterfuge",
  "academics",
  "awareness",
  "finance",
  "investigation",
  "medicine",
  "occult",
  "politics",
  "science",
  "technology",
] as const;

export function isCharacterKey(value: string): value is CharacterKey {
  return (CHARACTER_KEYS as readonly string[]).includes(value);
}

export function projectDashboardTitle(charKey: CharacterKey): string {
  return PROJECT_DASHBOARD_TITLES[charKey] ?? charKey;
}

export function emptyProjectDraft(title = "", owner?: CharacterKey): ProjectDraft {
  return {
    title,
    notes: "",
    goal: "",
    proposedStake: "",
    proposedTraits: "",
    proposedRewards: "",
    launchNotes: "",
    incrementUnit: "",
    incrementNum: 1,
    startDate: null,
    projectDie: 10,
    projectDieModifier: 0,
    scope: null,
    difficulty: null,
    launchSkill: "",
    specialty: false,
    launchAdvantage: "",
    launchModifier: 0,
    pcContributors: owner ? [owner] : [],
    otherContributors: [],
    rewards: "",
    reviewNotes: "",
    isFinalDecision: false,
    forReview: "",
    retryDifficultyBonus: 0,
  };
}

/** Map legacy U7 stages onto the new hub stages. */
export function normalizeProjectStage(stage: SessionStage): SessionStage {
  if (stage === "goal") return "draft";
  if (stage === "open") return "ready";
  return stage;
}

export function normalizeSession(session: SessionRecord): SessionRecord {
  if (session.kind !== "project-launch") return session;
  const stage = normalizeProjectStage(session.stage);
  const draft = coerceDraft(session.draft, session.charKey);
  return stage === session.stage && draft === session.draft
    ? session
    : { ...session, stage, draft };
}

function coerceDraft(raw: ProjectDraft | undefined, owner: CharacterKey): ProjectDraft {
  const base = emptyProjectDraft("", owner);
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    title: typeof raw.title === "string" ? raw.title : "",
    notes: typeof raw.notes === "string" ? raw.notes : "",
    goal: typeof raw.goal === "string" ? raw.goal : "",
    proposedStake: typeof raw.proposedStake === "string" ? raw.proposedStake : "",
    proposedTraits: typeof raw.proposedTraits === "string" ? raw.proposedTraits : "",
    proposedRewards: typeof raw.proposedRewards === "string" ? raw.proposedRewards : "",
    launchNotes: typeof raw.launchNotes === "string" ? raw.launchNotes : "",
    incrementUnit: (raw.incrementUnit as IncrementUnit | "") || "",
    incrementNum: Number.isFinite(raw.incrementNum) ? raw.incrementNum : 1,
    startDate: raw.startDate ?? null,
    projectDie: Number.isFinite(raw.projectDie) ? raw.projectDie : 10,
    projectDieModifier: Number.isFinite(raw.projectDieModifier) ? raw.projectDieModifier : 0,
    scope: raw.scope ?? null,
    difficulty: raw.difficulty ?? null,
    launchSkill: typeof raw.launchSkill === "string" ? raw.launchSkill : "",
    specialty: Boolean(raw.specialty),
    launchAdvantage: typeof raw.launchAdvantage === "string" ? raw.launchAdvantage : "",
    launchModifier: Number.isFinite(raw.launchModifier) ? raw.launchModifier : 0,
    pcContributors: Array.isArray(raw.pcContributors) && raw.pcContributors.length > 0
      ? raw.pcContributors.filter(isCharacterKey)
      : [owner],
    otherContributors: Array.isArray(raw.otherContributors) ? raw.otherContributors.map(String) : [],
    rewards: typeof raw.rewards === "string" ? raw.rewards : "",
    reviewNotes: typeof raw.reviewNotes === "string" ? raw.reviewNotes : "",
    isFinalDecision: Boolean(raw.isFinalDecision),
    forReview: typeof raw.forReview === "string" ? raw.forReview : "",
    retryDifficultyBonus: Number.isFinite(raw.retryDifficultyBonus) ? raw.retryDifficultyBonus : 0,
    // Drop legacy-only keys by not spreading them into return beyond known fields.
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

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addCalendarMonths(date: ProjectDate, months: number): ProjectDate {
  const total = date.month - 1 + months;
  const year = date.year + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12 + 1;
  const day = Math.min(date.day, daysInMonth(year, month));
  return { year, month, day };
}

function addCalendarDays(date: ProjectDate, days: number): ProjectDate {
  const utc = Date.UTC(date.year, date.month - 1, date.day + days);
  const d = new Date(utc);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** Blocks of incrementNum × incrementUnit added (projectDie + projectDieModifier) times to startDate. */
export function endDateFrom(draft: Pick<
  ProjectDraft,
  "startDate" | "incrementUnit" | "incrementNum" | "projectDie" | "projectDieModifier"
>): ProjectDate | null {
  if (!draft.startDate || !draft.incrementUnit) return null;
  const blocks = draft.projectDie + draft.projectDieModifier;
  if (!Number.isFinite(blocks)) return null;
  const n = Math.max(1, Math.floor(draft.incrementNum) || 1);
  let date = { ...draft.startDate };
  const steps = blocks;
  if (steps === 0) return date;
  const applyOne = (current: ProjectDate): ProjectDate => {
    switch (draft.incrementUnit) {
      case "days":
        return addCalendarDays(current, n);
      case "weeks":
        return addCalendarDays(current, 7 * n);
      case "fortnights":
        return addCalendarDays(current, 14 * n);
      case "months":
        return addCalendarMonths(current, n);
      case "seasons":
        return addCalendarMonths(current, 3 * n);
      case "years":
        return addCalendarMonths(current, 12 * n);
      case "decades":
        return addCalendarMonths(current, 120 * n);
      default:
        return current;
    }
  };
  if (steps > 0) {
    for (let i = 0; i < steps; i += 1) date = applyOne(date);
  } else {
    // Negative effective die: walk backward by inverting one-block steps approximately via days/months.
    for (let i = 0; i > steps; i -= 1) {
      switch (draft.incrementUnit) {
        case "days":
          date = addCalendarDays(date, -n);
          break;
        case "weeks":
          date = addCalendarDays(date, -7 * n);
          break;
        case "fortnights":
          date = addCalendarDays(date, -14 * n);
          break;
        case "months":
          date = addCalendarMonths(date, -n);
          break;
        case "seasons":
          date = addCalendarMonths(date, -3 * n);
          break;
        case "years":
          date = addCalendarMonths(date, -12 * n);
          break;
        case "decades":
          date = addCalendarMonths(date, -120 * n);
          break;
        default:
          break;
      }
    }
  }
  return date;
}

/** Fields required before Storyteller Approve. */
export function approveComplete(draft: ProjectDraft | undefined): boolean {
  if (!draft) return false;
  if (!draft.title.trim() || !draft.goal.trim()) return false;
  if (!draft.incrementUnit || !Number.isFinite(draft.incrementNum) || draft.incrementNum < 1) {
    return false;
  }
  if (!draft.startDate) return false;
  if (draft.scope === null || !Number.isFinite(draft.scope)) return false;
  if (draft.difficulty === null || !Number.isFinite(draft.difficulty)) return false;
  if (!draft.launchSkill.trim()) return false;
  if (!draft.launchAdvantage.trim()) return false;
  if (!draft.rewards.trim()) return false;
  if (!Array.isArray(draft.pcContributors) || draft.pcContributors.length < 1) return false;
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

export function publicSessions(list: readonly SessionRecord[], asKey: LibraryViewer): PublicSession[] {
  const normalized = list.map(normalizeSession);
  if (asKey === "storyteller") {
    return normalized.map((session) => toPublic(session, "storyteller", session.stToken));
  }
  return normalized.flatMap((session) => {
    const own = session.charKey === asKey;
    if (session.status === "abandoned" && !own) return [];
    if (!own && session.status !== "open") return [];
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
  const normalized = normalizeSession(session);
  return {
    id: normalized.id,
    charKey: normalized.charKey,
    kind: normalized.kind,
    stage: normalized.stage,
    subject: normalized.subject,
    ...(normalized.deckRoomId ? { deckRoomId: normalized.deckRoomId } : {}),
    ...(normalized.draft ? { draft: normalized.draft } : {}),
    status: normalized.status,
    finalTotal: normalized.finalTotal,
    join: { role, token },
  };
}

export function publicForRole(
  session: SessionRecord,
  role: "player" | "observer" | "storyteller",
): PublicSession {
  const normalized = normalizeSession(session);
  const token = role === "storyteller"
    ? normalized.stToken
    : role === "player"
      ? normalized.playerToken
      : normalized.observerToken;
  return toPublic(normalized, role, token);
}

export function finishedSessions(list: readonly SessionRecord[]) {
  return list
    .filter((session) => session.status === "finished" && session.kind === "table-roll")
    .map((session) => ({
      sessionId: session.id,
      roomId: session.deckRoomId ?? session.id,
      charKey: session.charKey,
      kind: session.kind,
      subject: session.subject,
      finalTotal: session.finalTotal,
    }));
}

export function sortLibraryForPlayer(
  list: readonly PublicSession[],
  asKey: CharacterKey,
): PublicSession[] {
  const ownProjects = list.filter((row) => row.charKey === asKey && row.kind === "project-launch");
  const ownDecks = list.filter((row) => row.charKey === asKey && row.kind === "table-roll");
  const watching = list.filter((row) => row.charKey !== asKey);
  return [...ownProjects, ...ownDecks, ...watching];
}

export type ProjectSection = "draft" | "submitted" | "ready" | "abandoned";

export function projectSection(session: PublicSession | SessionRecord): ProjectSection | null {
  if (session.kind !== "project-launch") return null;
  if (session.status === "finished") return null;
  if (session.status === "abandoned" || session.stage === "abandoned") return "abandoned";
  const stage = normalizeProjectStage(session.stage);
  if (stage === "draft" || stage === "returned") return "draft";
  if (stage === "submitted" || stage === "for-review") return "submitted";
  if (stage === "ready" || stage === "roll" || stage === "outcome") return "ready";
  return null;
}

function parseDate(value: unknown): ProjectDate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.year !== "number" || typeof row.month !== "number" || typeof row.day !== "number") {
    return null;
  }
  return { year: row.year, month: row.month, day: row.day };
}

const INCREMENT_UNITS: readonly IncrementUnit[] = [
  "days",
  "weeks",
  "fortnights",
  "months",
  "seasons",
  "years",
  "decades",
];

/** Merge a JSON patch into a project draft (ST or player). */
export function mergeProjectDraft(
  current: ProjectDraft,
  patch: Record<string, unknown>,
  opts: { scopeResetsDifficulty?: boolean } = {},
): ProjectDraft {
  const next: ProjectDraft = { ...current };
  const str = (key: keyof ProjectDraft) => {
    if (typeof patch[key] === "string") (next as Record<string, unknown>)[key] = patch[key];
  };
  str("title");
  str("notes");
  str("goal");
  str("proposedStake");
  str("proposedTraits");
  str("proposedRewards");
  str("launchNotes");
  str("launchSkill");
  str("launchAdvantage");
  str("rewards");
  str("reviewNotes");
  str("forReview");
  if (typeof patch.incrementUnit === "string") {
    const unit = patch.incrementUnit.toLowerCase() as IncrementUnit;
    next.incrementUnit = INCREMENT_UNITS.includes(unit) ? unit : "";
  }
  if (typeof patch.incrementNum === "number" && Number.isFinite(patch.incrementNum)) {
    next.incrementNum = Math.max(1, Math.floor(patch.incrementNum));
  }
  if (patch.startDate === null) next.startDate = null;
  else if (patch.startDate !== undefined) next.startDate = parseDate(patch.startDate);
  if (typeof patch.projectDie === "number" && Number.isFinite(patch.projectDie)) {
    next.projectDie = Math.floor(patch.projectDie);
  }
  if (typeof patch.projectDieModifier === "number" && Number.isFinite(patch.projectDieModifier)) {
    next.projectDieModifier = Math.floor(patch.projectDieModifier);
  }
  if (patch.scope === null) next.scope = null;
  else if (typeof patch.scope === "number" && Number.isFinite(patch.scope)) {
    next.scope = patch.scope;
    if (opts.scopeResetsDifficulty !== false) {
      next.difficulty = patch.scope + 2;
    }
  }
  if (patch.difficulty === null) next.difficulty = null;
  else if (typeof patch.difficulty === "number" && Number.isFinite(patch.difficulty)) {
    next.difficulty = patch.difficulty;
  }
  if (typeof patch.specialty === "boolean") next.specialty = patch.specialty;
  if (typeof patch.launchModifier === "number" && Number.isFinite(patch.launchModifier)) {
    next.launchModifier = Math.floor(patch.launchModifier);
  }
  if (Array.isArray(patch.pcContributors)) {
    next.pcContributors = patch.pcContributors.filter((k): k is CharacterKey =>
      typeof k === "string" && isCharacterKey(k)
    );
  }
  if (Array.isArray(patch.otherContributors)) {
    next.otherContributors = patch.otherContributors.map(String).map((s) => s.trim()).filter(Boolean);
  } else if (typeof patch.otherContributors === "string") {
    next.otherContributors = patch.otherContributors.split(",").map((s) => s.trim()).filter(Boolean);
  }
  if (typeof patch.isFinalDecision === "boolean") next.isFinalDecision = patch.isFinalDecision;
  if (typeof patch.retryDifficultyBonus === "number" && Number.isFinite(patch.retryDifficultyBonus)) {
    next.retryDifficultyBonus = Math.max(0, Math.floor(patch.retryDifficultyBonus));
  }
  return next;
}
