import { describe, expect, it } from "vitest";
import {
  approveComplete,
  emptyProjectDraft,
  endDateFrom,
  isProjectDue,
  libraryRowNeedsPlayerAction,
  ongoingProgressFilled,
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

  it("treats ready projects as player-only flash hints", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("draft"), "aishe")).toBe(false);
    expect(libraryRowNeedsPlayerAction(projectRow("ready"), "aishe")).toBe(true);
    expect(libraryRowNeedsPlayerAction(projectRow("ready"), "storyteller")).toBe(false);
  });

  it("flashes returned drafts for the owning player only", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("returned"), "aishe")).toBe(true);
    expect(libraryRowNeedsPlayerAction(projectRow("returned"), "rashid")).toBe(false);
    expect(libraryRowNeedsPlayerAction(projectRow("returned"), "storyteller")).toBe(false);
  });

  it("flashes submitted and for-review projects for the Storyteller only", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("submitted"), "storyteller")).toBe(true);
    expect(libraryRowNeedsPlayerAction(projectRow("submitted"), "aishe")).toBe(false);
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

  it("fills ongoing progress from present day elapsed increments", () => {
    const draft = {
      startDate: { year: 2026, month: 1, day: 15 },
      incrementUnit: "months" as const,
      incrementNum: 1,
      projectDie: 10,
      projectDieModifier: 0,
      endDateOverride: null,
    };
    expect(ongoingProgressFilled(draft, { year: 2026, month: 1, day: 15 })).toBe(0);
    expect(ongoingProgressFilled(draft, { year: 2026, month: 9, day: 22 })).toBe(8);
    expect(isProjectDue(draft, { year: 2026, month: 9, day: 22 })).toBe(false);
    expect(isProjectDue(draft, { year: 2026, month: 11, day: 15 })).toBe(true);
    expect(ongoingProgressFilled(draft, { year: 2026, month: 11, day: 30 })).toBe(10);
  });

  it("keeps a future end date Ongoing", () => {
    const futureEnd = {
      startDate: { year: 2026, month: 9, day: 1 },
      incrementUnit: "months" as const,
      incrementNum: 1,
      projectDie: 10,
      projectDieModifier: 0,
      endDateOverride: null,
    };
    expect(isProjectDue(futureEnd, { year: 2026, month: 9, day: 22 })).toBe(false);
  });
});

describe("isCompletedProject (pin 32)", () => {
  it("does not treat legacy finished Critical Win as Complete when end date is still ahead", async () => {
    const { isCompletedProject, emptyProjectDraft, endDateFrom, normalizeSession } =
      await import("../worker/sessions");
    const present = { year: 2026, month: 9, day: 22 };
    // Zero remaining die → end equals start; Nov 6 is still after Sept 22.
    const nov6Draft = {
      ...emptyProjectDraft("Legacy Crit", "lordLucien"),
      startDate: { year: 2026, month: 11, day: 6 },
      incrementUnit: "months" as const,
      incrementNum: 1,
      projectDie: 0,
      projectDieModifier: 0,
    };
    expect(endDateFrom(nov6Draft)).toEqual({ year: 2026, month: 11, day: 6 });
    expect(isProjectDue(nov6Draft, present)).toBe(false);
    expect(isCompletedProject({ status: "finished", stage: "ongoing", draft: nov6Draft }, present)).toBe(false);
    expect(isCompletedProject({
      status: "finished",
      stage: "ongoing",
      draft: { ...nov6Draft, startDate: { year: 2025, month: 1, day: 1 }, projectDie: 1 },
    }, present)).toBe(true);

    const normalized = normalizeSession({
      id: "legacy-crit",
      charKey: "lordLucien",
      kind: "project-launch",
      stage: "collected-pending",
      subject: {
        rollId: "legacy-crit",
        color: "Brown",
        rollType: "project-launch",
        playerLabel: "Lord Lucien",
        margin: 3,
        result: "Critical Win",
      },
      draft: nov6Draft,
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "finished",
      finalTotal: 3,
      createdAt: 1,
    });
    expect(normalized.stage).toBe("ongoing");
    expect(normalized.status).toBe("open");
    expect(isCompletedProject(normalized, present)).toBe(false);
  });
});

describe("post-Complications resolution", () => {
  it("routes negative margin to abandon-only failure", async () => {
    const { resolveProjectAfterComplications } = await import("../worker/sessions");
    expect(
      resolveProjectAfterComplications({ adjustedMargin: -1, hasCriticalPair: false }),
    ).toEqual({
      stage: "complications-failed",
      adjustedMargin: -1,
      resultLabel: "Failure",
    });
  });

  it("promotes a repaired critical pair straight to Ongoing", async () => {
    const { resolveProjectAfterComplications } = await import("../worker/sessions");
    expect(
      resolveProjectAfterComplications({ adjustedMargin: 2, hasCriticalPair: true }),
    ).toEqual({
      stage: "ongoing",
      adjustedMargin: 2,
      resultLabel: "Critical Win",
    });
  });

  it("sends a repaired non-critical Win to Stake with a floor of 1", async () => {
    const { resolveProjectAfterComplications, requiredStake, emptyProjectDraft } =
      await import("../worker/sessions");
    expect(
      resolveProjectAfterComplications({ adjustedMargin: 8, hasCriticalPair: false }),
    ).toEqual({
      stage: "stake",
      adjustedMargin: 8,
      resultLabel: "Win",
    });
    const draft = {
      ...emptyProjectDraft("T", "aishe"),
      scope: 2,
      pcContributors: ["aishe" as const],
      otherContributors: [],
    };
    // Huge margin would make scope+1−margin negative; stake still requires at least 1.
    expect(requiredStake(draft, 99)).toBe(1);
  });
});
