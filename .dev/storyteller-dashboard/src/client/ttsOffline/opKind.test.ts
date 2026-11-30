import { describe, expect, it } from "vitest";
import { pcOpKind, projectsOpKind, rollsOpKind, scenesOpKind } from "./opKind.js";

describe("offline op kinds", () => {
  it("marks live game actions as action", () => {
    expect(pcOpKind("initiateRoll")).toBe("action");
    expect(pcOpKind("autoSeat")).toBe("action");
    expect(scenesOpKind("playScene")).toBe("action");
    expect(scenesOpKind("stage")).toBe("action");
    expect(projectsOpKind("launchRoll")).toBe("action");
    expect(rollsOpKind("confirm")).toBe("action");
  });

  it("marks durable data edits as data", () => {
    expect(pcOpKind("hunger")).toBe("data");
    expect(pcOpKind("dotDelta")).toBe("data");
    expect(pcOpKind("mergePlayerData")).toBe("data");
    expect(scenesOpKind("sessionName")).toBe("data");
    expect(scenesOpKind("npcTracker")).toBe("data");
    expect(scenesOpKind("location")).toBe("data");
    expect(projectsOpKind("create")).toBe("data");
    expect(projectsOpKind("complete")).toBe("data");
  });
});
