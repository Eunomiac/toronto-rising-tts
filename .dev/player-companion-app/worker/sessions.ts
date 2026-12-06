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

/** One committed stake line (PC/coterie advantage or ST freeform NPC). */
export type ProjectStakeRow = {
  source: string;
  name: string;
  focus: string;
  qty: number;
  /** Storyteller spoofed label for otherContributors rows. */
  customLabel?: string;
};

export type ProjectLaunchDieFace = "blank" | "success" | "crit";

export type ProjectLaunchOutcome = {
  dice: { value: number; face: ProjectLaunchDieFace }[];
  pairedCrit: boolean[];
  poolSize: number;
  difficulty: number;
  successes: number;
  tens: number;
  margin: number;
  label: "Critical Win" | "Win" | "Failure" | "Total Failure";
  hasCriticalPair: boolean;
};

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
  stakeRows: ProjectStakeRow[];
  /** Persisted Launch roll result while awaiting Confirm / Retry / etc. */
  launchOutcome: ProjectLaunchOutcome | null;
};

export type SessionStage =
  | "draft"
  | "returned"
  | "submitted"
  | "for-review"
  | "ready"
  | "roll"
  | "outcome"
  | "stake"
  | "ongoing"
  | "storyteller-finish"
  | "complications"
  /** Deck ended with a still-negative margin — player may only Abandon. */
  | "complications-failed"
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
  storytellerNotices?: StorytellerNotice[];
  awaitingDeckEffects?: { roomId: string; finalTotal: number | null; subject: TableRollSubject }[];
};

export type StorytellerNotice = {
  id: string;
  player: CharacterKey;
  project: string;
  notice: string;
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
  storytellerNotices?: StorytellerNotice[];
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
    stakeRows: [],
    launchOutcome: null,
  };
}

const LAUNCH_RESULT_LABELS = new Set([
  "Critical Win",
  "Win",
  "Failure",
  "Total Failure",
]);

const LAUNCH_DIE_FACES = new Set(["blank", "success", "crit"]);

export function coerceLaunchOutcome(raw: unknown): ProjectLaunchOutcome | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.dice) || !Array.isArray(o.pairedCrit)) return null;
  if (typeof o.label !== "string" || !LAUNCH_RESULT_LABELS.has(o.label)) return null;
  const dice = o.dice.map((die) => {
    if (!die || typeof die !== "object") return null;
    const d = die as Record<string, unknown>;
    const value = typeof d.value === "number" && Number.isFinite(d.value) ? Math.floor(d.value) : NaN;
    const face = typeof d.face === "string" && LAUNCH_DIE_FACES.has(d.face)
      ? (d.face as ProjectLaunchDieFace)
      : null;
    if (!Number.isFinite(value) || value < 1 || value > 10 || !face) return null;
    return { value, face };
  });
  if (dice.some((die) => die === null)) return null;
  const pairedCrit = o.pairedCrit.map((flag) => Boolean(flag));
  const poolSize = typeof o.poolSize === "number" && Number.isFinite(o.poolSize)
    ? Math.max(0, Math.floor(o.poolSize))
    : dice.length;
  const difficulty = typeof o.difficulty === "number" && Number.isFinite(o.difficulty)
    ? Math.max(0, Math.floor(o.difficulty))
    : 0;
  const successes = typeof o.successes === "number" && Number.isFinite(o.successes)
    ? Math.floor(o.successes)
    : 0;
  const tens = typeof o.tens === "number" && Number.isFinite(o.tens) ? Math.floor(o.tens) : 0;
  const margin = typeof o.margin === "number" && Number.isFinite(o.margin) ? Math.floor(o.margin) : 0;
  return {
    dice: dice as ProjectLaunchOutcome["dice"],
    pairedCrit,
    poolSize,
    difficulty,
    successes,
    tens,
    margin,
    label: o.label as ProjectLaunchOutcome["label"],
    hasCriticalPair: Boolean(o.hasCriticalPair),
  };
}

/** Map legacy U7 / renamed stages onto the current hub stages. */
export function normalizeProjectStage(stage: SessionStage): SessionStage {
  if (stage === "goal") return "draft";
  if (stage === "open") return "ready";
  if (stage === "storyteller-finish") return "stake";
  return stage;
}

function coerceStakeRow(raw: unknown): ProjectStakeRow | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.source !== "string" || !row.source.trim()) return null;
  const qty = typeof row.qty === "number" && Number.isFinite(row.qty) ? Math.floor(row.qty) : 0;
  const name = typeof row.name === "string" ? row.name : "";
  const focus = typeof row.focus === "string" ? row.focus : "";
  const customLabel = typeof row.customLabel === "string" ? row.customLabel : undefined;
  return {
    source: row.source.trim(),
    name,
    focus,
    qty,
    ...(customLabel !== undefined ? { customLabel } : {}),
  };
}

export function coerceStakeRows(raw: unknown): ProjectStakeRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(coerceStakeRow).filter((row): row is ProjectStakeRow => row !== null);
}

export function stakeAdvantageKey(row: Pick<ProjectStakeRow, "source" | "name" | "focus">): string {
  return JSON.stringify([row.source, row.name, row.focus].map((value) => value.trim().toLowerCase()));
}

export function addsDuplicateStakeAdvantage(current: readonly ProjectStakeRow[], next: readonly ProjectStakeRow[]): boolean {
  const counts = (rows: readonly ProjectStakeRow[]) => {
    const result = new Map<string, number>();
    for (const row of rows) {
      if (!row.name.trim()) continue;
      const key = stakeAdvantageKey(row);
      result.set(key, (result.get(key) ?? 0) + 1);
    }
    return result;
  };
  const before = counts(current);
  return [...counts(next)].some(([key, count]) => count > Math.max(1, before.get(key) ?? 0));
}

export function rowCommitsStake(row: ProjectStakeRow): boolean {
  if (row.qty < 1) return false;
  if (row.customLabel !== undefined) return row.customLabel.trim().length > 0 || row.qty >= 1;
  return row.name.trim().length > 0;
}

export function contributorCount(draft: Pick<ProjectDraft, "pcContributors" | "otherContributors">): number {
  const n = draft.pcContributors.length + draft.otherContributors.length;
  return Math.max(1, n);
}

/** Margin-based floor from Lua `computeRequiredStake` (before contributor floor). */
export function baseRequiredStake(scope: number | null | undefined, margin: number): number {
  const s = Math.max(0, Math.floor(scope ?? 0));
  const m = Math.floor(margin || 0);
  return s + 1 - m;
}

export function requiredStake(
  draft: Pick<ProjectDraft, "scope" | "pcContributors" | "otherContributors">,
  margin: number,
): number {
  const base = baseRequiredStake(draft.scope, margin);
  const contributors = contributorCount(draft);
  // Always at least 1 — a repaired Win after Complications still requires Stake.
  return Math.max(1, base, contributors);
}

/**
 * After a project-embedded Deck of Complications ends, route the project by
 * adjusted margin and whether the Launch roll had a pair of tens.
 */
export function resolveProjectAfterComplications(opts: {
  adjustedMargin: number;
  hasCriticalPair: boolean;
}): {
  stage: "complications-failed" | "ongoing" | "stake";
  adjustedMargin: number;
  resultLabel: "Failure" | "Critical Win" | "Win";
} {
  const adjustedMargin = Math.floor(opts.adjustedMargin);
  if (adjustedMargin < 0) {
    return { stage: "complications-failed", adjustedMargin, resultLabel: "Failure" };
  }
  if (opts.hasCriticalPair) {
    return { stage: "ongoing", adjustedMargin, resultLabel: "Critical Win" };
  }
  return { stage: "stake", adjustedMargin, resultLabel: "Win" };
}

/** Apply a finished deck result onto a project-launch session still in Complications. */
export function applyComplicationsFinish(
  session: SessionRecord,
  opts: { complicationsTotal: number | null; adjustedMargin?: number | null },
): SessionRecord {
  if (session.kind !== "project-launch") return session;
  if (normalizeProjectStage(session.stage) !== "complications") return session;

  const complicationsTotal =
    typeof opts.complicationsTotal === "number" && Number.isFinite(opts.complicationsTotal)
      ? Math.floor(opts.complicationsTotal)
      : 0;
  const originalMargin = Math.floor(session.subject.margin || 0);
  const adjustedMargin =
    typeof opts.adjustedMargin === "number" && Number.isFinite(opts.adjustedMargin)
      ? Math.floor(opts.adjustedMargin)
      : originalMargin + complicationsTotal;

  const hasCriticalPair = session.draft?.launchOutcome?.hasCriticalPair === true;
  const resolution = resolveProjectAfterComplications({
    adjustedMargin,
    hasCriticalPair,
  });

  return {
    ...session,
    stage: resolution.stage,
    status: "open",
    finalTotal: resolution.adjustedMargin,
    subject: {
      ...session.subject,
      margin: resolution.adjustedMargin,
      result: resolution.resultLabel,
    },
  };
}

export function sumStake(rows: readonly ProjectStakeRow[]): number {
  let sum = 0;
  for (const row of rows) {
    if (rowCommitsStake(row)) sum += Math.max(0, Math.floor(row.qty));
  }
  return sum;
}

export function sourceStakeQty(rows: readonly ProjectStakeRow[], source: string): number {
  let sum = 0;
  for (const row of rows) {
    if (row.source !== source) continue;
    if (rowCommitsStake(row)) sum += Math.max(0, Math.floor(row.qty));
  }
  return sum;
}

export function sourcePaid(rows: readonly ProjectStakeRow[], source: string): boolean {
  return sourceStakeQty(rows, source) >= 1;
}

export function stakeRequirementsMet(
  draft: Pick<ProjectDraft, "scope" | "pcContributors" | "otherContributors" | "stakeRows">,
  margin: number,
): boolean {
  if (sumStake(draft.stakeRows) < requiredStake(draft, margin)) return false;
  for (const key of draft.pcContributors) {
    if (!sourcePaid(draft.stakeRows, key)) return false;
  }
  for (const other of draft.otherContributors) {
    if (!sourcePaid(draft.stakeRows, other)) return false;
  }
  return true;
}

export function isProjectContributor(
  draft: Pick<ProjectDraft, "pcContributors"> | undefined,
  charKey: CharacterKey,
): boolean {
  return Boolean(draft?.pcContributors?.includes(charKey));
}

/**
 * Whether this viewer should see attention chrome / map flash for a stake-stage project.
 */
export function stakeNeedsAttention(
  session: Pick<SessionRecord, "charKey" | "stage" | "status" | "draft" | "finalTotal" | "subject">,
  viewer: LibraryViewer,
): boolean {
  if (session.status !== "open") return false;
  const stage = normalizeProjectStage(session.stage);
  if (stage !== "stake") return false;
  const draft = session.draft ?? emptyProjectDraft("", session.charKey);
  const margin =
    typeof session.finalTotal === "number" && Number.isFinite(session.finalTotal)
      ? session.finalTotal
      : session.subject.margin || 0;
  if (stakeRequirementsMet(draft, margin)) return false;

  const rows = draft.stakeRows;
  const base = baseRequiredStake(draft.scope, margin);
  const sum = sumStake(rows);

  if (viewer === "storyteller") {
    return draft.otherContributors.some((name) => !sourcePaid(rows, name));
  }

  if (!isCharacterKey(viewer)) return false;

  if (viewer === session.charKey) {
    // Owner owes their own mandatory dot, or the margin minimum is still short.
    if (!sourcePaid(rows, viewer)) return true;
    if (sum < base) return true;
    // Base met and owner paid — waiting only on other contributors' mandatory dots.
    const othersUnpaid =
      draft.pcContributors.some((key) => key !== viewer && !sourcePaid(rows, key)) ||
      draft.otherContributors.some((name) => !sourcePaid(rows, name));
    if (othersUnpaid) return false;
    return sum < requiredStake(draft, margin);
  }

  if (draft.pcContributors.includes(viewer)) {
    return !sourcePaid(rows, viewer);
  }
  return false;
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
    stakeRows: coerceStakeRows(raw.stakeRows),
    launchOutcome: coerceLaunchOutcome(raw.launchOutcome),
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

export function compareProjectDates(a: ProjectDate, b: ProjectDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function advanceOneIncrement(
  current: ProjectDate,
  unit: IncrementUnit,
  incrementNum: number,
  direction: 1 | -1 = 1,
): ProjectDate {
  const n = Math.max(1, Math.floor(incrementNum) || 1) * direction;
  switch (unit) {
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
}

/** Whole increments from start → present (floor). 0 if present <= start. */
export function countElapsedIncrements(
  draft: Pick<ProjectDraft, "startDate" | "incrementUnit" | "incrementNum">,
  present: ProjectDate,
): number {
  if (!draft.startDate || !draft.incrementUnit) return 0;
  if (compareProjectDates(present, draft.startDate) <= 0) return 0;
  let elapsed = 0;
  let cursor = { ...draft.startDate };
  for (let i = 0; i < 5000; i += 1) {
    const next = advanceOneIncrement(cursor, draft.incrementUnit, draft.incrementNum, 1);
    if (compareProjectDates(next, present) > 0) break;
    elapsed += 1;
    cursor = next;
  }
  return elapsed;
}

/**
 * How many of the ten ongoing banner slots should be filled (0–10), from present day.
 * Mirrors TTS `deriveDieAndEnd` elapsed vs duration.
 */
export function ongoingProgressFilled(
  draft: Pick<
    ProjectDraft,
    "startDate" | "incrementUnit" | "incrementNum" | "projectDie" | "projectDieModifier"
  >,
  present: ProjectDate | null | undefined,
): number {
  if (!present || !draft.startDate || !draft.incrementUnit) return 0;
  const elapsed = countElapsedIncrements(draft, present);
  return Math.max(0, Math.min(10, elapsed));
}

/** True when the derived end date is on or before the present-day clock. */
export function isProjectDue(
  draft: Pick<
    ProjectDraft,
    "startDate" | "incrementUnit" | "incrementNum" | "projectDie" | "projectDieModifier"
  > | undefined,
  present: ProjectDate | null | undefined,
): boolean {
  if (!draft || !present) return false;
  const end = endDateFrom(draft);
  if (!end) return false;
  return compareProjectDates(present, end) >= 0;
}
/** Blocks of incrementNum × incrementUnit added (projectDie + projectDieModifier) times to startDate. */
export function endDateFrom(draft: Pick<
  ProjectDraft,
  "startDate" | "incrementUnit" | "incrementNum" | "projectDie" | "projectDieModifier"
>): ProjectDate | null {
  if (!draft.startDate || !draft.incrementUnit) return null;
  const blocks = draft.projectDie + draft.projectDieModifier;
  if (!Number.isFinite(blocks)) return null;
  let date = { ...draft.startDate };
  const steps = blocks;
  if (steps === 0) return date;
  if (steps > 0) {
    for (let i = 0; i < steps; i += 1) {
      date = advanceOneIncrement(date, draft.incrementUnit, draft.incrementNum, 1);
    }
  } else {
    for (let i = 0; i > steps; i -= 1) {
      date = advanceOneIncrement(date, draft.incrementUnit, draft.incrementNum, -1);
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
    if (!own && session.kind === "project-launch") {
      const stage = normalizeProjectStage(session.stage);
      const draft = session.draft;
      // Stake / ongoing: visible to every PC contributor (not only the owner).
      if (
        (stage === "stake" || stage === "ongoing") &&
        draft &&
        isProjectContributor(draft, asKey)
      ) {
        return [toPublic(session, "observer", session.observerToken)];
      }
      return [];
    }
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
    ...(role === "storyteller" && normalized.storytellerNotices?.length
      ? { storytellerNotices: normalized.storytellerNotices }
      : {}),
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
  return list.flatMap((session) => {
    if (session.kind === "project-launch") {
      return (session.awaitingDeckEffects ?? []).map((game) => ({
        ...game, sessionId: game.roomId, charKey: session.charKey, kind: session.kind,
      }));
    }
    if (session.status !== "finished") return [];
    return [{
      sessionId: session.id,
      roomId: session.deckRoomId ?? session.id,
      charKey: session.charKey,
      kind: session.kind,
      subject: session.subject,
      finalTotal: session.finalTotal,
    }];
  });
}

export function sortLibraryForPlayer(
  list: readonly PublicSession[],
  asKey: CharacterKey,
): PublicSession[] {
  const ownProjects = list.filter((row) => row.charKey === asKey && row.kind === "project-launch");
  const contribProjects = list.filter(
    (row) =>
      row.kind === "project-launch" &&
      row.charKey !== asKey &&
      isProjectContributor(row.draft, asKey),
  );
  const ownDecks = list.filter((row) => row.charKey === asKey && row.kind === "table-roll");
  const watching = list.filter(
    (row) =>
      row.charKey !== asKey &&
      !(row.kind === "project-launch" && isProjectContributor(row.draft, asKey)),
  );
  return [...ownProjects, ...contribProjects, ...ownDecks, ...watching];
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
  if (patch.stakeRows !== undefined) {
    next.stakeRows = coerceStakeRows(patch.stakeRows);
  }
  if (patch.launchOutcome === null) next.launchOutcome = null;
  else if (patch.launchOutcome !== undefined) {
    next.launchOutcome = coerceLaunchOutcome(patch.launchOutcome);
  }
  return next;
}
