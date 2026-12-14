import { describe, expect, it } from "vitest";
import { effectiveHunger, hungerFrenzyCue } from "./hungerFrenzyCue";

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
