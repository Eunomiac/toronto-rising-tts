/** Seat hunger-frenzy cue (Storyteller Dashboard). */

export type HungerFrenzyTier = 0 | 1 | 2;

const TIER1_LINES = [
  "Sight of Open Wound: vs. 2",
  "Overpowering Smell of Blood: vs. 2",
  "Taste of Blood: vs. 3",
] as const;

const TIER2_LINES = [
  ...TIER1_LINES,
  "Fail a Rouse Check: vs. 4",
] as const;

export type HungerFrenzyCue = {
  tier: HungerFrenzyTier;
  /** Raw Hunger on the sheet (not raised by HungerSensitivity). */
  digit: number;
  /** Hunger used for frenzy difficulty tiers and portrait pulse (HungerSensitivity adds +1). */
  effectiveHunger: number;
  lines: readonly string[];
};

/** Sheet Hunger plus one when HungerSensitivity is active, capped at 5. */
export function effectiveHunger(hunger: number, hungerSensitivityActive: boolean): number {
  const h = Math.max(0, Math.floor(Number(hunger) || 0));
  return Math.min(5, h + (hungerSensitivityActive === true ? 1 : 0));
}

/**
 * Tier 2 when effective Hunger is 5 (Hunger 5, or 4 with HungerSensitivity).
 * Tier 1 when effective Hunger is 4 (Hunger 4, or 3 with HungerSensitivity).
 */
export function hungerFrenzyCue(
  hunger: number,
  hungerSensitivityActive: boolean,
): HungerFrenzyCue | null {
  const h = Math.max(0, Math.floor(Number(hunger) || 0));
  const effective = effectiveHunger(h, hungerSensitivityActive);
  let tier: HungerFrenzyTier = 0;
  if (effective >= 5) tier = 2;
  else if (effective >= 4) tier = 1;
  if (tier === 0) return null;
  return {
    tier,
    digit: h,
    effectiveHunger: effective,
    lines: tier === 2 ? TIER2_LINES : TIER1_LINES,
  };
}
