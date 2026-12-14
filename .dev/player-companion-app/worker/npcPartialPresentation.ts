/**
 * Storyteller-authored "Partial" face for NPC Projects (pin 35).
 * Real draft stays authoritative for ST; PARTIAL viewers see this presentation.
 */

import type { CharacterKey, ProjectDraft, ProjectStakeRow } from "./sessions";

/** Stake row in the Partial face; `qty` null omits the ×N display. */
export type NpcPartialStakeRow = {
  source: string;
  name: string;
  focus: string;
  customLabel?: string;
  qty: number | null;
};

export type NpcPartialPresentation = {
  /** Free-string duration (player sees these verbatim). */
  startDateText: string;
  endDateText: string;
  projectDieText: string;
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
   * When both are empty, the Stake header still shows alone.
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
  startDateText: string;
  endDateText: string;
  projectDieText: string;
  hideDateDash: boolean;
  hideProjectDie: boolean;
  resultText: string;
  marginText: string | null;
  requiredText: string | null;
  committedText: string | null;
  stakeRows: NpcPartialStakeRow[];
  omitLaunchScope: boolean;
  omitLaunchDifficulty: boolean;
  omitLaunchSkill: boolean;
  omitLaunchSpecialty: boolean;
  omitLaunchAdvantage: boolean;
  omitLaunchModifier: boolean;
};

export function emptyNpcPartialPresentation(): NpcPartialPresentation {
  return {
    startDateText: "",
    endDateText: "",
    projectDieText: "",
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

export function coerceNpcPartialPresentation(raw: unknown): NpcPartialPresentation | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const body = raw as Record<string, unknown>;
  const base = emptyNpcPartialPresentation();
  const stakeRows = Array.isArray(body.stakeRows)
    ? body.stakeRows.map(coerceStakeRow).filter((row): row is NpcPartialStakeRow => Boolean(row))
    : [];
  return {
    startDateText: typeof body.startDateText === "string" ? body.startDateText : base.startDateText,
    endDateText: typeof body.endDateText === "string" ? body.endDateText : base.endDateText,
    projectDieText: typeof body.projectDieText === "string" ? body.projectDieText : base.projectDieText,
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

/** Prefill Partial editor from the real draft / computed stake when first opened. */
export function seedNpcPartialFromDraft(
  draft: ProjectDraft,
  opts: {
    endLabel: string;
    resultLabel: string;
    margin: number;
    required: number;
    committed: number;
    existing?: NpcPartialPresentation | null;
  },
): NpcPartialPresentation {
  const existing = opts.existing;
  if (existing && (
    existing.startDateText
    || existing.endDateText
    || existing.projectDieText
    || existing.launchSkill
    || existing.resultText
    || existing.stakeRows.length > 0
    || existing.requiredOverride
    || existing.committedOverride
  )) {
    return existing;
  }
  const start = draft.startDate
    ? `${draft.startDate.year}-${String(draft.startDate.month).padStart(2, "0")}-${String(draft.startDate.day).padStart(2, "0")}`
    : "";
  return {
    startDateText: existing?.startDateText || start,
    endDateText: existing?.endDateText || opts.endLabel,
    projectDieText: existing?.projectDieText || String(draft.projectDie ?? ""),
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
  // Soft fallback when Partial stake rows were never authored: first non-viewer
  // label (no qty) plus the viewer's own rows with qty.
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
  const endDateText = presentation.endDateText.trim();
  const projectDieText = presentation.projectDieText.trim();
  const marginText = presentation.marginText.trim();
  const requiredText = presentation.requiredText.trim();
  const committedText = presentation.committedText.trim();
  return {
    startDateText,
    endDateText,
    projectDieText,
    hideDateDash: !startDateText || !endDateText,
    hideProjectDie: !projectDieText,
    resultText: presentation.resultText.trim(),
    marginText: marginText || null,
    requiredText: requiredText || null,
    committedText: committedText || null,
    stakeRows: stakeRowsForViewer(presentation.stakeRows, viewer, draft),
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
  return {
    ...draft,
    startDate: null,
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
