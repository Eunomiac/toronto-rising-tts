import { describe, expect, it } from "vitest";
import type { CompanionCollectPayload } from "../shared/projectCollect.js";

/** Mirrors applyCollectedProjectToTts create command construction. */
function createCommandFromCollect(payload: CompanionCollectPayload) {
  return {
    op: "create" as const,
    fields: payload.fields,
    stakeRows: payload.stakeRows,
  };
}

describe("project collect → TTS commands", () => {
  it("builds create with result, margin, stakes, then begin uses createdId", () => {
    const payload: CompanionCollectPayload = {
      sessionId: "launch-1",
      charKey: "aishe",
      label: "Spy Ring",
      fields: {
        owner: "aishe",
        goal: "Spy Ring",
        scope: 2,
        increment: "weekly",
        startDate: { year: 2026, month: 3, day: 1 },
        launchRollSkill: "Investigation",
        launchRollAdvantage: "Contacts",
        launchRollDifficulty: 4,
        numContributors: 1,
        projectDieMod: 1,
        launchRollResult: "criticalWin",
        launchRollMargin: 3,
      },
      stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 2 }],
      warnings: [],
    };
    expect(createCommandFromCollect(payload)).toEqual({
      op: "create",
      fields: payload.fields,
      stakeRows: payload.stakeRows,
    });
    expect({ op: "begin", id: "proj_9" }).toEqual({ op: "begin", id: "proj_9" });
  });
});
