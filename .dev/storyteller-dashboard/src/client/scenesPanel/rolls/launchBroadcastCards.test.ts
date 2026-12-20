import { describe, expect, it } from "vitest";
import {
  launchBroadcastEffectsLabel,
  launchBroadcastOutcome,
  launchBroadcastProjectResult,
  launchBroadcastResultClass,
  launchBroadcastSeatLetter,
  stableLaunchBroadcastOrder
} from "./launchBroadcastCards.js";

describe("stableLaunchBroadcastOrder", () => {
  it("keeps existing cards in place and appends newcomers", () => {
    expect(stableLaunchBroadcastOrder(["a", "b", "c"], ["c", "a", "d", "b"])).toEqual(["a", "b", "c", "d"]);
  });

  it("shifts later cards up only when an earlier card is removed", () => {
    expect(stableLaunchBroadcastOrder(["a", "b", "c"], ["c", "a"])).toEqual(["a", "c"]);
  });
});

describe("launch Broadcast card labels", () => {
  it("uses the Deck-adjusted outcome when the Complications deck was played", () => {
    expect(launchBroadcastOutcome({
      deckPlayed: true,
      initialOutcome: "FAILURE",
      adjustedOutcome: "WIN"
    })).toBe("WIN");
  });

  it("maps launch results onto the card color classes", () => {
    expect(launchBroadcastResultClass("FAILURE")).toBe("failure");
    expect(launchBroadcastResultClass("TOTAL FAILURE")).toBe("failure");
    expect(launchBroadcastResultClass("WIN")).toBe("win");
    expect(launchBroadcastResultClass("CRITICAL WIN")).toBe("critical");
  });

  it("names the project result and omits a zero-effect label", () => {
    expect(launchBroadcastProjectResult({ settlement: "collapsed" })).toBe("COLLAPSED");
    expect(launchBroadcastProjectResult({ settlement: "launched" })).toBe("LAUNCHED");
    expect(launchBroadcastProjectResult({ settlement: "launched", completedAlready: true })).toBe("COMPLETED");
    expect(launchBroadcastEffectsLabel(0)).toBeNull();
    expect(launchBroadcastEffectsLabel(1)).toBe("1 effect");
    expect(launchBroadcastEffectsLabel(2)).toBe("2 effects");
  });

  it("shows one upright seat letter for each PC", () => {
    expect(launchBroadcastSeatLetter("lordLucien", "Lord Lucien")).toBe("L");
    expect(launchBroadcastSeatLetter("rashid", "Rashid")).toBe("R");
    expect(launchBroadcastSeatLetter("aishe", "Aishe")).toBe("A");
    expect(launchBroadcastSeatLetter("fomorach", "Fomórach")).toBe("F");
    expect(launchBroadcastSeatLetter("blackCaesar", "Black Caesar")).toBe("C");
  });
});
