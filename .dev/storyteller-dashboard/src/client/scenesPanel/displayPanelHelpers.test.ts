import { describe, expect, it } from "vitest";
import { broadcastLabel, canDeleteBroadcast, hasBroadcastText } from "./displayPanelHelpers.js";

describe("displayPanelHelpers", () => {
  it("labels a saved row by title, else the first body line", () => {
    expect(broadcastLabel({ id: "1", title: " Wake ", body: "ignored" })).toBe("Wake");
    expect(broadcastLabel({ id: "2", body: "\nFirst line\nSecond" })).toBe("First line");
    expect(broadcastLabel({ id: "3" })).toBe("(untitled)");
  });

  it("requires title or body text before SAVE / BROADCAST", () => {
    expect(hasBroadcastText("", "")).toBe(false);
    expect(hasBroadcastText("  ", "\n")).toBe(false);
    expect(hasBroadcastText("Hi", "")).toBe(true);
    expect(hasBroadcastText("", "Body")).toBe(true);
  });

  it("enables DELETE only for a selected saved id", () => {
    const saved = [{ id: "a", title: "One" }, { id: "b", body: "Two" }];
    expect(canDeleteBroadcast(null, saved)).toBe(false);
    expect(canDeleteBroadcast("missing", saved)).toBe(false);
    expect(canDeleteBroadcast("b", saved)).toBe(true);
  });
});
