import { describe, expect, it } from "vitest";
import { hungerFrenzyCue } from "./hungerFrenzyCue";

describe("hungerFrenzyCue", () => {
  it("hides below the thresholds", () => {
    expect(hungerFrenzyCue(2, false)).toBeNull();
    expect(hungerFrenzyCue(2, true)).toBeNull();
    expect(hungerFrenzyCue(3, false)).toBeNull();
  });

  it("shows tier 1 at hunger 4, or 3 with sensitivity", () => {
    expect(hungerFrenzyCue(4, false)?.tier).toBe(1);
    expect(hungerFrenzyCue(3, true)?.tier).toBe(1);
    expect(hungerFrenzyCue(3, true)?.lines).toHaveLength(3);
  });

  it("shows tier 2 at hunger 5, or 4 with sensitivity", () => {
    expect(hungerFrenzyCue(5, false)?.tier).toBe(2);
    expect(hungerFrenzyCue(4, true)?.tier).toBe(2);
    expect(hungerFrenzyCue(4, true)?.lines).toHaveLength(4);
    expect(hungerFrenzyCue(5, true)?.digit).toBe(5);
  });
});
