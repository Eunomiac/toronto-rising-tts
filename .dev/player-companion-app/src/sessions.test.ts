import { describe, expect, it } from "vitest";
import {
  approveComplete,
  emptyProjectDraft,
  endDateFrom,
  libraryRowNeedsPlayerAction,
  waitingOnPlayer,
  type LibrarySession,
} from "./sessions";

function projectRow(stage: LibrarySession["stage"], extras: Partial<LibrarySession> = {}): LibrarySession {
  return {
    id: "p1",
    charKey: "aishe",
    kind: "project-launch",
    stage,
    subject: {
      rollId: "",
      color: "",
      rollType: "project-launch",
      playerLabel: "Aishe",
      margin: 0,
    },
    draft: emptyProjectDraft("Secure the haven", "aishe"),
    status: "open",
    finalTotal: null,
    join: { role: "player", token: "tok" },
    ...extras,
  };
}

describe("library token", () => {
  it("flashes only when this character can flip a card", () => {
    expect(waitingOnPlayer({ mode: "stop", ended: false })).toBe(true);
    expect(waitingOnPlayer({ mode: "confirm", ended: false })).toBe(false);
  });

  it("treats ready projects as actionable for flash hints", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("draft"), "aishe")).toBe(false);
    expect(libraryRowNeedsPlayerAction(projectRow("ready"), "aishe")).toBe(true);
    expect(libraryRowNeedsPlayerAction(projectRow("ready"), "storyteller")).toBe(true);
  });

  it("flashes returned drafts for the owning player only", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("returned"), "aishe")).toBe(true);
    expect(libraryRowNeedsPlayerAction(projectRow("returned"), "rashid")).toBe(false);
    expect(libraryRowNeedsPlayerAction(projectRow("returned"), "storyteller")).toBe(false);
  });

  it("flashes for-review projects for the Storyteller only", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("for-review"), "storyteller")).toBe(true);
    expect(libraryRowNeedsPlayerAction(projectRow("for-review"), "aishe")).toBe(false);
  });

  it("flashes stake projects using stake attention rules", () => {
    const stakeRow = projectRow("stake", {
      finalTotal: 1,
      draft: {
        ...emptyProjectDraft("Secure the haven", "aishe"),
        scope: 2,
        pcContributors: ["aishe", "rashid"],
        stakeRows: [{ source: "aishe", name: "Allies", focus: "", qty: 3 }],
      },
    });
    expect(libraryRowNeedsPlayerAction(stakeRow, "aishe")).toBe(false);
    expect(libraryRowNeedsPlayerAction(stakeRow, "rashid")).toBe(true);
  });

  it("treats open Complications decks as player-owned", () => {
    const deck = projectRow("complications", { deckRoomId: "room-1" });
    expect(libraryRowNeedsPlayerAction(deck, "aishe")).toBe(true);
    expect(libraryRowNeedsPlayerAction(deck, "storyteller")).toBe(false);
    expect(libraryRowNeedsPlayerAction(deck, "rashid")).toBe(false);
  });
});

describe("approve and endDate", () => {
  it("gates Approve on rewards and advantage", () => {
    const draft = {
      ...emptyProjectDraft("T", "aishe"),
      goal: "G",
      incrementUnit: "weeks" as const,
      startDate: { year: 2026, month: 1, day: 1 },
      scope: 2,
      difficulty: 4,
      launchSkill: "awareness",
      launchAdvantage: "Allies",
      rewards: "Dots",
      pcContributors: ["aishe" as const],
    };
    expect(approveComplete(draft)).toBe(true);
    expect(approveComplete({ ...draft, rewards: "" })).toBe(false);
  });

  it("adds die blocks of months from startDate", () => {
    expect(endDateFrom({
      startDate: { year: 2026, month: 1, day: 10 },
      incrementUnit: "months",
      incrementNum: 1,
      projectDie: 2,
      projectDieModifier: 0,
    })).toEqual({ year: 2026, month: 3, day: 10 });
  });
});
