import { describe, expect, it } from "vitest";
import {
  emptyProjectCollectQueue,
  normalizeCompanionCollectPayload,
  normalizeProjectCollectQueue,
  type CompanionCollectPayload,
} from "./projectCollect.js";

const sample = (): Extract<CompanionCollectPayload, { action: "upsert" }> => ({
  action: "upsert",
  sessionId: "launch-1",
  charKey: "aishe",
  label: "Spy Ring",
  revision: "rev-1",
  displaySources: ["aishe"],
  fields: {
    owner: "aishe",
    goal: "Spy Ring",
    scope: 2,
    increment: "weekly",
    incrementNum: 2,
    startDate: { year: 2026, month: 3, day: 1 },
    launchRollSkill: "Investigation",
    launchRollAdvantage: "Contacts",
    launchRollDifficulty: 4,
    numContributors: 1,
    projectDieMod: 1,
    launchRollResult: "win",
    launchRollMargin: 2,
  },
  stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 2 }],
  warnings: [],
});

describe("projectCollect queue", () => {
  it("starts empty", () => {
    expect(emptyProjectCollectQueue().entries).toEqual([]);
  });

  it("normalizes durable queue rows", () => {
    const next = normalizeProjectCollectQueue({
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
      entries: [{
        ...sample(),
        id: "launch-1",
        collectedAt: "2026-01-02T00:00:00.000Z",
        companionAcked: true,
      }],
    });
    expect(next.entries).toHaveLength(1);
    expect(next.entries[0]).toMatchObject({
      action: "upsert",
      sessionId: "launch-1",
      label: "Spy Ring",
      companionAcked: true,
      fields: { launchRollResult: "win", increment: "weekly" },
    });
  });

  it("normalizes remove notices", () => {
    expect(normalizeCompanionCollectPayload({
      action: "remove",
      sessionId: "launch-1",
      revision: "remove:1",
    })).toEqual({
      action: "remove",
      sessionId: "launch-1",
      revision: "remove:1",
    });
  });

  it("drops malformed entries", () => {
    const next = normalizeProjectCollectQueue({
      entries: [{ sessionId: "x" }, sample()],
    });
    expect(next.entries.map((row) => row.sessionId)).toEqual(["launch-1"]);
  });
});
