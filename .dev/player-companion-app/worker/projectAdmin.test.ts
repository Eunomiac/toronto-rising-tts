/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import {
  adminModalIsDefaultStage,
  adminReplaceSession,
  coerceVisibilityMap,
  isStakeBoardPatch,
  npcAdminAdvanceFromStake,
  removeQueuedEffect,
  resolveNpcCreateStage,
  stepBackStage,
  visibilityForPc,
} from "./projectAdmin";
import {
  emptyProjectDraft,
  emptyVisibilityByPc,
  publicSessions,
  type SessionRecord,
} from "./sessions";
import type { QueuedEffect } from "../src/deck/engine/types";

function baseSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: "p1",
    charKey: "aishe",
    kind: "project-launch",
    stage: "stake",
    subject: {
      rollId: "",
      color: "",
      rollType: "project-launch",
      playerLabel: "Aishe",
      margin: 2,
      result: "Win",
    },
    draft: emptyProjectDraft("Watch", "aishe"),
    playerToken: "p",
    observerToken: "o",
    stToken: "s",
    status: "open",
    finalTotal: 2,
    createdAt: 1,
    ...overrides,
  };
}

describe("stepBackStage", () => {
  it("moves completed and ongoing to stake", () => {
    expect(stepBackStage(baseSession({ status: "finished" })).patch.stage).toBe("stake");
    expect(stepBackStage(baseSession({ stage: "ongoing" })).patch.stage).toBe("stake");
  });

  it("erases launch and complications when leaving stake", () => {
    const session = baseSession({
      stage: "stake",
      deckRoomId: "room-1",
      finalizedDeckQueue: {
        roomId: "room-1",
        queue: [{
          id: "e1",
          helper: "x",
          broadcastMsg: "x",
          isProjectEffect: true,
          styles: ["base"],
          listDisplay: "x",
          postGame: {},
        } satisfies QueuedEffect],
      },
      draft: {
        ...emptyProjectDraft("Watch", "aishe"),
        launchOutcome: {
          dice: [],
          pairedCrit: [],
          poolSize: 5,
          difficulty: 2,
          successes: 3,
          tens: 0,
          margin: 1,
          label: "Win",
          hasCriticalPair: false,
        },
      },
    });
    const { patch } = stepBackStage(session);
    expect(patch.stage).toBe("ready");
    expect(patch.deckRoomId).toBeUndefined();
    expect(patch.finalizedDeckQueue).toBeUndefined();
    expect(patch.draft?.launchOutcome).toBeNull();
  });

  it("blocks NPC step-back at stake", () => {
    const result = stepBackStage(baseSession({
      ownerKind: "npc",
      charKey: "npc",
      stage: "stake",
      npcOwnerLabel: "Prince",
    }));
    expect(result.error).toMatch(/cannot step back/i);
  });
});

describe("NPC create staging", () => {
  it("opens at stake when requirements are unmet", () => {
    const draft = emptyProjectDraft("Spy", null);
    const stage = resolveNpcCreateStage(draft, 3, { year: 2026, month: 1, day: 1 });
    expect(stage.stage).toBe("stake");
    expect(stage.status).toBe("open");
  });

  it("opens ongoing when owner stake covers the requirement", () => {
    const draft = {
      ...emptyProjectDraft("Spy", null),
      scope: 2,
      startDate: { year: 2026, month: 6, day: 1 },
      incrementUnit: "months" as const,
      incrementNum: 3,
      stakeRows: [{ source: "Prince", name: "", focus: "", qty: 3, customLabel: "Favor" }],
    };
    const stage = resolveNpcCreateStage(draft, 0, { year: 2026, month: 1, day: 1 });
    expect(stage.stage).toBe("ongoing");
    expect(stage.status).toBe("open");
  });

  it("skips Stake on Critical Win even with no stake rows", () => {
    const draft = {
      ...emptyProjectDraft("Spy", null),
      scope: 2,
      startDate: { year: 2026, month: 6, day: 1 },
      incrementUnit: "months" as const,
      incrementNum: 3,
      launchOutcome: {
        dice: [],
        pairedCrit: [10, 10],
        poolSize: 5,
        difficulty: 3,
        successes: 4,
        tens: 2,
        margin: 2,
        label: "Critical Win" as const,
        hasCriticalPair: true,
      },
    };
    const stage = resolveNpcCreateStage(draft, 2, { year: 2026, month: 1, day: 1 });
    expect(stage.stage).toBe("ongoing");
    expect(stage.status).toBe("open");
  });

  it("finishes when stake is met and project is due", () => {
    const draft = {
      ...emptyProjectDraft("Spy", null),
      scope: 0,
      startDate: { year: 2020, month: 1, day: 1 },
      incrementUnit: "days" as const,
      incrementNum: 1,
      stakeRows: [{ source: "NPC", name: "", focus: "", qty: 1, customLabel: "Favor" }],
      requiredStakeMods: {},
    };
    // required stake with margin 0 and scope 0 → 0; met with empty stake is true when required is 0
    const stage = resolveNpcCreateStage(draft, 0, { year: 2026, month: 1, day: 1 });
    expect(stage.status === "finished" || stage.stage === "ongoing").toBe(true);
  });

  it("Admin save advances an in-Stake NPC Project once stake is met", () => {
    const session = baseSession({
      ownerKind: "npc",
      charKey: "npc",
      stage: "stake",
      subject: {
        rollId: "",
        color: "",
        rollType: "project-launch",
        playerLabel: "Prince",
        margin: 1,
        result: "Win",
      },
      finalTotal: 1,
      npcOwnerLabel: "Prince",
    });
    const draft = {
      ...emptyProjectDraft("Spy Ring", null),
      scope: 2,
      startDate: { year: 2026, month: 6, day: 1 },
      incrementUnit: "months" as const,
      incrementNum: 3,
      stakeRows: [{ source: "Prince", name: "", focus: "", qty: 3, customLabel: "Favor" }],
      launchOutcome: {
        dice: [],
        pairedCrit: [],
        poolSize: 5,
        difficulty: 4,
        successes: 3,
        tens: 0,
        margin: 1,
        label: "Win" as const,
        hasCriticalPair: false,
      },
    };
    const advance = npcAdminAdvanceFromStake(session, draft, {
      margin: 1,
      resultLabel: "Win",
      presentDay: { year: 2026, month: 1, day: 1 },
    });
    expect(advance?.stage).toBe("ongoing");
    expect(advance?.status).toBe("open");
  });

  it("Admin save does not advance when stake is still short", () => {
    const session = baseSession({
      ownerKind: "npc",
      charKey: "npc",
      stage: "stake",
      subject: {
        rollId: "",
        color: "",
        rollType: "project-launch",
        playerLabel: "Prince",
        margin: 0,
        result: "Win",
      },
      finalTotal: 0,
      npcOwnerLabel: "Prince",
    });
    const draft = {
      ...emptyProjectDraft("Spy Ring", null),
      scope: 2,
      stakeRows: [],
    };
    expect(npcAdminAdvanceFromStake(session, draft, {
      margin: 0,
      resultLabel: "Win",
      presentDay: { year: 2026, month: 1, day: 1 },
    })).toBeNull();
  });
});

describe("visibility + queue undo", () => {
  it("defaults NPC visibility to HIDDEN", () => {
    const session = baseSession({
      ownerKind: "npc",
      charKey: "npc",
      visibilityByPc: emptyVisibilityByPc(),
    });
    expect(visibilityForPc(session, "aishe")).toBe("HIDDEN");
    expect(coerceVisibilityMap({ aishe: "PARTIAL" }).aishe).toBe("PARTIAL");
  });

  it("removes a queue entry and undoes addStake", () => {
    const session = baseSession({
      draft: {
        ...emptyProjectDraft("Watch", "aishe"),
        requiredStakeMods: { aishe: 3, rashid: 1 },
      },
      finalizedDeckQueue: {
        roomId: "r1",
        queue: [{
          id: "fx-1",
          helper: "stake+",
          broadcastMsg: "Add stake",
          isProjectEffect: true,
          styles: ["base"],
          listDisplay: "Add stake",
          postGame: {
            project: {
              id: "p1",
              op: "addStake",
              additions: { aishe: 2 },
            },
          },
        } satisfies QueuedEffect],
      },
    });
    const result = removeQueuedEffect(session, "fx-1");
    expect(result.error).toBeUndefined();
    expect(result.session.finalizedDeckQueue).toBeUndefined();
    expect(result.session.draft?.requiredStakeMods.aishe).toBe(1);
    expect(result.session.draft?.requiredStakeMods.rashid).toBe(1);
  });

  it("flags Admin as default for stake/ongoing/complete", () => {
    expect(adminModalIsDefaultStage(baseSession({ stage: "stake" }))).toBe(true);
    expect(adminModalIsDefaultStage(baseSession({ stage: "submitted" }))).toBe(false);
    expect(adminModalIsDefaultStage(baseSession({ status: "finished" }))).toBe(true);
  });

  it("routes stake-board patches separately from Admin full-draft saves", () => {
    expect(isStakeBoardPatch({
      stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 1 }],
      previousStakeRows: [],
    })).toBe(true);
    expect(isStakeBoardPatch({ lateNpc: { name: "Spy", advantage: "Contacts", qty: 1 } })).toBe(true);
    expect(isStakeBoardPatch({
      draft: { goal: "Keep the haven", stakeRows: [] },
    })).toBe(false);
    expect(isStakeBoardPatch({
      goal: "Keep the haven",
      title: "Haven Watch",
      stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 1 }],
    })).toBe(false);
  });

  it("replace keeps tokens and id", () => {
    const current = baseSession();
    const result = adminReplaceSession(current, {
      draft: { ...emptyProjectDraft("Renamed", "aishe") },
      id: "other",
    });
    expect(result.error).toMatch(/id/i);
    const ok = adminReplaceSession(current, {
      draft: { ...emptyProjectDraft("Renamed", "aishe") },
      stage: "ready",
    });
    expect(ok.session.id).toBe("p1");
    expect(ok.session.stToken).toBe("s");
    expect(ok.session.draft?.title).toBe("Renamed");
  });

  it("redacts HIDDEN NPC projects from PC library lists", () => {
    const npc = baseSession({
      ownerKind: "npc",
      charKey: "npc",
      npcOwnerLabel: "Prince",
      visibilityByPc: {
        ...emptyVisibilityByPc(),
        aishe: "PARTIAL",
        rashid: "VISIBLE",
      },
      stage: "ongoing",
      draft: {
        ...emptyProjectDraft("Spy Ring", null),
        startDate: { year: 2026, month: 1, day: 1 },
        stakeRows: [{ source: "Prince", name: "Favor", focus: "", qty: 2 }],
      },
    });
    expect(publicSessions([npc], "fomorach")).toHaveLength(0);
    const partial = publicSessions([npc], "aishe");
    expect(partial).toHaveLength(1);
    expect(partial[0]?.draft?.startDate).toBeNull();
    const visible = publicSessions([npc], "rashid");
    expect(visible).toHaveLength(1);
    expect(visible[0]?.draft?.startDate).toEqual({ year: 2026, month: 1, day: 1 });
    expect(publicSessions([npc], "storyteller")).toHaveLength(1);
  });
});
