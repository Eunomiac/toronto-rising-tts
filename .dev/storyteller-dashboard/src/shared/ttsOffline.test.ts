import { describe, expect, it } from "vitest";
import {
  deepMergeOverlay,
  emptyOfflineQueue,
  normalizeOfflineQueue
} from "./ttsOffline.js";

describe("ttsOffline shared helpers", () => {
  it("normalizes a missing queue file to empty", () => {
    const queue = normalizeOfflineQueue(null);
    expect(queue.ops).toEqual([]);
    expect(queue.gameStateOverlay).toEqual({});
    expect(queue.version).toBe(1);
  });

  it("keeps well-formed ops and drops bad rows", () => {
    const queue = normalizeOfflineQueue({
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
      ops: [
        { id: "a", domain: "pc", op: "hunger", payload: { op: "hunger" }, createdAt: "2026-01-01T00:00:00.000Z" },
        { id: "bad", domain: "rolls", op: "confirm", payload: {}, createdAt: "x" },
        { nope: true }
      ],
      gameStateOverlay: { sessionName: "Night One" }
    });
    expect(queue.ops).toHaveLength(1);
    expect(queue.ops[0]?.op).toBe("hunger");
    expect(queue.gameStateOverlay).toEqual({ sessionName: "Night One" });
  });

  it("deep-merges overlay patches and deletes on null", () => {
    const merged = deepMergeOverlay(
      { playerData: { p1: { stats: { hunger: 1, badges: { strength: 1 } } } }, sessionName: "A" },
      { playerData: { p1: { stats: { hunger: 3, badges: { strength: null } } } }, sessionName: "B" }
    );
    expect(merged).toEqual({
      playerData: { p1: { stats: { hunger: 3, badges: {} } } },
      sessionName: "B"
    });
  });

  it("emptyOfflineQueue starts with no ops", () => {
    expect(emptyOfflineQueue(() => new Date("2026-06-01T12:00:00.000Z")).updatedAt).toBe("2026-06-01T12:00:00.000Z");
  });
});
