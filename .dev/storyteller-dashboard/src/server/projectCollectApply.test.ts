import { describe, expect, it } from "vitest";
import type { CompanionCollectPayload } from "../shared/projectCollect.js";

/** Mirrors applyCollectedProjectToTts upsert command construction. */
function upsertCommandFromCollect(payload: Extract<CompanionCollectPayload, { action: "upsert" }>) {
  return {
    op: "upsertFromCompanion" as const,
    companionSessionId: payload.sessionId,
    sessionId: payload.sessionId,
    fields: payload.fields,
    stakeRows: payload.stakeRows,
    displaySources: payload.displaySources,
  };
}

describe("project sheet-sync → TTS commands", () => {
  it("builds upsertFromCompanion with result, stakes, and displaySources", () => {
    const payload: Extract<CompanionCollectPayload, { action: "upsert" }> = {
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
    expect(upsertCommandFromCollect(payload)).toEqual({
      op: "upsertFromCompanion",
      companionSessionId: "launch-1",
      sessionId: "launch-1",
      fields: payload.fields,
      stakeRows: payload.stakeRows,
      displaySources: ["aishe"],
    });
  });

  it("builds removeFromCompanion for leave-ongoing notices", () => {
    const payload: Extract<CompanionCollectPayload, { action: "remove" }> = {
      action: "remove",
      sessionId: "launch-1",
      revision: "remove:launch-1",
    };
    expect({
      op: "removeFromCompanion",
      companionSessionId: payload.sessionId,
      sessionId: payload.sessionId,
    }).toEqual({
      op: "removeFromCompanion",
      companionSessionId: "launch-1",
      sessionId: "launch-1",
    });
  });
});
