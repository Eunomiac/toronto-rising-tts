import { describe, expect, it } from "vitest";
import { hungerCueSourceForSeat, stainedSeatsForReminders } from "./playAsSeatCues";

describe("hungerCueSourceForSeat", () => {
  it("uses the portrayed NPC Hunger instead of the player's sheet", () => {
    expect(hungerCueSourceForSeat(
      { kind: "pc", playedBy: "Aishe", characterKey: "lucius", color: "Pink" },
      { hunger: 1, hungerSensitivity: false, charKey: "aishe" },
      { lucius: { healthSup: 0, healthAgg: 0, wpSup: 0, wpAgg: 0, hunger: 4, rage: 0 } },
      { lucius: { conditions: [{ id: "HungerSensitivity", label: "Hunger Sensitivity", type: "ui" }], manual: [], statChanges: {}, rollFeatures: {} } }
    )).toEqual({ hunger: 4, hungerSensitivity: true, charKey: "lucius" });
  });

  it("keeps the player's own Hunger when they are themselves", () => {
    expect(hungerCueSourceForSeat(
      { kind: "pc", characterKey: "aishe", color: "Pink" },
      { hunger: 2, hungerSensitivity: true, charKey: "aishe" },
      {},
      {}
    )).toEqual({ hunger: 2, hungerSensitivity: true, charKey: "aishe" });
  });
});

describe("stainedSeatsForReminders", () => {
  it("lists a portrayed NPC with stains and ignores the player's own stains", () => {
    expect(stainedSeatsForReminders(
      [{ kind: "pc", color: "Pink", playedBy: "Aishe", characterKey: "lucius", name: "Lucius" }],
      [{ color: "Pink", charName: "Aishe", humanity: { base: 7, temp: 0, disabled: 0, superficial: 0, aggravated: 0, stains: 2 } }],
      { lucius: { healthSup: 0, healthAgg: 0, wpSup: 0, wpAgg: 0, hunger: 1, rage: 0, stains: 1 } }
    )).toEqual([{ color: "Pink", name: "Lucius" }]);
  });
});
