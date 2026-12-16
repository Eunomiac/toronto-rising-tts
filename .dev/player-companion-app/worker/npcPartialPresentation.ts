/**
 * Storyteller-authored "Partial" face for NPC Projects.
 * Real draft stays authoritative for ST; PARTIAL viewers see this presentation only.
 */

import type { CharacterKey, IncrementUnit, ProjectDate, ProjectDraft, ProjectStakeRow } from "./sessions";
import { endDateFrom } from "./sessions";

/** Stake row in the Partial face; `qty` null omits the ×N display. */
export type NpcPartialStakeRow = {
  source: string;
  name: string;
  focus: string;
  customLabel?: string;
  qty: number | null;
};

export type NpcPartialPresentation = {
  /** Spoofed identity / copy (pin 36). Empty ownerLabel hides the owner subtitle. */
  title: string;
  ownerLabel: string;
  goal: string;
  rewards: string;
  /** When true the Rewards heading shows above the rewards text; default false (body text only). */
  showRewardsHeader: boolean;
  /** Contributor display names; empty list hides the Contributors section. */
  contributors: string[];
  /** Free-string duration (player sees these verbatim unless end is derived). */
  startDateText: string;
  endDateText: string;
  projectDieText: string;
  /** Spoofed increment; unit is free text for display. */
  incrementUnitText: string;
  incrementNum: number | null;
  /** Launch definition — empty / null fields are omitted from the Partial player view. */
  scope: number | null;
  difficulty: number | null;
  launchSkill: string;
  launchSkillDots: number | null;
  specialty: boolean | null;
  launchAdvantage: string;
  launchAdvantageDots: number | null;
  launchModifier: number | null;
  /** Launch result as free text; blank margin is omitted. */
  resultText: string;
  marginText: string;
  /**
   * Stake totals as editable strings. Empty string omits that box.
   * When both are empty, the Stake header can still hide (pin 37).
   */
  requiredText: string;
  committedText: string;
  /** When true, Required/Committed ignore dynamic derivation on next open. */
  requiredOverride: boolean;
  committedOverride: boolean;
  stakeRows: NpcPartialStakeRow[];
};

/** Player-facing overlay attached to a redacted PARTIAL public session. */
export type NpcPartialPlayerUi = {
  title: string;
  ownerLabel: string;
  hideOwner: boolean;
  goal: string;
  rewards: string;
  hideRewards: boolean;
  showRewardsHeader: boolean;
  contributors: string[];
  hideContributors: boolean;
  startDateText: string;
  endDateText: string;
  projectDieText: string;
  hideDateDash: boolean;
  hideProjectDie: boolean;
  incrementLabel: string;
  hideIncrement: boolean;
  resultText: string;
  marginText: string | null;
  requiredText: string | null;
  committedText: string | null;
  hideStakeHeader: boolean;
  stakeRows: NpcPartialStakeRow[];
  omitLaunchScope: boolean;
  omitLaunchDifficulty: boolean;
  omitLaunchSkill: boolean;
  omitLaunchSpecialty: boolean;
  omitLaunchAdvantage: boolean;
  omitLaunchModifier: boolean;
};

const KNOWN_INCREMENT_UNITS: readonly IncrementUnit[] = [
  "days",
  "weeks",
  "fortnights",
  "months",
  "seasons",
  "years",
  "decades",
];

export function emptyNpcPartialPresentation(): NpcPartialPresentation {
  return {
    title: "",
    ownerLabel: "",
    goal: "",
    rewards: "",
    showRewardsHeader: false,
    contributors: [],
    startDateText: "",
    endDateText: "",
    projectDieText: "",
    incrementUnitText: "",
    incrementNum: null,
    scope: null,
    difficulty: null,
    launchSkill: "",
    launchSkillDots: null,
    specialty: null,
    launchAdvantage: "",
    launchAdvantageDots: null,
    launchModifier: null,
    resultText: "",
    marginText: "",
    requiredText: "",
    committedText: "",
    requiredOverride: false,
    committedOverride: false,
    stakeRows: [],
  };
}

function optionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function optionalBool(value: unknown): boolean | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value;
  return null;
}

function coerceStakeRow(raw: unknown): NpcPartialStakeRow | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const source = typeof row.source === "string" ? row.source : "";
  const name = typeof row.name === "string" ? row.name : "";
  const focus = typeof row.focus === "string" ? row.focus : "";
  const customLabel = typeof row.customLabel === "string" ? row.customLabel : undefined;
  const qty = row.qty === null || row.qty === "" || row.qty === undefined
    ? null
    : optionalNumber(row.qty);
  if (!source && !name && !customLabel) return null;
  return { source, name, focus, ...(customLabel ? { customLabel } : {}), qty };
}

function coerceContributors(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function matchIncrementUnit(text: string): IncrementUnit | null {
  const key = text.trim().toLowerCase();
  if (!key) return null;
  return KNOWN_INCREMENT_UNITS.find((unit) => unit === key) ?? null;
}

function parseIsoDate(text: string): ProjectDate | null {
  const trimmed = text.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatPartialShortDate(date: ProjectDate): string {
  const months = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."];
  return `${months[date.month - 1] ?? date.month} ${date.day}, ${date.year}`;
}

function formatIncrementDisplay(num: number | null, unitText: string): string {
  const unit = unitText.trim();
  if (!unit) return "";
  if (num == null || !Number.isFinite(num)) return unit;
  const n = Math.max(1, Math.floor(num));
  const singular = unit.replace(/s$/i, "");
  const word =
    n === 1
      ? singular
      : singular.endsWith("y") && !/[aeiou]y$/i.test(singular)
        ? `${singular.slice(0, -1)}ies`
        : `${singular}s`;
  const titled = word.replace(/^./, (char) => char.toUpperCase());
  return `${n} ${titled}`;
}

/**
 * End date text for Partial viewers: derive from unit + num + ISO start when all
 * three are valid; otherwise keep the authored free-string endDateText.
 */
export function resolvePartialEndDateText(
  presentation: NpcPartialPresentation,
  draft: ProjectDraft,
): string {
  const custom = presentation.endDateText.trim();
  const unit = matchIncrementUnit(presentation.incrementUnitText);
  const num = presentation.incrementNum;
  const start = parseIsoDate(presentation.startDateText);
  if (!unit || num == null || num < 1 || !start) return custom;
  const parsedDie = Number.parseInt(presentation.projectDieText.trim(), 10);
  const projectDie = Number.isFinite(parsedDie) ? parsedDie : draft.projectDie;
  const end = endDateFrom({
    startDate: start,
    incrementUnit: unit,
    incrementNum: num,
    projectDie,
    projectDieModifier: 0,
  });
  return end ? formatPartialShortDate(end) : custom;
}

export function coerceNpcPartialPresentation(raw: unknown): NpcPartialPresentation | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const body = raw as Record<string, unknown>;
  const base = emptyNpcPartialPresentation();
  const stakeRows = Array.isArray(body.stakeRows)
    ? body.stakeRows.map(coerceStakeRow).filter((row): row is NpcPartialStakeRow => Boolean(row))
    : [];
  return {
    title: typeof body.title === "string" ? body.title : base.title,
    ownerLabel: typeof body.ownerLabel === "string" ? body.ownerLabel : base.ownerLabel,
    goal: typeof body.goal === "string" ? body.goal : base.goal,
    rewards: typeof body.rewards === "string" ? body.rewards : base.rewards,
    showRewardsHeader: body.showRewardsHeader === true,
    contributors: coerceContributors(body.contributors),
    startDateText: typeof body.startDateText === "string" ? body.startDateText : base.startDateText,
    endDateText: typeof body.endDateText === "string" ? body.endDateText : base.endDateText,
    projectDieText: typeof body.projectDieText === "string" ? body.projectDieText : base.projectDieText,
    incrementUnitText: typeof body.incrementUnitText === "string"
      ? body.incrementUnitText
      : base.incrementUnitText,
    incrementNum: optionalNumber(body.incrementNum),
    scope: optionalNumber(body.scope),
    difficulty: optionalNumber(body.difficulty),
    launchSkill: typeof body.launchSkill === "string" ? body.launchSkill : "",
    launchSkillDots: optionalNumber(body.launchSkillDots),
    specialty: optionalBool(body.specialty),
    launchAdvantage: typeof body.launchAdvantage === "string" ? body.launchAdvantage : "",
    launchAdvantageDots: optionalNumber(body.launchAdvantageDots),
    launchModifier: optionalNumber(body.launchModifier),
    resultText: typeof body.resultText === "string" ? body.resultText : "",
    marginText: typeof body.marginText === "string" ? body.marginText : "",
    requiredText: typeof body.requiredText === "string" ? body.requiredText : "",
    committedText: typeof body.committedText === "string" ? body.committedText : "",
    requiredOverride: body.requiredOverride === true,
    committedOverride: body.committedOverride === true,
    stakeRows,
  };
}

/** True when the Partial face has any Storyteller-authored spoof content. */
export function presentationHasAuthoredContent(existing: NpcPartialPresentation): boolean {
  return Boolean(
    existing.title
    || existing.ownerLabel
    || existing.goal
    || existing.rewards
    || existing.contributors.length > 0
    || existing.startDateText
    || existing.endDateText
    || existing.projectDieText
    || existing.incrementUnitText
    || existing.incrementNum != null
    || existing.launchSkill
    || existing.resultText
    || existing.stakeRows.length > 0
    || existing.requiredOverride
    || existing.committedOverride,
  );
}

/** Prefill Partial editor from the real draft / computed stake when first opened. */
export function seedNpcPartialFromDraft(
  draft: ProjectDraft,
  opts: {
    endLabel: string;
    resultLabel: string;
    margin: number;
    required: number;
    committed: number;
    ownerLabel?: string;
    existing?: NpcPartialPresentation | null;
  },
): NpcPartialPresentation {
  const existing = opts.existing;
  if (existing && presentationHasAuthoredContent(existing)) {
    return existing;
  }
  const start = draft.startDate
    ? `${draft.startDate.year}-${String(draft.startDate.month).padStart(2, "0")}-${String(draft.startDate.day).padStart(2, "0")}`
    : "";
  const contributorNames = [
    ...draft.pcContributors,
    ...draft.otherContributors,
  ].map((entry) => entry.trim()).filter(Boolean);
  return {
    title: existing?.title || draft.title,
    ownerLabel: existing?.ownerLabel || (opts.ownerLabel ?? ""),
    goal: existing?.goal || draft.goal,
    rewards: existing?.rewards || draft.rewards,
    showRewardsHeader: existing?.showRewardsHeader ?? false,
    contributors: existing?.contributors?.length ? existing.contributors : contributorNames,
    startDateText: existing?.startDateText || start,
    endDateText: existing?.endDateText || opts.endLabel,
    projectDieText: existing?.projectDieText || String(draft.projectDie ?? ""),
    incrementUnitText: existing?.incrementUnitText || draft.incrementUnit || "",
    incrementNum: existing?.incrementNum ?? draft.incrementNum,
    scope: existing?.scope ?? draft.scope,
    difficulty: existing?.difficulty ?? draft.difficulty,
    launchSkill: existing?.launchSkill || draft.launchSkill,
    launchSkillDots: existing?.launchSkillDots ?? draft.launchSkillDots,
    specialty: existing?.specialty ?? draft.specialty,
    launchAdvantage: existing?.launchAdvantage || draft.launchAdvantage,
    launchAdvantageDots: existing?.launchAdvantageDots ?? draft.launchAdvantageDots,
    launchModifier: existing?.launchModifier ?? draft.launchModifier,
    resultText: existing?.resultText || opts.resultLabel,
    marginText: existing?.marginText || String(opts.margin),
    requiredText: existing?.requiredOverride
      ? existing.requiredText
      : String(opts.required),
    committedText: existing?.committedOverride
      ? existing.committedText
      : String(opts.committed),
    requiredOverride: existing?.requiredOverride ?? false,
    committedOverride: existing?.committedOverride ?? false,
    stakeRows: existing?.stakeRows?.length
      ? existing.stakeRows
      : draft.stakeRows.map((row) => ({
        source: row.source,
        name: row.name,
        focus: row.focus,
        ...(row.customLabel ? { customLabel: row.customLabel } : {}),
        qty: row.qty,
      })),
  };
}

function stakeRowsForViewer(
  rows: readonly NpcPartialStakeRow[],
  viewer: CharacterKey,
  fallback: ProjectDraft,
): NpcPartialStakeRow[] {
  if (rows.length > 0) return [...rows];
  const sourceRows = fallback.stakeRows ?? [];
  const first = sourceRows[0];
  const viewerRows = sourceRows.filter((row) => row.source === viewer);
  const shown: NpcPartialStakeRow[] = [];
  if (first && first.source !== viewer) {
    shown.push({
      source: first.source,
      name: first.customLabel || first.name || "Stake",
      focus: "",
      ...(first.customLabel ? { customLabel: first.customLabel } : {}),
      qty: null,
    });
  }
  for (const row of viewerRows) {
    shown.push({
      source: row.source,
      name: row.name,
      focus: row.focus,
      ...(row.customLabel ? { customLabel: row.customLabel } : {}),
      qty: row.qty,
    });
  }
  if (shown.length === 0 && first) {
    shown.push({
      source: first.source,
      name: first.customLabel || first.name || "Stake",
      focus: "",
      qty: null,
    });
  }
  return shown;
}

export function buildNpcPartialPlayerUi(
  presentation: NpcPartialPresentation | undefined,
  draft: ProjectDraft,
  viewer: CharacterKey,
): NpcPartialPlayerUi | null {
  if (!presentation) return null;
  const startDateText = presentation.startDateText.trim();
  const endDateText = resolvePartialEndDateText(presentation, draft);
  const projectDieText = presentation.projectDieText.trim();
  const marginText = presentation.marginText.trim();
  const requiredText = presentation.requiredText.trim();
  const committedText = presentation.committedText.trim();
  const ownerLabel = presentation.ownerLabel.trim();
  const rewards = presentation.rewards.trim();
  const contributors = presentation.contributors.map((name) => name.trim()).filter(Boolean);
  const stakeRows = stakeRowsForViewer(presentation.stakeRows, viewer, draft);
  const incrementLabel = formatIncrementDisplay(presentation.incrementNum, presentation.incrementUnitText);
  const hasStakeBody = Boolean(requiredText || committedText || stakeRows.length > 0);
  return {
    title: presentation.title.trim() || draft.title,
    ownerLabel,
    hideOwner: !ownerLabel,
    goal: presentation.goal.trim(),
    rewards,
    hideRewards: !rewards,
    showRewardsHeader: presentation.showRewardsHeader,
    contributors,
    hideContributors: contributors.length === 0,
    startDateText,
    endDateText,
    projectDieText,
    hideDateDash: !startDateText || !endDateText,
    hideProjectDie: !projectDieText,
    incrementLabel,
    hideIncrement: !incrementLabel,
    resultText: presentation.resultText.trim(),
    marginText: marginText || null,
    requiredText: requiredText || null,
    committedText: committedText || null,
    hideStakeHeader: !hasStakeBody,
    stakeRows,
    omitLaunchScope: presentation.scope == null,
    omitLaunchDifficulty: presentation.difficulty == null,
    omitLaunchSkill: !presentation.launchSkill.trim(),
    omitLaunchSpecialty: presentation.specialty == null,
    omitLaunchAdvantage: !presentation.launchAdvantage.trim(),
    omitLaunchModifier: presentation.launchModifier == null,
  };
}

/** Merge Partial presentation into a draft copy for PARTIAL library viewers. */
export function draftFromNpcPartialPresentation(
  draft: ProjectDraft,
  presentation: NpcPartialPresentation,
  viewer: CharacterKey,
): ProjectDraft {
  const ui = buildNpcPartialPlayerUi(presentation, draft, viewer)!;
  const stakeRows: ProjectStakeRow[] = ui.stakeRows.map((row) => ({
    source: row.source,
    name: row.name,
    focus: row.focus,
    qty: row.qty ?? 0,
    ...(row.customLabel ? { customLabel: row.customLabel } : {}),
  }));
  const knownUnit = matchIncrementUnit(presentation.incrementUnitText);
  return {
    ...draft,
    title: ui.title,
    goal: ui.goal || draft.goal,
    rewards: ui.rewards,
    otherContributors: ui.contributors,
    pcContributors: [],
    lateContributors: { pcContributors: [], otherContributors: [] },
    startDate: null,
    incrementUnit: knownUnit ?? "",
    incrementNum: presentation.incrementNum ?? draft.incrementNum,
    projectDieModifier: 0,
    scope: presentation.scope,
    difficulty: presentation.difficulty,
    launchSkill: presentation.launchSkill,
    launchSkillDots: presentation.launchSkillDots,
    specialty: presentation.specialty ?? false,
    launchAdvantage: presentation.launchAdvantage,
    launchAdvantageDots: presentation.launchAdvantageDots,
    launchModifier: presentation.launchModifier ?? 0,
    launchOutcome: null,
    reviewLaunchOutcome: undefined,
    stakeRows,
  };
}
