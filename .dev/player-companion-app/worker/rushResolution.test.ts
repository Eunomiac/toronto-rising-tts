/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { emptyProjectDraft, type SessionRecord } from "./sessions";
import {
  confirmRush,
  pendingProjectBroadcastEvents,
  recordRushDie,
  recordRushGoal,
  resolveRushPresentDay,
} from "./rushResolution";
import { rollGoalDice, rollProjectDie } from "../src/rushRoll";

function ongoing(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: "proj-1",
    charKey: "aishe",
    kind: "project-launch",
    stage: "ongoing",
    subject: {
      rollId: "proj-1", color: "Pink", rollType: "project-launch",
      playerLabel: "Aishe", margin: 2, result: "Win",
    },
    draft: {
      ...emptyProjectDraft("Haven", "aishe"),
      startDate: { year: 2026, month: 11, day: 1 },
      incrementUnit: "weeks",
      incrementNum: 1,
      projectDie: 4,
      rewards: "A safer haven.\nA grateful contact.",
      reviewLaunchOutcome: {
        dice: [], pairedCrit: [], poolSize: 5, difficulty: 3, successes: 5, tens: 0,
        margin: 2, label: "Win", hasCriticalPair: false,
      },
    },
    playerToken: "p", observerToken: "o", stToken: "s",
    status: "open", finalTotal: 2, createdAt: 1,
    ...overrides,
  };
}

describe("Rush resolution", () => {
  const presentDay = { year: 2026, month: 11, day: 1 };

  it("uses the local debug day only when the chronicle has no present day", () => {
    const debugDay = { year: 2026, month: 9, day: 22 };
    expect(resolveRushPresentDay(presentDay, debugDay)).toEqual(presentDay);
    expect(resolveRushPresentDay(null, debugDay)).toEqual(debugDay);
    expect(resolveRushPresentDay(null, null)).toBeNull();
  });

  it("ties leave the Project unchanged and queue no Broadcast", () => {
    const goal = { ...rollGoalDice(1, () => 0.6), successes: 1, tens: 0 };
    const die = { ...rollProjectDie(1, () => 0.6), successes: 1, tens: 0 };
    const afterGoal = recordRushGoal(ongoing(), "aishe", goal);
    const settled = recordRushDie(afterGoal, die, presentDay);
    expect(settled.draft?.rushAttempt?.kind).toBe("tie");
    expect(settled.draft?.projectDieModifier).toBe(0);
    expect(settled.pendingBroadcasts ?? []).toEqual([]);
  });

  it("a failed Rush after a standard Win queues a rushFailure Broadcast", () => {
    const goal = { ...rollGoalDice(1, () => 0.1), successes: 0, tens: 0 };
    const die = { ...rollProjectDie(1, () => 0.9), successes: 2, tens: 0 };
    const settled = recordRushDie(recordRushGoal(ongoing(), "aishe", goal), die, presentDay);
    expect(settled.draft?.rushAttempt?.kind).toBe("failWin");
    expect(settled.pendingBroadcasts?.[0]?.kind).toBe("rushFailure");
    expect(settled.storytellerNotices?.[0]?.notice).toContain("damage");
  });

  it("a successful Rush that zeros the die writes today's end date and a completion Broadcast", () => {
    const goal = { ...rollGoalDice(1, () => 0.9), successes: 8, tens: 0 };
    const die = { ...rollProjectDie(1, () => 0.1), successes: 0, tens: 0 };
    const settled = recordRushDie(recordRushGoal(ongoing(), "aishe", goal), die, presentDay);
    expect(settled.draft?.rushAttempt?.kind).toBe("complete");
    expect(settled.draft?.endDateOverride).toEqual(presentDay);
    expect(settled.pendingBroadcasts?.[0]?.kind).toBe("rushCompleted");
    const confirmed = confirmRush(settled);
    expect(confirmed.draft?.rushAttempt?.kind).toBe("complete");
    expect(confirmed.draft?.rushAttempt?.confirmed).toBe(true);
    expect(confirmed.draft?.rushDieBonus).toBe(1);
  });

  it("adds the stored Rush bonus to the Project Die and raises it after Confirm", () => {
    const goal = { ...rollGoalDice(1, () => 0.6), successes: 2, tens: 0 };
    const die = { ...rollProjectDie(1, () => 0.6), successes: 1, tens: 0 };
    const started = ongoing({
      draft: { ...ongoing().draft!, rushDieBonus: 1 },
    });
    const settled = recordRushDie(recordRushGoal(started, "aishe", goal), die, presentDay);
    expect(settled.draft?.rushAttempt?.die?.successes).toBe(2);
    expect(settled.draft?.rushAttempt?.kind).toBe("tie");
    const confirmed = confirmRush(settled);
    expect(confirmed.draft?.rushDieBonus).toBe(2);
    expect(confirmed.draft?.rushAttempt?.confirmed).toBe(true);
  });

  it("lists a clock completion card unless the Project was already Rushed to completion", () => {
    const due = ongoing({
      draft: {
        ...ongoing().draft!,
        startDate: { year: 2025, month: 1, day: 1 },
      },
    });
    const cards = pendingProjectBroadcastEvents([due], { year: 2026, month: 12, day: 1 });
    expect(cards.some((row) => row.kind === "completed")).toBe(true);
    const rushed = ongoing({
      pendingBroadcasts: [{
        id: "proj-1:rushCompleted:1",
        kind: "rushCompleted",
        sessionId: "proj-1",
        ownerKey: "aishe",
        ownerLabel: "Aishe",
        title: "Haven",
        rewards: "",
        createdAt: 1,
      }],
      draft: {
        ...ongoing().draft!,
        endDateOverride: presentDay,
      },
    });
    const afterRush = pendingProjectBroadcastEvents([rushed], presentDay);
    expect(afterRush.some((row) => row.kind === "completed")).toBe(false);
    expect(afterRush.some((row) => row.kind === "rushCompleted")).toBe(true);
  });
});
