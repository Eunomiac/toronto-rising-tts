/** Project Launch roll math (R21). Normal dice only — no hunger. */

import {
  effectiveAdvantageFree,
  sumCommittedAdvantageDots,
  type OpenProjectStakeSession,
  type ProjectDraft,
  type ProjectLaunchPool,
} from "../worker/sessions";
import type { ChronicleAdvantage, ChroniclePcSlice, ChronicleSnapshot } from "./chronicleSnapshot";

export type LaunchDieFace = "blank" | "success" | "crit";

export type LaunchDieResult = {
  /** Raw d10 value 1–10. */
  value: number;
  face: LaunchDieFace;
};

export type LaunchResultLabel = "Critical Win" | "Win" | "Failure" | "Total Failure";

export type LaunchRollOutcome = {
  dice: LaunchDieResult[];
  /** True for each die that participates in a critical pair (glow these). */
  pairedCrit: boolean[];
  poolSize: number;
  difficulty: number;
  successes: number;
  tens: number;
  margin: number;
  label: LaunchResultLabel;
  hasCriticalPair: boolean;
};

export type LaunchPoolInput = {
  skillDots: number;
  specialty: boolean;
  advantageDots: number;
  launchModifier: number;
};

export type LaunchPoolSummaryInput = {
  skillName: string;
  skillDots: number;
  specialty: boolean;
  advLabel: string;
  advDots: number;
  launchModifier: number;
  difficulty: number;
};

export function formatSkillLabel(skill: string): string {
  return skill
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

/**
 * Always-on coterie Domain Control for Launch rolls: +2 when the chosen Skill is
 * Politics or Etiquette. Does not write into `draft.launchModifier` (ST edits stay separate).
 */
export function domainControlLaunchModifier(launchSkill: string | null | undefined): number {
  const key = (launchSkill || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (key === "politics" || key === "etiquette") return 2;
  return 0;
}

/** ST launchModifier plus Domain Control skill bonus. */
export function effectiveLaunchModifier(
  draft: Pick<ProjectDraft, "launchSkill" | "launchModifier">,
): number {
  return Math.floor(draft.launchModifier || 0) + domainControlLaunchModifier(draft.launchSkill);
}

export function titleCaseWords(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[\s_|-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function advantageOptionValue(entry: { name: string; focus: string }, coterie = false): string {
  const base = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
  return coterie ? `coterie|${base}` : base;
}

export function parseAdvantageOptionValue(value: string): {
  source: "pc" | "coterie";
  name: string;
  focus: string;
} {
  const coterie = value.startsWith("coterie|");
  const [name = "", focus = ""] = (coterie ? value.slice("coterie|".length) : value).split("|");
  return { source: coterie ? "coterie" : "pc", name, focus };
}

export function matchLaunchAdvantage(
  selected: Pick<ChronicleAdvantage, "name" | "focus">,
  advantages: readonly ChronicleAdvantage[],
): ChronicleAdvantage | undefined {
  return advantages.find(({ name, focus }) => name === selected.name && focus.trim() === selected.focus.trim());
}

export function projectLaunchPool(
  draft: Pick<ProjectDraft, "launchSkill" | "launchAdvantage" | "specialty" | "launchModifier">,
  owner: string,
  snapshot: Pick<ChronicleSnapshot, "advantages"> & {
    pcs: Readonly<Record<string, Pick<ChroniclePcSlice, "skills">>>;
  } | null,
  opts?: {
    readonly sessions?: readonly OpenProjectStakeSession[];
    readonly excludeSessionId?: string;
    readonly presentDay?: { year: number; month: number; day: number } | null;
  },
): ProjectLaunchPool {
  const selected = parseAdvantageOptionValue(draft.launchAdvantage);
  const coterie = selected.source === "coterie";
  const advantage = matchLaunchAdvantage(selected, snapshot?.advantages[coterie ? "coterie" : owner] ?? []);
  const focus = selected.focus.trim();
  const name = titleCaseWords(selected.name || "Advantage");
  const chronicleFree = advantage?.free ?? 0;
  const reserved = opts?.sessions
    ? sumCommittedAdvantageDots(opts.sessions, {
      name: selected.name,
      focus,
      coterie,
      stakerKey: owner,
      excludeSessionId: opts.excludeSessionId,
      presentDay: opts.presentDay,
    })
    : 0;
  return {
    skillName: formatSkillLabel(draft.launchSkill || "etiquette"),
    skillDots: snapshot?.pcs[owner]?.skills[draft.launchSkill] ?? 0,
    advLabel: `${coterie ? "Coterie " : ""}${name}${focus ? `: ${titleCaseWords(focus)}` : ""}`,
    advDots: effectiveAdvantageFree(chronicleFree, reserved),
    specialty: draft.specialty,
    launchModifier: effectiveLaunchModifier(draft),
  };
}

/** Shared normal-die body + face glyphs (stacked in the UI). */
export const STANDARD_DIE_BODY_SRC = "/assets/icons/dice/standard/standard-die-body.svg";

export const STANDARD_DIE_GLYPH_SRC: Record<Exclude<LaunchDieFace, "blank">, string> = {
  success: "/assets/icons/dice/standard/standard-die-glyph-success.svg",
  crit: "/assets/icons/dice/standard/standard-die-glyph-crit.svg",
};

export function faceForValue(value: number): LaunchDieFace {
  if (value >= 10) return "crit";
  if (value >= 6) return "success";
  return "blank";
}

/** Pool size from Ready Launch fields. Negative modifiers shrink the pool. */
export function buildLaunchPoolSize(input: LaunchPoolInput): number {
  const skill = Math.max(0, Math.floor(input.skillDots));
  const specialty = input.specialty ? 1 : 0;
  const advantage = Math.max(0, Math.floor(input.advantageDots));
  const modifier = Math.floor(input.launchModifier || 0);
  return Math.max(0, skill + specialty + advantage + modifier);
}

/** e.g. Etiquette (2+) + Influence: Muslim Community (3) + 4 vs Difficulty 6 */
export function formatLaunchPoolSummary(input: LaunchPoolSummaryInput): string {
  const skillDots = Math.max(0, Math.floor(input.skillDots));
  const advDots = Math.max(0, Math.floor(input.advDots));
  const mod = Math.floor(input.launchModifier || 0);
  const difficulty = Math.max(0, Math.floor(input.difficulty));
  const skillPart = `${input.skillName} (${skillDots}${input.specialty ? "+" : ""})`;
  const advPart = `${input.advLabel} (${advDots})`;
  let line = `${skillPart} + ${advPart}`;
  if (mod !== 0) {
    line += ` ${mod < 0 ? "−" : "+"} ${Math.abs(mod)}`;
  }
  line += ` vs Difficulty ${difficulty}`;
  return line;
}

export function rollD10(random: () => number = Math.random): number {
  return Math.floor(random() * 10) + 1;
}

export function rollLaunchDice(
  poolSize: number,
  random: () => number = Math.random,
): LaunchDieResult[] {
  const n = Math.max(0, Math.floor(poolSize));
  const dice: LaunchDieResult[] = [];
  for (let i = 0; i < n; i += 1) {
    const value = rollD10(random);
    dice.push({ value, face: faceForValue(value) });
  }
  return dice;
}

/**
 * V5 critical pairs: each 6–9 is one success; each 10 is one success plus
 * two bonus successes per pair of 10s (so a pair totals four).
 */
export function countLaunchSuccesses(dice: readonly LaunchDieResult[]): {
  successes: number;
  tens: number;
  hasCriticalPair: boolean;
} {
  let basic = 0;
  let tens = 0;
  for (const die of dice) {
    if (die.value >= 10) tens += 1;
    else if (die.value >= 6) basic += 1;
  }
  const successes = basic + tens + 2 * Math.floor(tens / 2);
  return {
    successes,
    tens,
    hasCriticalPair: tens >= 2,
  };
}

/** First N critical dice that fill complete pairs get the neon pair glow. */
export function markPairedCriticalDice(dice: readonly LaunchDieResult[]): boolean[] {
  const tens = dice.filter((die) => die.value >= 10).length;
  let remaining = Math.floor(tens / 2) * 2;
  return dice.map((die) => {
    if (die.value < 10 || remaining <= 0) return false;
    remaining -= 1;
    return true;
  });
}

export function scoreLaunchRoll(
  dice: readonly LaunchDieResult[],
  difficulty: number,
): LaunchRollOutcome {
  const { successes, tens, hasCriticalPair } = countLaunchSuccesses(dice);
  const diff = Math.max(0, Math.floor(difficulty));
  const margin = successes - diff;
  let label: LaunchResultLabel;
  // Failure beats Critical Win: pairs of 10s only crown a non-negative margin.
  if (successes <= 0) label = "Total Failure";
  else if (margin < 0) label = "Failure";
  else if (hasCriticalPair) label = "Critical Win";
  else label = "Win";

  return {
    dice: [...dice],
    pairedCrit: markPairedCriticalDice(dice),
    poolSize: dice.length,
    difficulty: diff,
    successes,
    tens,
    margin,
    label,
    hasCriticalPair,
  };
}

export function performLaunchRoll(
  input: LaunchPoolInput & { difficulty: number },
  random: () => number = Math.random,
): LaunchRollOutcome {
  const poolSize = buildLaunchPoolSize(input);
  const dice = rollLaunchDice(poolSize, random);
  return scoreLaunchRoll(dice, input.difficulty);
}

/** Display line under the successes count. */
export function formatLaunchResultHeadline(outcome: LaunchRollOutcome): string {
  if (outcome.label === "Total Failure") return "TOTAL FAILURE";
  if (outcome.label === "Critical Win") {
    return `CRITICAL WIN +${Math.max(0, outcome.margin)}`;
  }
  if (outcome.label === "Win") {
    return `WIN +${Math.max(0, outcome.margin)}`;
  }
  return `FAILURE (−${Math.abs(outcome.margin)})`;
}
