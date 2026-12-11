/** Seat hunger-frenzy droplet cue (Storyteller Dashboard). */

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
  digit: number;
  lines: readonly string[];
};

/**
 * Tier 2 when Hunger is 5, or 4 with HungerSensitivity.
 * Tier 1 when Hunger is 4, or 3 with HungerSensitivity (and not already tier 2).
 */
export function hungerFrenzyCue(
  hunger: number,
  hungerSensitivityActive: boolean,
): HungerFrenzyCue | null {
  const h = Math.max(0, Math.floor(Number(hunger) || 0));
  const sensitive = hungerSensitivityActive === true;
  let tier: HungerFrenzyTier = 0;
  if (h >= 5 || (h >= 4 && sensitive)) tier = 2;
  else if (h >= 4 || (h >= 3 && sensitive)) tier = 1;
  if (tier === 0) return null;
  return {
    tier,
    digit: h,
    lines: tier === 2 ? TIER2_LINES : TIER1_LINES,
  };
}
