/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { emptyProjectDraft, type LibrarySession } from "./sessions";
import {
  isActivePcOverviewProject,
  isOngoingPcOverviewProject,
  partitionStorytellerOverview,
  sortActiveBySeniority,
  sortOngoingByEndDate,
  sortNpcByCreation,
} from "./storytellerOverview";

function row(partial: Partial<LibrarySession> & Pick<LibrarySession, "id" | "stage">): LibrarySession {
  return {
    charKey: "aishe",
    kind: "project-launch",
    subject: {
      rollId: partial.id,
      color: "Pink",
      rollType: "project-launch",
      playerLabel: "Aishe",
      margin: 1,
    },
    draft: emptyProjectDraft("P", "aishe"),
    status: "open",
    finalTotal: 1,
    join: { role: "storyteller", token: "t" },
    createdAt: 100,
    stageEnteredAt: 100,
    ...partial,
  };
}

describe("storyteller overview sections (pin 39)", () => {
  it("puts submitted and NPC-stake projects in Active", () => {
    expect(isActivePcOverviewProject(row({ id: "a", stage: "submitted" }))).toBe(true);
    expect(isActivePcOverviewProject(row({ id: "b", stage: "for-review" }))).toBe(true);
    expect(isActivePcOverviewProject(row({ id: "c", stage: "complications" }))).toBe(true);
    expect(isActivePcOverviewProject(row({
      id: "d",
      stage: "stake",
      draft: { ...emptyProjectDraft("S", "aishe"), otherContributors: ["Prince"] },
    }))).toBe(true);
    expect(isActivePcOverviewProject(row({ id: "e", stage: "stake" }))).toBe(false);
    expect(isActivePcOverviewProject(row({
      id: "f",
      stage: "ongoing",
      charKey: "npc",
      ownerKind: "npc",
    }))).toBe(false);
  });

  it("keeps open ongoing and recent finished ongoing on the Ongoing strip", () => {
    const present = { year: 2026, month: 9, day: 22 };
    const openOngoing = row({
      id: "o",
      stage: "ongoing",
      draft: {
        ...emptyProjectDraft("O", "aishe"),
        startDate: { year: 2026, month: 11, day: 6 },
        incrementUnit: "months",
        incrementNum: 1,
        projectDie: 0,
      },
    });
    expect(isOngoingPcOverviewProject(openOngoing, present)).toBe(true);

    const finishedRecent = row({
      id: "f",
      stage: "ongoing",
      status: "finished",
      draft: {
        ...emptyProjectDraft("F", "aishe"),
        startDate: { year: 2026, month: 9, day: 15 },
        incrementUnit: "days",
        incrementNum: 1,
        projectDie: 0,
      },
    });
    expect(isOngoingPcOverviewProject(finishedRecent, present)).toBe(true);

    const finishedOld = row({
      id: "old",
      stage: "ongoing",
      status: "finished",
      draft: {
        ...emptyProjectDraft("Old", "aishe"),
        startDate: { year: 2026, month: 8, day: 1 },
        incrementUnit: "days",
        incrementNum: 1,
        projectDie: 0,
      },
    });
    expect(isOngoingPcOverviewProject(finishedOld, present)).toBe(false);
  });

  it("sorts Active by stageEnteredAt, Ongoing by end date, NPC by createdAt", () => {
    const active = sortActiveBySeniority([
      row({ id: "new", stage: "submitted", stageEnteredAt: 300 }),
      row({ id: "old", stage: "submitted", stageEnteredAt: 100 }),
    ]);
    expect(active.map((item) => item.id)).toEqual(["old", "new"]);

    const present = { year: 2026, month: 9, day: 22 };
    const ongoing = sortOngoingByEndDate([
      row({
        id: "done",
        stage: "ongoing",
        draft: {
          ...emptyProjectDraft("D", "aishe"),
          startDate: { year: 2026, month: 9, day: 1 },
          incrementUnit: "days",
          incrementNum: 1,
          projectDie: 0,
        },
      }),
      row({
        id: "later",
        stage: "ongoing",
        draft: {
          ...emptyProjectDraft("L", "aishe"),
          startDate: { year: 2026, month: 12, day: 1 },
          incrementUnit: "months",
          incrementNum: 1,
          projectDie: 0,
        },
      }),
      row({
        id: "sooner",
        stage: "ongoing",
        draft: {
          ...emptyProjectDraft("S", "aishe"),
          startDate: { year: 2026, month: 10, day: 1 },
          incrementUnit: "months",
          incrementNum: 1,
          projectDie: 0,
        },
      }),
    ], present);
    expect(ongoing.map((item) => item.id)).toEqual(["sooner", "later", "done"]);

    const npc = sortNpcByCreation([
      row({ id: "n2", stage: "ongoing", charKey: "npc", ownerKind: "npc", createdAt: 200 }),
      row({ id: "n1", stage: "stake", charKey: "npc", ownerKind: "npc", createdAt: 50 }),
    ]);
    expect(npc.map((item) => item.id)).toEqual(["n1", "n2"]);
  });

  it("partitions the Storyteller overview into three labeled bands", () => {
    const present = { year: 2026, month: 9, day: 22 };
    const parts = partitionStorytellerOverview([
      row({ id: "sub", stage: "submitted", stageEnteredAt: 1 }),
      row({
        id: "on",
        stage: "ongoing",
        draft: {
          ...emptyProjectDraft("On", "aishe"),
          startDate: { year: 2026, month: 11, day: 1 },
          incrementUnit: "months",
          incrementNum: 1,
          projectDie: 0,
        },
      }),
      row({ id: "npc", stage: "draft", charKey: "npc", ownerKind: "npc", createdAt: 9 }),
    ], present);
    expect(parts.active.map((item) => item.id)).toEqual(["sub"]);
    expect(parts.ongoing.map((item) => item.id)).toEqual(["on"]);
    expect(parts.npc.map((item) => item.id)).toEqual(["npc"]);
  });
});
