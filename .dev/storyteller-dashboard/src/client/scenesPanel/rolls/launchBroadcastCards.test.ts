import { describe, expect, it } from "vitest";
import { stableLaunchBroadcastOrder } from "./launchBroadcastCards.js";

describe("stableLaunchBroadcastOrder", () => {
  it("keeps existing cards in place and appends newcomers", () => {
    expect(stableLaunchBroadcastOrder(["a", "b", "c"], ["c", "a", "d", "b"])).toEqual(["a", "b", "c", "d"]);
  });

  it("shifts later cards up only when an earlier card is removed", () => {
    expect(stableLaunchBroadcastOrder(["a", "b", "c"], ["c", "a"])).toEqual(["a", "c"]);
  });
});
