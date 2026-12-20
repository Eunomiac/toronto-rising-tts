/** Project Rush contest math. Goal roll ignores critical pairs; Project Die counts them. */

import {
  countLaunchSuccesses,
  faceForValue,
  markPairedCriticalDice,
  rollLaunchDice,
  type LaunchDieResult,
} from "./launchRoll";
import {
  endDateFrom,
  remainingProjectDie,
  type CharacterKey,
  type ProjectDate,
  type ProjectDraft,
} from "../worker/sessions";

export type RushDieRoll = {
  dice: LaunchDieResult[];
  pairedCrit: boolean[];
  poolSize: number;
  successes: number;
  tens: number;
};

export type RushResultKind =
  | "tie"
  | "failCritical"
  | "failWin"
  | "advance"
  | "complete";

export type RushUnlock = {
  player: CharacterKey;
  modifier: number;
  source: string;
};

export type RushAttempt = {
  rusherKey: CharacterKey;
  modifier: number;
  confirmed?: boolean;
  collapsed?: boolean;
  goal: RushDieRoll | null;
  die: RushDieRoll | null;
  delta: number | null;
  kind: RushResultKind | null;
  originalEndDate: ProjectDate | null;
  newEndDate: ProjectDate | null;
  originalDie: number | null;
  newDie: number | null;
  completedOn: ProjectDate | null;
};

export function countGoalSuccesses(dice: readonly LaunchDieResult[]): {
  successes: number;
  tens: number;
} {
  let successes = 0;
  let tens = 0;
  for (const die of dice) {
    if (die.value >= 10) {
      tens += 1;
      successes += 1;
    } else if (die.value >= 6) {
      successes += 1;
    }
  }
  return { successes, tens };
}

export function rollGoalDice(poolSize: number, random: () => number = Math.random): RushDieRoll {
  const dice = rollLaunchDice(poolSize, random);
  const { successes, tens } = countGoalSuccesses(dice);
  return {
    dice,
    pairedCrit: dice.map(() => false),
    poolSize: dice.length,
    successes,
    tens,
  };
}

export function rollProjectDie(poolSize: number, random: () => number = Math.random): RushDieRoll {
  const dice = rollLaunchDice(poolSize, random);
  const { successes, tens } = countLaunchSuccesses(dice);
  return {
    dice,
    pairedCrit: markPairedCriticalDice(dice),
    poolSize: dice.length,
    successes,
    tens,
  };
}

/** A guest permission changes who rolls, never how many dice were used at Launch. */
export function rushPoolSize(launchPoolSize: number): number {
  return Math.max(0, Math.floor(launchPoolSize));
}

export function rushDieBonus(draft: Pick<ProjectDraft, "rushDieBonus"> | null | undefined): number {
  return Math.max(0, Math.floor(draft?.rushDieBonus ?? 0));
}

export function applyRushDieBonus(die: RushDieRoll, bonus: number): RushDieRoll {
  const extra = Math.max(0, Math.floor(bonus || 0));
  if (extra === 0) return die;
  return { ...die, successes: die.successes + extra };
}

export function rushButtonLabel(bonus: number): string {
  const extra = Math.max(0, Math.floor(bonus || 0));
  return extra > 0 ? `Rush +${extra}` : "Rush";
}

export function rushAttemptIsOpen(attempt: { confirmed?: boolean } | null | undefined): boolean {
  return Boolean(attempt) && attempt?.confirmed !== true;
}

export function launchWasCriticalWin(draft: Pick<ProjectDraft, "reviewLaunchOutcome" | "launchOutcome">, resultLabel?: string): boolean {
  if (resultLabel?.toLowerCase() === "critical win") return true;
  const label = (
    draft.reviewLaunchOutcome?.label
    || draft.launchOutcome?.label
    || resultLabel
    || ""
  ).toLowerCase();
  return label.includes("critical");
}

export function resolveRushKind(
  delta: number,
  criticalLaunch: boolean,
  remainingAfter: number,
): RushResultKind {
  if (delta === 0) return "tie";
  if (delta < 0) return criticalLaunch ? "failCritical" : "failWin";
  return remainingAfter <= 0 ? "complete" : "advance";
}

export function applyRushSuccess(
  draft: ProjectDraft,
  delta: number,
  presentDay: ProjectDate,
): {
  draft: ProjectDraft;
  originalDie: number;
  newDie: number;
  originalEndDate: ProjectDate | null;
  newEndDate: ProjectDate | null;
  completed: boolean;
} {
  const originalDie = remainingProjectDie(draft, presentDay);
  const applied = Math.min(Math.max(0, Math.floor(delta)), originalDie);
  const originalEndDate = endDateFrom(draft);
  const next: ProjectDraft = {
    ...draft,
    projectDieModifier: (draft.projectDieModifier ?? 0) - applied,
    endDateOverride: null,
  };
  const newDie = remainingProjectDie(next, presentDay);
  const completed = newDie <= 0;
  const withOverride = completed
    ? { ...next, projectDieModifier: -draft.projectDie, endDateOverride: { ...presentDay } }
    : next;
  return {
    draft: withOverride,
    originalDie,
    newDie,
    originalEndDate,
    newEndDate: endDateFrom(withOverride),
    completed,
  };
}

export function rushUnlockFor(
  draft: Pick<ProjectDraft, "rushUnlocks"> | undefined,
  player: string,
): RushUnlock | undefined {
  return draft?.rushUnlocks?.find((row) => row.player === player);
}

export function canRushProject(
  draft: ProjectDraft | undefined,
  ownerKey: string,
  player: string,
): boolean {
  if (!draft) return false;
  if (rushAttemptIsOpen(draft.rushAttempt) && draft.rushAttempt?.rusherKey !== player) return false;
  if (player === ownerKey) return true;
  return Boolean(rushUnlockFor(draft, player));
}

export { faceForValue };
