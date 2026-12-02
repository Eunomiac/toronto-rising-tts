/** Project Launch roll math (R21). Normal dice only — no hunger. */

export type LaunchDieFace = "blank" | "success" | "crit";

export type LaunchDieResult = {
  /** Raw d10 value 1–10. */
  value: number;
  face: LaunchDieFace;
};

export type LaunchResultLabel = "Critical Win" | "Win" | "Failure";

export type LaunchRollOutcome = {
  dice: LaunchDieResult[];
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

export function scoreLaunchRoll(
  dice: readonly LaunchDieResult[],
  difficulty: number,
): LaunchRollOutcome {
  const { successes, tens, hasCriticalPair } = countLaunchSuccesses(dice);
  const diff = Math.max(0, Math.floor(difficulty));
  const margin = successes - diff;
  let label: LaunchResultLabel;
  if (hasCriticalPair) label = "Critical Win";
  else if (margin >= 0) label = "Win";
  else label = "Failure";

  return {
    dice: [...dice],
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
