import { describe, expect, it } from "vitest";
import {
  effectiveHunger,
  hasStarvingDecay,
  hungerFrenzyCue,
  showsHungryIndicator,
  STARVING_DECAY_NOTE,
  starvingDecayNote
} from "./hungerFrenzyCue";

describe("effectiveHunger", () => {
  it("adds one when HungerSensitivity is active, capped at 5", () => {
    expect(effectiveHunger(3, false)).toBe(3);
    expect(effectiveHunger(3, true)).toBe(4);
    expect(effectiveHunger(5, true)).toBe(5);
  });
});

describe("hungerFrenzyCue", () => {
  it("hides below the thresholds", () => {
    expect(hungerFrenzyCue(2, false)).toBeNull();
    expect(hungerFrenzyCue(2, true)).toBeNull();
    expect(hungerFrenzyCue(3, false)).toBeNull();
  });

  it("shows tier 1 at hunger 4, or 3 with sensitivity", () => {
    expect(hungerFrenzyCue(4, false)?.tier).toBe(1);
    expect(hungerFrenzyCue(3, true)?.tier).toBe(1);
    expect(hungerFrenzyCue(3, true)?.effectiveHunger).toBe(4);
    expect(hungerFrenzyCue(3, true)?.lines).toHaveLength(3);
  });

  it("shows tier 2 at hunger 5, or 4 with sensitivity", () => {
    expect(hungerFrenzyCue(5, false)?.tier).toBe(2);
    expect(hungerFrenzyCue(4, true)?.tier).toBe(2);
    expect(hungerFrenzyCue(4, true)?.effectiveHunger).toBe(5);
    expect(hungerFrenzyCue(4, true)?.lines).toHaveLength(4);
    expect(hungerFrenzyCue(5, true)?.digit).toBe(5);
  });
});

describe("Starving Decay hungry mark", () => {
  it("belongs to Fomorach only", () => {
    expect(hasStarvingDecay("fomorach")).toBe(true);
    expect(hasStarvingDecay("aishe")).toBe(false);
  });

  it("shows the hungry droplet at Hunger 3 for Starving Decay, without raising frenzy lines", () => {
    expect(showsHungryIndicator(3, false, true)).toBe(true);
    expect(showsHungryIndicator(3, false, false)).toBe(false);
    expect(showsHungryIndicator(2, false, true)).toBe(false);
    expect(hungerFrenzyCue(3, false)).toBeNull();
  });

  it("adds the Starving Decay note at Hunger 3 through 5", () => {
    expect(starvingDecayNote(2, true)).toBeNull();
    expect(starvingDecayNote(3, true)).toBe(STARVING_DECAY_NOTE);
    expect(starvingDecayNote(5, true)).toBe(STARVING_DECAY_NOTE);
    expect(starvingDecayNote(4, false)).toBeNull();
  });
});
