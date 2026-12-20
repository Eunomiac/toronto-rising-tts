import { describe, expect, it } from "vitest";
import {
  collectQueueDetail,
  liveBadgeText,
  offlineQueueDetail
} from "./badgeCopy";
import type { ProjectCollectQueueEntry } from "../../shared/projectCollect";
import type { OfflineOp } from "../../shared/ttsOffline";

const collect = (overrides: Partial<ProjectCollectQueueEntry> = {}): ProjectCollectQueueEntry => ({
  action: "upsert",
  sessionId: "launch-1",
  charKey: "aishe",
  label: "Seduce a Herd",
  revision: "rev-1",
  displaySources: ["aishe"],
  fields: {
    owner: "aishe",
    goal: "Seduce a Herd",
    scope: 1,
    increment: "weekly",
    startDate: { year: 2026, month: 10, day: 4 },
    launchRollSkill: "Persuasion",
    launchRollAdvantage: "",
    launchRollDifficulty: 3,
    numContributors: 1,
    projectDieMod: 0,
    launchRollResult: "win",
    launchRollMargin: 1
  },
  stakeRows: [],
  warnings: [],
  id: "launch-1",
  collectedAt: "2026-12-20T18:00:00.000Z",
  companionAcked: false,
  ...overrides
});

describe("liveBadgeText", () => {
  it("names Companion writes and Dashboard edits separately", () => {
    expect(liveBadgeText(true, 1, 0)).toBe(
      "Live from Tabletop Simulator · 1 Companion project waiting to write"
    );
    expect(liveBadgeText(true, 0, 2)).toBe(
      "Live from Tabletop Simulator · 2 Dashboard edits waiting to send"
    );
    expect(liveBadgeText(false, 1, 1)).toBe(
      "Tabletop Simulator offline · 1 Companion project waiting to write · 1 Dashboard edit waiting to send"
    );
  });
});

describe("queue detail lines", () => {
  it("uses the Project label for Companion writes", () => {
    expect(collectQueueDetail(collect())).toBe("Seduce a Herd — write this Project onto the table");
    expect(collectQueueDetail({
      action: "remove",
      sessionId: "launch-1",
      revision: "rev-2",
      label: "Seduce a Herd",
      id: "launch-1",
      collectedAt: "2026-12-20T18:00:00.000Z",
      companionAcked: false
    })).toBe("Seduce a Herd — remove this Project from the table");
  });

  it("names a Dashboard edit by domain and op", () => {
    const op: OfflineOp = {
      id: "op-1",
      domain: "pc",
      op: "hunger",
      payload: {},
      createdAt: "2026-12-20T18:00:00.000Z"
    };
    expect(offlineQueueDetail(op)).toBe("pc hunger");
  });
});
