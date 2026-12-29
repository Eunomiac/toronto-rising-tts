import type { QueuedEffect } from "../src/deck/engine/types";
import type { NpcPartialPlayerUi, NpcPartialPresentation } from "./npcPartialPresentation";
import {
  buildNpcPartialPlayerUi,
  coerceNpcPartialPresentation,
  draftFromNpcPartialPresentation,
} from "./npcPartialPresentation";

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

/** Sentinel `charKey` for Storyteller-created NPC-owned projects. */
export const NPC_PROJECT_CHAR_KEY = "npc" as const;
export type SessionCharKey = CharacterKey | typeof NPC_PROJECT_CHAR_KEY;

export type NpcVisibility = "HIDDEN" | "PARTIAL" | "VISIBLE";
export type ProjectVisibilityMap = Record<CharacterKey, NpcVisibility>;

export function emptyVisibilityByPc(fill: NpcVisibility = "HIDDEN"): ProjectVisibilityMap {
  return {
    aishe: fill,
    blackCaesar: fill,
    fomorach: fill,
    lordLucien: fill,
    rashid: fill,
  };
}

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

/** One committed stake line (a PC's own Advantage, a coterie Advantage that PC chose, or an ST freeform NPC). */
export type ProjectStakeRow = {
  source: string;
  name: string;
  focus: string;
  qty: number;
  /** A separate Advantage committed to the owner's card-imposed stake. */
  extra?: true;
  /** This Advantage comes from the coterie pool and still counts as `source`'s stake. */
  coterie?: true;
  /** Storyteller-entered Advantage for an NPC stake. */
  customLabel?: string;
};

export type ProjectLateContributors = {
  pcContributors: CharacterKey[];
  otherContributors: string[];
};

export type ProjectStakeMods = Partial<Record<CharacterKey, number>>;

export type ProjectLaunchDieFace = "blank" | "success" | "crit";

export type ProjectLaunchPool = {
  skillName: string;
  skillDots: number;
  specialty: boolean;
  advLabel: string;
  advDots: number;
  launchModifier: number;
};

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
  pool?: ProjectLaunchPool;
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
  readonly projectDie: number;
  projectDieModifier: number;
  /**
   * When set, this date replaces the calculated end date everywhere the end date
   * is shown, compared, or used to decide that the Project is complete.
   */
  endDateOverride: ProjectDate | null;
  scope: number | null;
  difficulty: number | null;
  launchSkill: string;
  specialty: boolean;
  launchAdvantage: string;
  launchModifier: number;
  /** NPC launch freeform skill dots (PC launches resolve dots from the chronicle). */
  launchSkillDots: number | null;
  /** NPC launch freeform Advantage dots. */
  launchAdvantageDots: number | null;
  pcContributors: CharacterKey[];
  otherContributors: string[];
  lateContributors: ProjectLateContributors;
  requiredStakeMods: ProjectStakeMods;
  rewards: string;
  reviewNotes: string;
  isFinalDecision: boolean;
  forReview: string;
  retryDifficultyBonus: number;
  stakeRows: ProjectStakeRow[];
  /** Persisted Launch roll result while awaiting Confirm / Retry / etc. */
  launchOutcome: ProjectLaunchOutcome | null;
  /** Original roll used by the review after the pending decision is cleared. */
  reviewLaunchOutcome?: ProjectLaunchOutcome;
  /** Players allowed to Rush this Project besides the owner (Crisis Management). */
  rushUnlocks?: { player: CharacterKey; modifier: number; source: string }[];
  /** Automatic Project Die successes for the next Rush, +1 after each confirmed attempt. */
  rushDieBonus?: number;
  /** Current or last Rush contest. Confirmed attempts stay so Project Data keeps the result. */
  rushAttempt?: {
    rusherKey: CharacterKey;
    modifier: number;
    confirmed?: boolean;
    collapsed?: boolean;
    goal: {
      dice: { value: number; face: ProjectLaunchDieFace }[];
      pairedCrit: boolean[];
      poolSize: number;
      successes: number;
      tens: number;
    } | null;
    die: {
      dice: { value: number; face: ProjectLaunchDieFace }[];
      pairedCrit: boolean[];
      poolSize: number;
      successes: number;
      tens: number;
    } | null;
    delta: number | null;
    kind: "tie" | "failCritical" | "failWin" | "advance" | "complete" | null;
    originalEndDate: ProjectDate | null;
    newEndDate: ProjectDate | null;
    originalDie: number | null;
    newDie: number | null;
    completedOn: ProjectDate | null;
  } | null;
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

export type BroadcastType = "Minor" | "Spotlight" | "Cornerstone";

export function broadcastType(value: unknown): BroadcastType {
  return value === "Minor" || value === "Cornerstone" ? value : "Spotlight";
}

export type SessionRecord = {
  broadcastType?: BroadcastType;
  id: string;
  /** PC owner, or `npc` sentinel for Storyteller NPC-owned projects. */
  charKey: SessionCharKey;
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
  /** When the project entered its current `stage` (seniority for ST Active strip). */
  stageEnteredAt?: number;
  storytellerNotices?: StorytellerNotice[];
  awaitingDeckEffects?: { roomId: string; finalTotal: number | null; subject: TableRollSubject }[];
  finalizedDeckQueue?: { roomId?: string; queue: QueuedEffect[] };
  /**
   * The Launch roll that was sent into the Deck of Complications, captured when the deck
   * finishes (before `subject` / `finalTotal` are overwritten with the adjusted result).
   * The Broadcast reads this as the "initial result".
   */
  launchBeforeDeck?: { margin: number; label: string };
  /** Defaults to `pc` when omitted (legacy rows). */
  ownerKind?: "pc" | "npc";
  /** Catalog key when the NPC owner matched `npc-owners.json`. */
  npcOwnerKey?: string;
  /** Display name for an NPC-owned project. */
  npcOwnerLabel?: string;
  /** Per-PC visibility for NPC projects (defaults HIDDEN). */
  visibilityByPc?: ProjectVisibilityMap;
  /** Storyteller-authored Partial face for NPC projects (pin 35). */
  partialPresentation?: NpcPartialPresentation;
  /** Last sheet-sync revision the Dashboard acknowledged (ops only; never deletes the row). */
  ttsMirrorRevision?: string;
  /**
   * Dashboard has Broadcast this Launch at least once (overlay + first sheet mirror).
   * TTS `gameState.projectLaunchBroadcasts` remains SoT for Broadcast completion UI;
   * this flag only releases Companion→TTS sheet-sync (Page 5 / stake dots) afterward.
   */
  deckBroadcastAcked?: boolean;
  /** Rush / completion Broadcast events waiting for the Dashboard Rolls strip. */
  pendingBroadcasts?: ProjectBroadcastEvent[];
};

export type ProjectBroadcastKind =
  | "completed"
  | "rushFailure"
  | "rushAdvance"
  | "rushCompleted";

export type ProjectBroadcastEvent = {
  id: string;
  kind: ProjectBroadcastKind;
  sessionId: string;
  ownerKey: string;
  rusherKey?: string;
  rusherLabel?: string;
  ownerLabel: string;
  title: string;
  rewards: string;
  completedOnLabel?: string | null;
  delta?: number;
  originalDie?: number;
  newDie?: number;
  originalEndDateLabel?: string | null;
  newEndDateLabel?: string | null;
  stakeLines?: string[];
  createdAt: number;
};

export type StorytellerNotice = {
  id: string;
  player: SessionCharKey;
  project: string;
  notice: string;
  createdAt: number;
};

export type LibraryViewer = CharacterKey | "storyteller";

export type PublicSession = {
  broadcastType?: BroadcastType;
  id: string;
  charKey: SessionCharKey;
  kind: SessionRecord["kind"];
  stage: SessionStage;
  subject: TableRollSubject;
  deckRoomId?: string;
  draft?: ProjectDraft;
  status: SessionRecord["status"];
  finalTotal: number | null;
  createdAt?: number;
  stageEnteredAt?: number;
  join: { role: "player" | "observer" | "storyteller"; token: string };
  storytellerNotices?: StorytellerNotice[];
  ownerKind?: "pc" | "npc";
  npcOwnerKey?: string;
  npcOwnerLabel?: string;
  visibilityByPc?: ProjectVisibilityMap;
  /** Storyteller-authored Partial face (ST sees full object; players get playerUi). */
  partialPresentation?: NpcPartialPresentation;
  /** PARTIAL viewers only — free-string duration / stake / result overlay. */
  partialPlayerUi?: NpcPartialPlayerUi;
  /** Storyteller-only: finalized Deck effects for Admin Modal cancel/undo. */
  finalizedDeckQueue?: SessionRecord["finalizedDeckQueue"];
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

/** PC owner for stake math; `npc` sentinel projects have no PC owner key. */
export function pcCharKey(key: SessionCharKey | null | undefined): CharacterKey | undefined {
  return key && isCharacterKey(key) ? key : undefined;
}

export function sessionOwnerLabel(
  session: Pick<SessionRecord, "charKey" | "npcOwnerLabel" | "ownerKind">,
): string {
  if (session.ownerKind === "npc" || session.charKey === NPC_PROJECT_CHAR_KEY) {
    return session.npcOwnerLabel?.trim() || "NPC";
  }
  return CHARACTER_LABEL[session.charKey as CharacterKey] ?? String(session.charKey);
}

export function projectDashboardTitle(charKey: CharacterKey): string {
  return PROJECT_DASHBOARD_TITLES[charKey] ?? charKey;
}

export function emptyProjectDraft(title = "", owner?: CharacterKey | null): ProjectDraft {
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
    endDateOverride: null,
    scope: null,
    difficulty: null,
    launchSkill: "",
    specialty: false,
    launchAdvantage: "",
    launchModifier: 0,
    launchSkillDots: null,
    launchAdvantageDots: null,
    pcContributors: owner && isCharacterKey(owner) ? [owner] : [],
    otherContributors: [],
    lateContributors: { pcContributors: [], otherContributors: [] },
    requiredStakeMods: {},
    rewards: "",
    reviewNotes: "",
    isFinalDecision: false,
    forReview: "",
    retryDifficultyBonus: 0,
    stakeRows: [],
    launchOutcome: null,
    rushUnlocks: [],
    rushDieBonus: 0,
    rushAttempt: null,
  };
}

const LAUNCH_RESULT_LABELS = new Set([
  "Critical Win",
  "Win",
  "Failure",
  "Total Failure",
]);

const LAUNCH_DIE_FACES = new Set(["blank", "success", "crit"]);

function coerceLaunchPool(raw: unknown): ProjectLaunchPool | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { skillName, skillDots, specialty, advLabel, advDots, launchModifier } = raw as Record<string, unknown>;
  if (typeof skillName !== "string" || typeof advLabel !== "string" || typeof specialty !== "boolean" ||
      typeof skillDots !== "number" || !Number.isSafeInteger(skillDots) || skillDots < 0 ||
      typeof advDots !== "number" || !Number.isSafeInteger(advDots) || advDots < 0 ||
      typeof launchModifier !== "number" || !Number.isSafeInteger(launchModifier)) return undefined;
  return { skillName, skillDots, specialty, advLabel, advDots, launchModifier };
}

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
  const pool = coerceLaunchPool(o.pool);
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
    ...(pool && { pool }),
  };
}

/** Map legacy U7 / renamed stages onto the current hub stages. */
export function normalizeProjectStage(stage: SessionStage): SessionStage {
  if (stage === "goal") return "draft";
  if (stage === "open") return "ready";
  if (stage === "storyteller-finish") return "stake";
  // Legacy collected-pending handoff stage — Companion now keeps lasting `ongoing` rows.
  if (stage === "collected-pending") return "ongoing";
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
    ...(row.extra === true ? { extra: true } : {}),
    ...(row.coterie === true ? { coterie: true as const } : {}),
    ...(customLabel !== undefined ? { customLabel } : {}),
  };
}

export function coerceStakeRows(raw: unknown): ProjectStakeRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(coerceStakeRow).filter((row): row is ProjectStakeRow => row !== null);
}

/** A coterie Advantage staked by a PC. Legacy rows used source "coterie" with no PC. */
export function stakeIsCoterie(row: Pick<ProjectStakeRow, "source"> & { coterie?: true }): boolean {
  return row.coterie === true || row.source === "coterie";
}

/** The PC or NPC this stake counts for. A legacy coterie row belongs to the project owner. */
export function stakeCreditedTo(row: Pick<ProjectStakeRow, "source">, owner: string): string {
  return row.source === "coterie" ? owner : row.source;
}

export function stakeAdvantageKey(row: Pick<ProjectStakeRow, "source" | "name" | "focus"> & { coterie?: true }): string {
  return JSON.stringify([row.source, row.name, row.focus, row.coterie ? "coterie" : ""].map((value) => value.trim().toLowerCase()));
}

/** Cross-project Advantage identity (name + focus + coterie vs personal), ignoring which PC row. */
export function advantagePoolKey(name: string, focus: string, coterie: boolean): string {
  return JSON.stringify([coterie ? "coterie" : "pc", name.trim().toLowerCase(), focus.trim().toLowerCase()]);
}

export type OpenProjectStakeSession = Pick<SessionRecord, "id" | "kind" | "status" | "charKey" | "draft"> & {
  stage?: SessionRecord["stage"];
};

/**
 * Dots already committed to this Advantage on other open companion projects.
 * Personal stakes only reserve for the staker's PC pool; coterie stakes reserve the shared pool.
 * Completed / due Projects no longer hold Stake.
 */
export function sumCommittedAdvantageDots(
  sessions: readonly OpenProjectStakeSession[],
  opts: {
    readonly name: string;
    readonly focus: string;
    readonly coterie: boolean;
    /** Whose personal Advantage pool is being spent (ignored for coterie). */
    readonly stakerKey: string;
    readonly excludeSessionId?: string;
    readonly presentDay?: ProjectDate | null;
  },
): number {
  const want = advantagePoolKey(opts.name, opts.focus, opts.coterie);
  let sum = 0;
  for (const session of sessions) {
    if (session.kind !== "project-launch" || session.status !== "open") continue;
    if (opts.excludeSessionId && session.id === opts.excludeSessionId) continue;
    if (opts.presentDay && session.stage && isCompletedProject({
      status: session.status,
      stage: session.stage,
      draft: session.draft,
    }, opts.presentDay)) continue;
    const owner = isCharacterKey(session.charKey) ? session.charKey : "";
    for (const row of session.draft?.stakeRows ?? []) {
      if (!rowCommitsStake(row) || !row.name.trim()) continue;
      const coterie = stakeIsCoterie(row);
      if (advantagePoolKey(row.name, row.focus, coterie) !== want) continue;
      if (coterie) {
        if (!opts.coterie) continue;
      } else if (opts.coterie || stakeCreditedTo(row, owner) !== opts.stakerKey) {
        continue;
      }
      sum += Math.max(0, Math.floor(row.qty));
    }
  }
  return sum;
}

export function effectiveAdvantageFree(chronicleFree: number, committedElsewhere: number): number {
  return Math.max(0, Math.floor(chronicleFree) - Math.max(0, Math.floor(committedElsewhere)));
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

type StakeContributors = Pick<ProjectDraft, "pcContributors" | "otherContributors"> &
  Partial<Pick<ProjectDraft, "lateContributors" | "requiredStakeMods" | "launchOutcome">>;

export function coerceStakeMods(raw: unknown): ProjectStakeMods {
  const mods: ProjectStakeMods = {};
  if (raw && typeof raw === "object") {
    for (const key of CHARACTER_KEYS) {
      const value = (raw as Record<string, unknown>)[key];
      if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) mods[key] = value;
    }
  }
  return mods;
}

export function lockedProjectPc(draft: StakeContributors, key: CharacterKey): boolean {
  return draft.pcContributors.includes(key) || Boolean(draft.requiredStakeMods?.[key]);
}

function skipStandardStake(draft: StakeContributors): boolean {
  return draft.launchOutcome?.hasCriticalPair === true && Object.keys(draft.requiredStakeMods ?? {}).length > 0;
}

export function projectContributorStake(draft: StakeContributors): Map<string, number> {
  const required = new Map<string, number>();
  if (!skipStandardStake(draft)) {
    for (const source of [...draft.pcContributors, ...draft.otherContributors]) required.set(source, 1);
  }
  for (const key of CHARACTER_KEYS) {
    const extra = draft.requiredStakeMods?.[key] ?? 0;
    if (extra > 0) required.set(key, (required.get(key) ?? 0) + extra);
  }
  return required;
}

/** Margin-based floor from Lua `computeRequiredStake` (before contributor floor). */
export function baseRequiredStake(scope: number | null | undefined, margin: number): number {
  const s = Math.max(0, Math.floor(scope ?? 0));
  const m = Math.floor(margin || 0);
  return s + 1 - m;
}

export function requiredStake(
  draft: StakeContributors & Pick<ProjectDraft, "scope">,
  margin: number,
  waiveStandard = skipStandardStake(draft),
): number {
  const base = waiveStandard ? 0 : Math.max(1, baseRequiredStake(draft.scope, margin), contributorCount(draft));
  // A Critical Win waives ordinary stake, including when a card adds its own requirement.
  return base + Object.values(draft.requiredStakeMods ?? {}).reduce((total, value) => total + value, 0);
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
  opts: {
    complicationsTotal: number | null;
    adjustedMargin?: number | null;
    /** The deck's target (the Launch roll it was opened for). Falls back to `session.subject`. */
    target?: Pick<TableRollSubject, "margin" | "result"> | null;
  },
): SessionRecord {
  if (session.kind !== "project-launch") return session;
  if (normalizeProjectStage(session.stage) !== "complications") return session;

  const complicationsTotal =
    typeof opts.complicationsTotal === "number" && Number.isFinite(opts.complicationsTotal)
      ? Math.floor(opts.complicationsTotal)
      : 0;
  const rolled = opts.target && typeof opts.target.margin === "number" ? opts.target : session.subject;
  const originalMargin = Math.floor(rolled.margin || 0);
  const launchBeforeDeck = {
    margin: originalMargin,
    label: rolled.result
      || session.subject.result
      || session.draft?.launchOutcome?.label
      || (originalMargin < 0 ? "Failure" : "Win"),
  };
  const adjustedMargin =
    typeof opts.adjustedMargin === "number" && Number.isFinite(opts.adjustedMargin)
      ? Math.floor(opts.adjustedMargin)
      : originalMargin + complicationsTotal;

  const hasCriticalPair = session.draft?.launchOutcome?.hasCriticalPair === true;
  const resolution = resolveProjectAfterComplications({
    adjustedMargin,
    hasCriticalPair,
  });

  const needsStake = resolution.stage === "ongoing"
    && Object.keys(session.draft?.requiredStakeMods ?? {}).length > 0;
  if (resolution.stage === "ongoing" && !needsStake) {
    return {
      ...session,
      ...markOngoingForSheet(),
      launchBeforeDeck,
      finalTotal: resolution.adjustedMargin,
      subject: {
        ...session.subject,
        margin: resolution.adjustedMargin,
        result: resolution.resultLabel,
      },
    };
  }

  return {
    ...session,
    stage: needsStake ? "stake" : resolution.stage,
    status: "open",
    launchBeforeDeck,
    finalTotal: resolution.adjustedMargin,
    subject: {
      ...session.subject,
      margin: resolution.adjustedMargin,
      result: resolution.resultLabel,
    },
  };
}

/** Companion Launch (or Critical-Win skip-stake): lasting ongoing (TTS mirrors after Broadcast). */
export function markOngoingForSheet(): Pick<SessionRecord, "stage" | "status"> {
  return { stage: "ongoing", status: "open" };
}

/** @deprecated Use markOngoingForSheet — kept for call-site greps during migration. */
export function markCollectedPending(_session?: SessionRecord): Pick<SessionRecord, "stage" | "status"> {
  return markOngoingForSheet();
}

const TTS_INCREMENT: Record<IncrementUnit, string> = {
  days: "daily",
  weeks: "weekly",
  fortnights: "biweekly",
  months: "monthly",
  seasons: "quarterly",
  years: "yearly",
  decades: "byDecade",
};

export type TtsCollectStakeRow = {
  source: string;
  name: string;
  focus: string;
  qty: number;
};

export type TtsSheetSyncFields = {
  owner: string;
  goal: string;
  scope: number | "";
  increment: string;
  /** Blocks of `increment` per Project Die step (Companion incrementNum). */
  incrementNum: number;
  startDate: ProjectDate | "";
  launchRollSkill: string;
  launchRollAdvantage: string;
  launchRollDifficulty: number | "";
  numContributors: number;
  projectDieMod: number;
  /** When set, TTS uses this date instead of the calculated end date. */
  endDateOverride: ProjectDate | "";
  launchRollResult: string;
  launchRollMargin: number | "";
};

/** Sheet Page 5 + Page 3 stake mirror payload (Companion → Dashboard → TTS). */
export type TtsCollectPayload = {
  action: "upsert";
  sessionId: string;
  charKey: SessionCharKey;
  label: string;
  revision: string;
  displaySources: string[];
  fields: TtsSheetSyncFields;
  stakeRows: TtsCollectStakeRow[];
  warnings: string[];
};

export type TtsSheetRemovePayload = {
  action: "remove";
  sessionId: string;
  revision: string;
};

export type TtsSheetSyncNotice = TtsCollectPayload | TtsSheetRemovePayload;

function launchResultForTts(label: string | undefined): string {
  if (!label) return "";
  if (/critical/i.test(label)) return "criticalWin";
  if (/^win$/i.test(label.trim())) return "win";
  return "";
}

function shapePcCoterieStakeRows(draft: ProjectDraft): {
  stakeRows: TtsCollectStakeRow[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const stakeRows: TtsCollectStakeRow[] = [];
  for (const row of draft.stakeRows) {
    const source = row.coterie === true || row.source === "coterie" ? "coterie" : row.source;
    if (source !== "coterie" && !isCharacterKey(source)) {
      warnings.push(`Skipped stake from "${row.source}" — Tabletop Simulator only accepts PC or coterie sources.`);
      continue;
    }
    const name = (row.name || "").trim();
    if (!name) {
      if (rowCommitsStake(row)) {
        warnings.push(`Skipped stake from "${source}" — custom labels cannot paint Advantage dots on the sheet.`);
      }
      continue;
    }
    if (!rowCommitsStake(row)) continue;
    stakeRows.push({
      source,
      name,
      focus: row.focus || "",
      qty: Math.max(0, Math.floor(row.qty || 0)),
    });
  }
  return { stakeRows, warnings };
}

/**
 * Content eligibility for a TTS sheet mirror: ongoing, not finished/abandoned,
 * not due-complete, and either a PC-owned project or any PC/coterie committed stake.
 * Does **not** require Broadcast — use `isSheetMirrorLive` before emitting sync /
 * pending-collect. Broadcast apply builds the first upsert from this alone.
 */
export function isSheetEligibleOngoing(
  session: SessionRecord,
  presentDay?: ProjectDate | null,
): boolean {
  if (session.kind !== "project-launch") return false;
  if (session.status === "finished" || session.status === "abandoned") return false;
  const stage = normalizeProjectStage(session.stage);
  if (stage !== "ongoing") return false;
  if (!session.draft) return false;
  if (isProjectDue(session.draft, presentDay)) return false;
  if (isCharacterKey(session.charKey)) return true;
  const { stakeRows } = shapePcCoterieStakeRows(session.draft);
  return stakeRows.some((row) => row.qty >= 1);
}

/**
 * True when Companion may push sheet mirrors to TTS: content-eligible **and**
 * the Storyteller has Broadcast this Launch (first click on the Rolls strip).
 */
export function isSheetMirrorLive(
  session: SessionRecord,
  presentDay?: ProjectDate | null,
): boolean {
  if (session.deckBroadcastAcked !== true) return false;
  return isSheetEligibleOngoing(session, presentDay);
}

function displaySourcesForSheet(session: SessionRecord, stakeRows: readonly TtsCollectStakeRow[]): string[] {
  const sources = new Set<string>();
  if (isCharacterKey(session.charKey)) sources.add(session.charKey);
  for (const row of stakeRows) {
    if (row.qty >= 1) sources.add(row.source);
  }
  return [...sources];
}

/**
 * Bump when TTS starts persisting a sheet field that older writes dropped.
 * Version 2 rewrites mirrors that were acked while Lua still ignored incrementNum.
 */
export const SHEET_MIRROR_VERSION = 3;

function sheetSyncRevision(parts: {
  sessionId: string;
  fields: TtsSheetSyncFields;
  stakeRows: readonly TtsCollectStakeRow[];
  displaySources: readonly string[];
}): string {
  return JSON.stringify({
    mirror: SHEET_MIRROR_VERSION,
    id: parts.sessionId,
    fields: parts.fields,
    stakeRows: parts.stakeRows,
    displaySources: parts.displaySources,
  });
}

/** Build the TTS upsert body for a lasting ongoing Companion project. */
export function buildTtsCollectPayload(
  session: SessionRecord,
  presentDay?: ProjectDate | null,
): TtsCollectPayload | null {
  if (!isSheetEligibleOngoing(session, presentDay)) return null;
  const draft = session.draft;
  if (!draft) return null;

  const warnings: string[] = [];
  const margin = typeof session.finalTotal === "number" && Number.isFinite(session.finalTotal)
    ? session.finalTotal
    : (typeof draft.reviewLaunchOutcome?.margin === "number"
      ? draft.reviewLaunchOutcome.margin
      : session.subject.margin);
  const resultLabel = session.subject.result
    || draft.reviewLaunchOutcome?.label
    || draft.launchOutcome?.label
    || "";
  const launchRollResult = launchResultForTts(resultLabel);
  if (!launchRollResult) {
    warnings.push(`Launch result "${resultLabel || "(empty)"}" is not Win or Critical Win.`);
  }

  const increment = draft.incrementUnit ? TTS_INCREMENT[draft.incrementUnit] ?? "" : "";
  if (draft.incrementUnit && !increment) {
    warnings.push(`Unknown increment unit "${draft.incrementUnit}".`);
  }

  const shaped = shapePcCoterieStakeRows(draft);
  warnings.push(...shaped.warnings);
  const stakeRows = shaped.stakeRows;

  const title = draft.title.trim();
  const goal = title || draft.goal.trim();
  const displaySources = displaySourcesForSheet(session, stakeRows);
  if (displaySources.length === 0) return null;
  // TTS project.owner must be a PC key (not coterie / freeform NPC).
  const owner = isCharacterKey(session.charKey)
    ? session.charKey
    : (displaySources.find((key) => isCharacterKey(key))
      ?? draft.pcContributors.find((key) => isCharacterKey(key))
      ?? null);
  if (!owner) {
    warnings.push("No PC owner or PC stake source — cannot mirror onto a character sheet.");
    return null;
  }
  const fields: TtsSheetSyncFields = {
    owner,
    goal,
    scope: typeof draft.scope === "number" && Number.isFinite(draft.scope) ? draft.scope : "",
    increment,
    incrementNum: Math.max(1, Math.floor(Number.isFinite(draft.incrementNum) ? draft.incrementNum : 1)),
    startDate: draft.startDate ?? "",
    launchRollSkill: draft.launchSkill || "",
    launchRollAdvantage: draft.launchAdvantage || "",
    launchRollDifficulty: typeof draft.difficulty === "number" && Number.isFinite(draft.difficulty)
      ? draft.difficulty
      : "",
    numContributors: Math.max(1, contributorCount(draft)),
    projectDieMod: Math.floor(draft.projectDieModifier || 0),
    endDateOverride: parseDate(draft.endDateOverride) ?? "",
    launchRollResult,
    launchRollMargin: Number.isFinite(margin) ? margin : "",
  };

  return {
    action: "upsert",
    sessionId: session.id,
    charKey: session.charKey,
    label: title || draft.goal.trim() || session.subject.playerLabel || "Project",
    revision: sheetSyncRevision({
      sessionId: session.id,
      fields,
      stakeRows,
      displaySources,
    }),
    displaySources,
    fields,
    stakeRows,
    warnings,
  };
}

export function buildTtsSheetRemovePayload(sessionId: string): TtsSheetRemovePayload {
  return {
    action: "remove",
    sessionId,
    revision: `remove:${sessionId}:${Date.now()}`,
  };
}

/**
 * Broadcast-released sheet mirrors that still need a TTS write or a due-complete remove
 * (Dashboard startup sync / post-Broadcast catch-up).
 *
 * `includeAcked` also lists mirrors whose write Companion already recorded. The Dashboard
 * compares those against the revisions stored on the TTS rows, because loading an older
 * save rolls TTS back without Companion knowing.
 */
export function pendingCollectSessions(
  list: readonly SessionRecord[],
  presentDay?: ProjectDate | null,
  opts?: { includeAcked?: boolean },
): TtsSheetSyncNotice[] {
  const includeAcked = opts?.includeAcked === true;
  return list.flatMap((session): TtsSheetSyncNotice[] => {
    const normalized = normalizeSession(session);
    if (isSheetMirrorLive(normalized, presentDay)) {
      const payload = buildTtsCollectPayload(normalized, presentDay);
      if (!payload) return [];
      if (
        !includeAcked
        && normalized.ttsMirrorRevision
        && normalized.ttsMirrorRevision === payload.revision
      ) {
        return [];
      }
      return [payload];
    }
    if (
      normalized.kind === "project-launch"
      && normalized.deckBroadcastAcked === true
      && typeof normalized.ttsMirrorRevision === "string"
      && normalized.ttsMirrorRevision !== ""
    ) {
      if (!normalized.ttsMirrorRevision.startsWith("remove:")) {
        return [buildTtsSheetRemovePayload(normalized.id)];
      }
      if (includeAcked) {
        return [{ action: "remove", sessionId: normalized.id, revision: normalized.ttsMirrorRevision }];
      }
    }
    return [];
  });
}

export function wasSheetEligibleOngoing(
  session: SessionRecord | null | undefined,
  presentDay?: ProjectDate | null,
): boolean {
  if (!session) return false;
  return isSheetEligibleOngoing(normalizeSession(session), presentDay);
}

export function wasSheetMirrorLive(
  session: SessionRecord | null | undefined,
  presentDay?: ProjectDate | null,
): boolean {
  if (!session) return false;
  return isSheetMirrorLive(normalizeSession(session), presentDay);
}

export type ProjectLaunchBroadcastOutcomeLabel =
  | "WIN"
  | "CRITICAL WIN"
  | "FAILURE"
  | "TOTAL FAILURE";

export type ProjectLaunchBroadcastPending = {
  broadcastType: BroadcastType;
  sessionId: string;
  charKey: SessionCharKey;
  label: string;
  roomId: string;
  color: string;
  rollId: string;
  rollType: string;
  playerLabel: string;
  /** Initial Launch roll margin (before Deck). */
  initialMargin: number;
  initialOutcome: ProjectLaunchBroadcastOutcomeLabel;
  /** True when a Deck of Complications was played for this Launch. */
  deckPlayed: boolean;
  /** Signed Deck points (adjusted − initial). Null when no deck. */
  deckScore: number | null;
  adjustedMargin: number | null;
  adjustedOutcome: ProjectLaunchBroadcastOutcomeLabel | null;
  startDate: ProjectDate | null;
  endDate: ProjectDate | null;
  startDateLabel: string | null;
  endDateLabel: string | null;
  settlement: "launched" | "collapsed";
  /** Ongoing but end date already before present day. */
  completedAlready: boolean;
  /**
   * Companion flag that sheet-sync is released (set when Dashboard Broadcasts).
   * Completion authority for the Rolls strip remains TTS
   * `gameState.projectLaunchBroadcasts` — never this field alone.
   */
  companionAcked: boolean;
  /**
   * First sheet upsert for a launched settlement (content-eligible only).
   * Dashboard writes this on Broadcast; null when collapsed / not sheet-eligible.
   */
  sheetSync: TtsCollectPayload | null;
  queue: NonNullable<SessionRecord["finalizedDeckQueue"]>["queue"];
};

/** @deprecated Prefer ProjectLaunchBroadcastPending — kept for Dashboard rename window. */
export type ProjectDeckBroadcastPending = ProjectLaunchBroadcastPending;

const MONTH_SHORT = [
  "Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.",
  "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec.",
] as const;

export function formatProjectShortDate(date: ProjectDate | null | undefined): string | null {
  if (!date) return null;
  const month = MONTH_SHORT[Math.max(0, Math.min(11, Math.floor(date.month) - 1))];
  return `${month} ${Math.floor(date.day)}, ${Math.floor(date.year)}`;
}

export function launchBroadcastOutcomeLabel(
  raw: string | null | undefined,
): ProjectLaunchBroadcastOutcomeLabel {
  const text = (raw || "").trim().toLowerCase();
  if (text.includes("total")) return "TOTAL FAILURE";
  if (text.includes("critical")) return "CRITICAL WIN";
  if (text.includes("win")) return "WIN";
  return "FAILURE";
}

function hadLaunchRoll(session: SessionRecord): boolean {
  const draft = session.draft;
  if (draft?.reviewLaunchOutcome) return true;
  if (draft?.launchOutcome) return true;
  if (typeof session.finalTotal === "number") return true;
  if (session.subject.result) return true;
  return false;
}

function isLaunchSettled(session: SessionRecord): boolean {
  const stage = normalizeProjectStage(session.stage);
  if (stage === "ongoing" && session.status === "open") return true;
  if (stage === "abandoned" || session.status === "abandoned") return true;
  return false;
}

/**
 * Settled Launch projects waiting for Storyteller Broadcast on the Dashboard
 * (overlay + optional Deck queue apply). Not pending while still on stake /
 * complications / outcome.
 */
export function pendingLaunchBroadcastSessions(
  list: readonly SessionRecord[],
  presentDay?: ProjectDate | null,
): ProjectLaunchBroadcastPending[] {
  return list.flatMap((raw) => {
    const session = normalizeSession(raw);
    if (session.kind !== "project-launch") return [];
    if (!hadLaunchRoll(session)) return [];
    if (!isLaunchSettled(session)) return [];
    // Include Companion-acked rows: TTS save decides completion, not Companion.

    const draft = session.draft;
    const stage = normalizeProjectStage(session.stage);
    // A later failed Rush must not rewrite the result of an earlier successful Launch.
    const collapsed = !draft?.rushAttempt?.collapsed && (stage === "abandoned" || session.status === "abandoned");
    const finalized = session.finalizedDeckQueue;
    const deckPlayed = Boolean(finalized);
    // After a Deck, `subject` / `finalTotal` hold the adjusted result, so the initial roll
    // must come from the snapshot taken when the deck finished (or, for older rows, the
    // deck's own target recorded with its effects).
    const awaiting = deckPlayed
      ? session.awaitingDeckEffects?.find((row) => row.roomId === finalized?.roomId)
      : undefined;
    const beforeDeck = deckPlayed
      ? (session.launchBeforeDeck
        ?? (awaiting ? { margin: awaiting.subject.margin, label: awaiting.subject.result ?? "" } : undefined))
      : undefined;
    const review = draft?.reviewLaunchOutcome ?? draft?.launchOutcome ?? null;
    const initialMargin = Math.floor(
      typeof beforeDeck?.margin === "number"
        ? beforeDeck.margin
        : (typeof review?.margin === "number" ? review.margin : (session.subject.margin || 0)),
    );
    const initialOutcome = launchBroadcastOutcomeLabel(
      beforeDeck?.label || review?.label || session.subject.result || (collapsed ? "Failure" : "Win"),
    );
    const queue = finalized && Array.isArray(finalized.queue) ? finalized.queue : [];
    const roomId = (typeof finalized?.roomId === "string" && finalized.roomId)
      || session.deckRoomId
      || session.id;
    const adjustedMargin = typeof session.finalTotal === "number"
      ? Math.floor(session.finalTotal)
      : (deckPlayed ? Math.floor(session.subject.margin || 0) : null);
    const adjustedOutcome = deckPlayed
      ? launchBroadcastOutcomeLabel(
        session.subject.result
          || (adjustedMargin !== null && adjustedMargin < 0 ? "Failure" : "Win"),
      )
      : null;
    const deckScore = deckPlayed && adjustedMargin !== null
      ? adjustedMargin - initialMargin
      : null;
    const endDate = draft ? endDateFrom(draft) : null;
    const startDate = draft?.startDate ?? null;
    const completedAlready = !collapsed
      && Boolean(draft && presentDay && isProjectDue(draft, presentDay));
    const color = isCharacterKey(session.charKey)
      ? CHARACTER_SEAT_COLOR[session.charKey]
      : (session.subject.color || "Black");
    const title = draft?.title?.trim() || draft?.goal?.trim() || session.subject.playerLabel || "Project";
    const settlement = collapsed ? "collapsed" as const : "launched" as const;
    const sheetSync = settlement === "launched"
      ? buildTtsCollectPayload(session, presentDay)
      : null;

    return [{
      sessionId: session.id,
      broadcastType: broadcastType(session.broadcastType),
      charKey: session.charKey,
      label: title,
      roomId,
      color,
      rollId: session.subject.rollId || session.id,
      rollType: session.subject.rollType || "project-launch",
      playerLabel: session.subject.playerLabel || sessionOwnerLabel(session),
      initialMargin,
      initialOutcome,
      deckPlayed,
      deckScore,
      adjustedMargin,
      adjustedOutcome,
      startDate,
      endDate,
      startDateLabel: formatProjectShortDate(startDate),
      endDateLabel: formatProjectShortDate(endDate),
      settlement,
      completedAlready,
      companionAcked: session.deckBroadcastAcked === true,
      sheetSync,
      queue,
    }];
  });
}

/** @deprecated Prefer pendingLaunchBroadcastSessions. */
export function pendingDeckBroadcastSessions(
  list: readonly SessionRecord[],
  presentDay?: ProjectDate | null,
): ProjectLaunchBroadcastPending[] {
  return pendingLaunchBroadcastSessions(list, presentDay);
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

/** Dots that cover one contributor's required stake. Coterie Advantages count for the owner. */
export function contributorStakeQty(
  rows: readonly ProjectStakeRow[],
  source: string,
  owner?: string,
): number {
  const own = sourceStakeQty(rows, source);
  if (owner && source === owner) return own + sourceStakeQty(rows, "coterie");
  return own;
}

export function sourcePaid(rows: readonly ProjectStakeRow[], source: string): boolean {
  return sourceStakeQty(rows, source) >= 1;
}

type StakeDraft = StakeContributors & Pick<ProjectDraft, "scope" | "stakeRows">;

export function projectCommittedStake(
  draft: StakeDraft,
  owner: CharacterKey | string | undefined = draft.pcContributors[0],
): number {
  const standard = sumStake(draft.stakeRows.filter((row) => !row.extra));
  const pcOwner = owner && isCharacterKey(owner) ? owner : undefined;
  if (!pcOwner) return standard;
  const extra = sourceStakeQty(draft.stakeRows.filter((row) => row.extra), pcOwner);
  return standard + Math.min(extra, draft.requiredStakeMods?.[pcOwner] ?? 0);
}

export function committedContributorStake(draft: StakeDraft, source: string, owner?: CharacterKey): number {
  const separate = source === owner && Boolean(draft.requiredStakeMods?.[owner]);
  return sourceStakeQty(draft.stakeRows.filter((row) => separate ? row.extra : !row.extra), source);
}

export function stakeRequirementsMet(
  draft: StakeDraft,
  margin: number,
  owner: CharacterKey | string | undefined = draft.pcContributors[0],
): boolean {
  const pcOwner = owner && isCharacterKey(owner) ? owner : undefined;
  if (projectCommittedStake(draft, pcOwner) < requiredStake(draft, margin)) return false;
  const standardRows = draft.stakeRows.filter((row) => !row.extra);
  return [...projectContributorStake(draft)].every(([source, required]) => {
    const extra = pcOwner !== undefined && source === pcOwner ? draft.requiredStakeMods?.[pcOwner] ?? 0 : 0;
    return contributorStakeQty(standardRows, source, pcOwner) >= required - extra &&
      (!extra || committedContributorStake(draft, source, pcOwner) >= extra);
  });
}

export function isProjectContributor(
  draft: Pick<ProjectDraft, "pcContributors"> & Partial<Pick<ProjectDraft, "requiredStakeMods" | "lateContributors">> | undefined,
  charKey: CharacterKey,
): boolean {
  return Boolean(draft?.pcContributors.includes(charKey) || draft?.requiredStakeMods?.[charKey] ||
    draft?.lateContributors?.pcContributors.includes(charKey));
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
  const owner = pcCharKey(session.charKey);
  const draft = session.draft ?? emptyProjectDraft("", owner ?? null);
  const margin =
    typeof session.finalTotal === "number" && Number.isFinite(session.finalTotal)
      ? session.finalTotal
      : session.subject.margin || 0;
  if (stakeRequirementsMet(draft, margin, owner)) return false;

  const rows = draft.stakeRows;
  const base = skipStandardStake(draft) ? 0 : baseRequiredStake(draft.scope, margin);
  const sum = projectCommittedStake(draft, owner);
  const unpaid = [...projectContributorStake(draft)].filter(([source, required]) => {
    const extra = owner && source === owner ? draft.requiredStakeMods?.[owner] ?? 0 : 0;
    return contributorStakeQty(rows.filter((row) => !row.extra), source, owner) < required - extra ||
      (extra > 0 && committedContributorStake(draft, source, owner) < extra);
  });

  if (viewer === "storyteller") {
    return unpaid.some(([source]) => draft.otherContributors.includes(source));
  }

  if (!isCharacterKey(viewer)) return false;

  if (owner && viewer === owner) {
    // Owner owes their own mandatory dot, or the margin minimum is still short.
    if (unpaid.some(([source]) => source === viewer)) return true;
    if (sum < base) return true;
    // Base met and owner paid — waiting only on other contributors' mandatory dots.
    if (unpaid.length) return false;
    return sum < requiredStake(draft, margin);
  }

  return unpaid.some(([source]) => source === viewer);
}

export function normalizeSession(session: SessionRecord): SessionRecord {
  if (session.kind !== "project-launch") return session;
  // Legacy Critical Win / Lock&Begin handoff: finished + collected-pending meant
  // "awaiting Dashboard collect", not board Complete. Lasting ongoing is open.
  const wasCollectedPending = session.stage === "collected-pending";
  const stage = normalizeProjectStage(session.stage);
  const status = wasCollectedPending && session.status === "finished"
    ? "open" as const
    : session.status;
  const owner = isCharacterKey(session.charKey) ? session.charKey : null;
  const draft = coerceDraft(session.draft, owner);
  const ownerKind = session.ownerKind === "npc" || session.charKey === NPC_PROJECT_CHAR_KEY
    ? "npc" as const
    : (session.ownerKind ?? "pc");
  const visibilityByPc = ownerKind === "npc"
    ? (session.visibilityByPc
      ? { ...emptyVisibilityByPc(), ...session.visibilityByPc }
      : emptyVisibilityByPc())
    : session.visibilityByPc;
  const partialPresentation = ownerKind === "npc"
    ? coerceNpcPartialPresentation(session.partialPresentation)
    : undefined;
  return {
    ...session,
    broadcastType: broadcastType(session.broadcastType),
    stage,
    status,
    draft,
    ownerKind,
    stageEnteredAt: session.stageEnteredAt ?? session.createdAt,
    ...(visibilityByPc ? { visibilityByPc } : {}),
    ...(partialPresentation ? { partialPresentation } : { partialPresentation: undefined }),
    ...(ownerKind === "npc" ? { charKey: NPC_PROJECT_CHAR_KEY } : {}),
    pendingBroadcasts: coercePendingBroadcasts(session.pendingBroadcasts),
  };
}

function coercePendingBroadcasts(raw: SessionRecord["pendingBroadcasts"]): ProjectBroadcastEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((row): row is ProjectBroadcastEvent =>
    Boolean(row && typeof row === "object" && typeof row.id === "string" && typeof row.kind === "string"));
}

function coerceDraft(raw: ProjectDraft | undefined, owner: CharacterKey | null): ProjectDraft {
  const base = emptyProjectDraft("", owner);
  if (!raw || typeof raw !== "object") return base;
  const pcContributors = Array.isArray(raw.pcContributors) && raw.pcContributors.length > 0
    ? raw.pcContributors.filter(isCharacterKey)
    : (owner ? [owner] : []);
  const otherContributors = Array.isArray(raw.otherContributors) ? raw.otherContributors.map(String) : [];
  const requiredStakeMods = coerceStakeMods(raw.requiredStakeMods);
  const latePcs = raw.lateContributors?.pcContributors;
  const lateOthers = raw.lateContributors?.otherContributors;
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
    endDateOverride: parseDate(raw.endDateOverride),
    scope: raw.scope ?? null,
    difficulty: raw.difficulty ?? null,
    launchSkill: typeof raw.launchSkill === "string" ? raw.launchSkill : "",
    specialty: Boolean(raw.specialty),
    launchAdvantage: typeof raw.launchAdvantage === "string" ? raw.launchAdvantage : "",
    launchModifier: Number.isFinite(raw.launchModifier) ? raw.launchModifier : 0,
    launchSkillDots: typeof raw.launchSkillDots === "number" && Number.isFinite(raw.launchSkillDots)
      ? Math.max(0, Math.floor(raw.launchSkillDots))
      : null,
    launchAdvantageDots: typeof raw.launchAdvantageDots === "number" && Number.isFinite(raw.launchAdvantageDots)
      ? Math.max(0, Math.floor(raw.launchAdvantageDots))
      : null,
    pcContributors,
    otherContributors,
    lateContributors: {
      pcContributors: Array.isArray(latePcs) ? [...new Set(latePcs.filter((key) =>
        isCharacterKey(key) && key !== owner && !pcContributors.includes(key) && !requiredStakeMods[key]))] : [],
      otherContributors: Array.isArray(lateOthers) ? [...new Set(lateOthers
        .filter((name) => typeof name === "string").map((name) => name.trim())
        .filter((name) => name && !isCharacterKey(name) && !otherContributors.includes(name)))] : [],
    },
    requiredStakeMods,
    rewards: typeof raw.rewards === "string" ? raw.rewards : "",
    reviewNotes: typeof raw.reviewNotes === "string" ? raw.reviewNotes : "",
    isFinalDecision: Boolean(raw.isFinalDecision),
    forReview: typeof raw.forReview === "string" ? raw.forReview : "",
    retryDifficultyBonus: Number.isFinite(raw.retryDifficultyBonus) ? raw.retryDifficultyBonus : 0,
    stakeRows: coerceStakeRows(raw.stakeRows),
    launchOutcome: coerceLaunchOutcome(raw.launchOutcome),
    reviewLaunchOutcome: coerceLaunchOutcome(raw.reviewLaunchOutcome) ?? undefined,
    rushUnlocks: coerceRushUnlocks(raw.rushUnlocks),
    rushDieBonus: Number.isFinite(raw.rushDieBonus) ? Math.max(0, Math.floor(raw.rushDieBonus ?? 0)) : 0,
    rushAttempt: coerceRushAttempt(raw.rushAttempt),
  };
}

function coerceRushUnlocks(raw: ProjectDraft["rushUnlocks"]): NonNullable<ProjectDraft["rushUnlocks"]> {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row) => {
    if (!row || typeof row !== "object" || !isCharacterKey(row.player)) return [];
    return [{
      player: row.player,
      modifier: Number.isFinite(row.modifier) ? Math.floor(row.modifier) : 0,
      source: typeof row.source === "string" ? row.source : "",
    }];
  });
}

function coerceRushAttempt(raw: ProjectDraft["rushAttempt"]): ProjectDraft["rushAttempt"] {
  if (!raw || typeof raw !== "object" || !isCharacterKey(raw.rusherKey)) return null;
  return { ...raw, confirmed: Boolean(raw.confirmed) };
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

type ProjectTiming = Pick<ProjectDraft, "startDate" | "incrementUnit" | "incrementNum" | "projectDie" | "projectDieModifier"> & {
  endDateOverride?: ProjectDate | null;
};

export function effectiveProjectDie(draft: Pick<ProjectTiming, "projectDie" | "projectDieModifier">): number {
  return draft.projectDie + (draft.projectDieModifier ?? 0);
}

export function remainingProjectDie(draft: ProjectTiming, present?: ProjectDate | null): number {
  if (present && isProjectDue(draft, present)) return 0;
  return Math.max(0, effectiveProjectDie(draft) - (present ? countElapsedIncrements(draft, present) : 0));
}

/** A lower remaining Project Die fills more of the ten ongoing banner slots. */
export function ongoingProgressFilled(
  draft: ProjectTiming,
  present: ProjectDate | null | undefined,
): number {
  if (!present || !draft.startDate || !draft.incrementUnit) return 0;
  return Math.max(0, 10 - remainingProjectDie(draft, present));
}

/** True when the derived end date is on or before the present-day clock. */
export function isProjectDue(
  draft: (Pick<
    ProjectDraft,
    "startDate" | "incrementUnit" | "incrementNum" | "projectDie" | "projectDieModifier"
  > & { endDateOverride?: ProjectDate | null }) | undefined,
  present: ProjectDate | null | undefined,
): boolean {
  if (!draft || !present) return false;
  const end = endDateFrom(draft);
  if (!end) return false;
  return compareProjectDates(present, end) >= 0;
}

/**
 * Board "Complete" / Resolved membership for an ongoing Project.
 * End date is the authority — legacy Critical Win used `status: "finished"` while
 * still waiting on collect / lasting ongoing, so bare finished must not skip the date check.
 */
export function isCompletedProject(
  session: Pick<SessionRecord, "status" | "stage" | "draft">,
  present: ProjectDate | null | undefined,
): boolean {
  if (session.status === "abandoned") return false;
  const stage = normalizeProjectStage(session.stage);
  if (stage !== "ongoing") return false;
  return isProjectDue(session.draft, present);
}

/** Blocks of incrementNum × incrementUnit added (projectDie + projectDieModifier) times to startDate. */
export function endDateFrom(draft: Pick<
  ProjectDraft,
  "startDate" | "incrementUnit" | "incrementNum" | "projectDie" | "projectDieModifier"
> & { endDateOverride?: ProjectDate | null }): ProjectDate | null {
  const override = parseDate(draft.endDateOverride);
  if (override) return override;
  if (!draft.startDate || !draft.incrementUnit) return null;
  const blocks = effectiveProjectDie(draft);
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
  return list.map((session) => {
    if (session.id !== sessionId) return session;
    const next: SessionRecord = { ...session, ...patch, id: session.id };
    if (patch.stage != null && patch.stage !== session.stage && patch.stageEnteredAt == null) {
      next.stageEnteredAt = Date.now();
    }
    return next;
  });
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
    // Let a guest rusher read and confirm the result even when it just collapsed.
    const attempt = session.draft?.rushAttempt;
    if (attempt?.collapsed && !attempt.confirmed && attempt.rusherKey === asKey && isCharacterKey(session.charKey) && session.charKey !== asKey) {
      return [toPublic(session, "observer", session.observerToken)];
    }
    const npcOwned = session.ownerKind === "npc" || session.charKey === NPC_PROJECT_CHAR_KEY;
    if (npcOwned) {
      if (session.status === "abandoned") return [];
      if (session.status !== "open" && session.status !== "finished") return [];
      const visibility = session.visibilityByPc?.[asKey] ?? "HIDDEN";
      const rushUnlocked = Boolean(session.draft?.rushUnlocks?.some((row) => row.player === asKey));
      if (visibility === "HIDDEN" && !rushUnlocked) return [];
      const pub = toPublic(session, "observer", session.observerToken);
      if (visibility === "PARTIAL" && pub.draft) {
        return [redactPublicSessionPartial(pub, asKey, session.partialPresentation)];
      }
      return [redactPublicSessionVisible(pub)];
    }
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
        (isProjectContributor(draft, asKey) || Boolean(draft.rushUnlocks?.some((row) => row.player === asKey)))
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

function redactPublicSessionVisible(session: PublicSession): PublicSession {
  if (!session.draft) return session;
  const draft = { ...session.draft, launchOutcome: session.draft.launchOutcome
    ? { ...session.draft.launchOutcome, pool: undefined, dice: [], pairedCrit: [] }
    : null };
  return { ...session, draft };
}

/** PARTIAL NPC visibility: one stake label (no dots), hide dates/die/pool/result; keep viewer required stake. */
export function redactDraftForPartial(draft: ProjectDraft, viewer: CharacterKey): ProjectDraft {
  const rows = draft.stakeRows ?? [];
  const first = rows[0];
  const viewerRows = rows.filter((row) => row.source === viewer);
  const shown: ProjectStakeRow[] = [];
  if (first && first.source !== viewer) {
    shown.push({
      ...first,
      qty: 0,
      name: first.customLabel || first.name || "Stake",
      focus: "",
    });
  }
  for (const row of viewerRows) shown.push(row);
  if (shown.length === 0 && first) shown.push({ ...first, qty: 0 });
  return {
    ...draft,
    startDate: null,
    projectDieModifier: 0,
    endDateOverride: null,
    launchOutcome: null,
    reviewLaunchOutcome: undefined,
    stakeRows: shown,
  };
}

function redactPublicSessionPartial(
  session: PublicSession,
  viewer: CharacterKey,
  presentation: NpcPartialPresentation | undefined,
): PublicSession {
  if (!session.draft) return session;
  if (presentation) {
    const playerUi = buildNpcPartialPlayerUi(presentation, session.draft, viewer);
    const ownerLabel = playerUi?.ownerLabel?.trim() ?? "";
    return {
      ...session,
      draft: draftFromNpcPartialPresentation(session.draft, presentation, viewer),
      // Blank Partial owner hides the subtitle; otherwise spoof the NPC owner label.
      npcOwnerLabel: playerUi?.hideOwner ? undefined : (ownerLabel || session.npcOwnerLabel),
      subject: {
        ...session.subject,
        result: playerUi?.resultText || undefined,
        playerLabel: playerUi?.title || session.subject.playerLabel,
      },
      ...(playerUi ? { partialPlayerUi: playerUi } : {}),
      partialPresentation: undefined,
    };
  }
  return {
    ...session,
    draft: redactDraftForPartial(session.draft, viewer),
    subject: { ...session.subject, result: undefined },
  };
}

function toPublic(
  session: SessionRecord,
  role: "player" | "observer" | "storyteller",
  token: string,
): PublicSession {
  const normalized = normalizeSession(session);
  return {
    id: normalized.id,
    ...(role === "storyteller" && normalized.kind === "project-launch" && isCharacterKey(normalized.charKey)
      ? { broadcastType: broadcastType(normalized.broadcastType) } : {}),
    charKey: normalized.charKey,
    kind: normalized.kind,
    stage: normalized.stage,
    subject: normalized.subject,
    ...(normalized.deckRoomId ? { deckRoomId: normalized.deckRoomId } : {}),
    ...(normalized.draft ? { draft: normalized.draft } : {}),
    ...(role === "storyteller" && normalized.storytellerNotices?.length
      ? { storytellerNotices: normalized.storytellerNotices }
      : {}),
    ...(normalized.ownerKind ? { ownerKind: normalized.ownerKind } : {}),
    ...(normalized.npcOwnerKey ? { npcOwnerKey: normalized.npcOwnerKey } : {}),
    ...(normalized.npcOwnerLabel ? { npcOwnerLabel: normalized.npcOwnerLabel } : {}),
    ...(normalized.visibilityByPc ? { visibilityByPc: normalized.visibilityByPc } : {}),
    ...(role === "storyteller" && normalized.partialPresentation
      ? { partialPresentation: normalized.partialPresentation }
      : {}),
    ...(role === "storyteller" && normalized.finalizedDeckQueue
      ? { finalizedDeckQueue: normalized.finalizedDeckQueue }
      : {}),
    status: normalized.status,
    finalTotal: normalized.finalTotal,
    createdAt: normalized.createdAt,
    stageEnteredAt: normalized.stageEnteredAt ?? normalized.createdAt,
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
      (isProjectContributor(row.draft, asKey) || Boolean(row.draft?.rushUnlocks?.some((unlock) => unlock.player === asKey))),
  );
  const ownDecks = list.filter((row) => row.charKey === asKey && row.kind === "table-roll");
  const watching = list.filter(
    (row) =>
      row.charKey !== asKey &&
      !contribProjects.includes(row),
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
  if (typeof patch.projectDieModifier === "number" && Number.isFinite(patch.projectDieModifier)) {
    next.projectDieModifier = Math.floor(patch.projectDieModifier);
  }
  if (patch.endDateOverride === null) next.endDateOverride = null;
  else if (patch.endDateOverride !== undefined) next.endDateOverride = parseDate(patch.endDateOverride);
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
  if (patch.launchSkillDots === null) next.launchSkillDots = null;
  else if (typeof patch.launchSkillDots === "number" && Number.isFinite(patch.launchSkillDots)) {
    next.launchSkillDots = Math.max(0, Math.floor(patch.launchSkillDots));
  }
  if (patch.launchAdvantageDots === null) next.launchAdvantageDots = null;
  else if (typeof patch.launchAdvantageDots === "number" && Number.isFinite(patch.launchAdvantageDots)) {
    next.launchAdvantageDots = Math.max(0, Math.floor(patch.launchAdvantageDots));
  }
  if (patch.requiredStakeMods !== undefined && typeof patch.requiredStakeMods === "object") {
    next.requiredStakeMods = coerceStakeMods(patch.requiredStakeMods);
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
  if (typeof patch.rushDieBonus === "number" && Number.isFinite(patch.rushDieBonus)) {
    next.rushDieBonus = Math.max(0, Math.floor(patch.rushDieBonus));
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
