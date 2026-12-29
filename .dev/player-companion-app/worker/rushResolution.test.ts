/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";
import companion, { SessionRegistryV2 } from "./companion";
import { emptyProjectDraft, normalizeSession, pendingLaunchBroadcastSessions, publicSessions, type SessionRecord } from "./sessions";
import {
  confirmRush,
  pendingProjectBroadcastEvents,
  recordRushDie,
  recordRushGoal,
  resolveRushPresentDay,
} from "./rushResolution";
import { rollGoalDice, rollProjectDie } from "../src/rushRoll";

vi.mock("partyserver", () => ({ Server: class {}, routePartykitRequest: vi.fn() }));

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
    expect(settled.storytellerNotices ?? []).toEqual([]);
    expect(confirmRush(settled).draft?.rushDieBonus).toBe(1);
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

  it("splits seven damage between four people and keeps a snapshot of losses and choices", () => {
    const project = ongoing({ charKey: "fomorach" });
    const draft = project.draft!;
    draft.projectDie = 6;
    draft.pcContributors = ["fomorach", "rashid", "lordLucien"];
    draft.rushUnlocks = [{ player: "aishe", source: "Crisis Management", modifier: 0 }];
    draft.stakeRows = [
      { source: "fomorach", name: "Allies", focus: "Legbreakers", qty: 3 },
      { source: "fomorach", coterie: true, name: "Resources", focus: "", qty: 2 },
      { source: "rashid", name: "Influence", focus: "Legal", qty: 1 },
      { source: "rashid", name: "Resources", focus: "", qty: 1 },
      { source: "lordLucien", name: "Status", focus: "Camarilla", qty: 3 },
    ];
    const goal = { ...rollGoalDice(9), successes: 2 };
    const die = { ...rollProjectDie(6), successes: 9 };
    const settled = normalizeSession(recordRushDie(recordRushGoal(project, "aishe", goal), die, presentDay, () => 0));
    expect(settled.status).toBe("open");
    expect(settled.draft?.pcContributors).toEqual(["fomorach", "lordLucien"]);
    expect(settled.draft?.stakeRows.map((row) => row.qty)).toEqual([3, 2, 2]);
    expect(draft.stakeRows.map((row) => row.qty)).toEqual([3, 2, 1, 1, 3]);
    expect(settled.storytellerNotices?.[0]?.notice).toContain("Aishe must absorb 2 damage.");
    const confirmed = confirmRush(settled);
    expect(confirmed.draft?.rushDieBonus).toBe(1);
    expect(confirmed.draft?.rushUnlocks).toEqual([]);
    expect(pendingProjectBroadcastEvents([confirmed], presentDay)[0]).toMatchObject({
      kind: "rushFailure", delta: -7, charKey: "fomorach", rusherLabel: "Aishe",
      stakeLines: [
        "Fomórach must absorb 2 damage, starting with:",
        "  - Allies (Legbreakers) •••", "  - Coterie Resources ••",
        "Aishe must absorb 2 damage.",
        "Rashid absorbed 2 damage:", "  - Influence (Legal) ○", "  - Resources ○",
        "Lord Lucien absorbed 1 damage:", "  - Status (Camarilla) ••○",
      ],
    });
  });

  it("abandons immediately, reports overflow, and lets a guest confirm without increasing the bonus", () => {
    const project = ongoing();
    project.draft!.rushUnlocks = [{ player: "rashid", source: "Crisis Management", modifier: 0 }];
    project.draft!.stakeRows = [{ source: "coterie", name: "Haven", focus: "", qty: 1 }];
    const goal = recordRushGoal(project, "rashid", rollGoalDice(1, () => 0));
    const settled = recordRushDie(goal, rollProjectDie(2, () => 0.99), presentDay);
    expect(settled).toMatchObject({ status: "abandoned", stage: "abandoned",
      draft: { pcContributors: ["aishe"], stakeRows: [], rushAttempt: { collapsed: true } } });
    expect(settled.pendingBroadcasts?.[0]?.stakeLines).toContain("Aishe must absorb 1 more damage to other Backgrounds.");
    expect(settled.pendingBroadcasts?.[0]?.stakeLines).toContain("  - Coterie Haven ○");
    expect(pendingLaunchBroadcastSessions([settled])[0]?.settlement).toBe("launched");
    expect(publicSessions([settled], "rashid")).toHaveLength(1);
    expect(publicSessions([settled], "lordLucien")).toHaveLength(0);
    const confirmed = confirmRush(settled);
    expect(confirmed.draft?.rushDieBonus).toBe(0);
    expect(publicSessions([confirmed], "rashid")).toHaveLength(0);
    expect(pendingProjectBroadcastEvents([confirmed], presentDay).map((e) => e.kind)).toEqual(["rushFailure"]);
  });

  it("protects a Critical Win from collapse while sharing Background damage with unstaked contributors", () => {
    const project = ongoing();
    project.subject.result = "Critical Win";
    project.draft!.pcContributors.push("lordLucien");
    const goal = recordRushGoal(project, "rashid", rollGoalDice(1, () => 0));
    const settled = recordRushDie(goal, rollProjectDie(2, () => 0.99), presentDay);
    expect(settled.status).toBe("open");
    expect(settled.draft?.pcContributors).toEqual(["aishe", "lordLucien"]);
    expect(settled.pendingBroadcasts?.[0]).toMatchObject({ kind: "rushFailure", stakeLines: [
      "Aishe must absorb 1 damage.", "Rashid must absorb 2 damage.", "Lord Lucien must absorb 1 damage.",
    ] });
    expect(settled.storytellerNotices?.[0]?.notice).toContain("Critical Win");
    expect(confirmRush(settled).draft?.rushDieBonus).toBe(1);
  });

  it("counts an owner-rusher once and randomly assigns the next extra dot without replacement", () => {
    const project = ongoing();
    project.draft!.pcContributors.push("rashid");
    project.draft!.lateContributors.otherContributors.push("Judge");
    project.draft!.stakeRows = ["aishe", "rashid", "Judge"].map((source) =>
      ({ source, name: "Resources", focus: "", qty: 1 }));
    const goal = recordRushGoal(project, "aishe", rollGoalDice(1, () => 0));
    const settled = recordRushDie(goal, rollProjectDie(2, () => 0.6), presentDay, () => 0.99);
    expect(settled.draft?.stakeRows.map((row) => row.source)).toEqual(["rashid"]);
    expect(settled.draft?.lateContributors.otherContributors).toEqual([]);
    expect(settled.draft?.pcContributors).toEqual(["aishe", "rashid"]);
    expect(settled.pendingBroadcasts?.[0]?.stakeLines).toContain("Rashid takes no damage.");
  });

  it("clears a manual date on advance, then cancels the entire base die even after elapsed time", () => {
    const project = ongoing();
    project.draft!.endDateOverride = { ...presentDay, month: 12 };
    const today = { ...presentDay, day: 8 };
    const goal = recordRushGoal(project, "aishe", rollGoalDice(1, () => 0.6));
    const advanced = recordRushDie(goal, rollProjectDie(3, () => 0), today);
    expect(advanced.draft).toMatchObject({ projectDie: 4, projectDieModifier: -1, endDateOverride: null });
    expect(advanced.draft?.rushAttempt?.newEndDate).toEqual({ ...today, day: 22 });
    expect(advanced.pendingBroadcasts?.[0]).toMatchObject({ kind: "rushAdvance", originalDie: 3, newDie: 2 });
    expect(advanced.storytellerNotices).toHaveLength(2);
    expect(advanced.storytellerNotices?.[1]?.notice).toContain("cleared the manual end date");
    const retry = recordRushGoal(confirmRush(advanced), "aishe", rollGoalDice(4, () => 0.6));
    const finished = recordRushDie(retry, rollProjectDie(2, () => 0), today);
    expect(finished.draft).toMatchObject({ projectDie: 4, projectDieModifier: -4, endDateOverride: today });
    expect(pendingProjectBroadcastEvents([finished], today).map((e) => e.kind)).toEqual(["rushAdvance", "rushCompleted"]);
    expect(recordRushDie(finished, rollProjectDie(2), today)).toBe(finished);
  });

  it("persists a guest collapse through the Companion API and lists its report exactly once", async () => {
    const project = ongoing();
    project.draft!.startDate = { year: 2026, month: 9, day: 22 };
    project.draft!.stakeRows = [{ source: "aishe", name: "Resources", focus: "", qty: 1 }];
    project.draft!.rushUnlocks = [{ player: "rashid", source: "Crisis Management", modifier: 0 }];
    let stored = [project];
    const registry = new SessionRegistryV2({
      storage: {
        get: async () => stored,
        put: async (_: string, value: SessionRecord[]) => { stored = value; },
      },
    } as unknown as ConstructorParameters<typeof SessionRegistryV2>[0], { DECK_HELPERS: "true" });
    const env = {
      DECK_HELPERS: "true", HOST_SECRET: "test",
      SessionRegistry: { idFromName: () => "registry", get: () => ({
        fetch: (req: string | Request) => registry.fetch(new Request(req)),
      }) },
    } as unknown as Parameters<typeof companion.fetch>[1];
    const rush = (action: string, fields: object) => companion.fetch(new Request(
      `https://companion/api/projects/proj-1/rush-${action}`,
      { method: "POST", headers: { "x-project-token": "o" }, body: JSON.stringify({ rusherKey: "rashid", ...fields }) },
    ), env);
    expect((await rush("record-goal", { goal: rollGoalDice(5, () => 0) })).ok).toBe(true);
    const loss = { die: rollProjectDie(4, () => 0.6) };
    expect((await rush("record-die", loss)).ok).toBe(true);
    expect(stored[0]).toMatchObject({ status: "abandoned", stage: "abandoned", draft: { stakeRows: [] } });
    expect((await rush("confirm", {})).ok).toBe(true);
    expect(stored[0]?.storytellerNotices).toHaveLength(1);
    const classify = (token: string, broadcastType: string) => companion.fetch(new Request(
      "https://companion/api/projects/proj-1",
      { method: "PATCH", headers: { "x-project-token": token }, body: JSON.stringify({ broadcastType }) },
    ), env);
    expect((await classify("p", "Minor")).status).toBe(403);
    expect((await classify("s", "unknown")).status).toBe(400);
    const classified = await classify("s", "Minor");
    expect(await classified.json()).toMatchObject({ session: { broadcastType: "Minor", stage: "abandoned" } });
    expect(stored[0]?.broadcastType).toBe("Minor");
    const pending = await companion.fetch(new Request("https://companion/api/projects/pending-broadcast", {
      headers: { "x-host-secret": "test" },
    }), env);
    expect(await pending.json()).toMatchObject({ events: [{
      kind: "rushFailure", broadcastType: "Minor", charKey: "aishe", rusherLabel: "Rashid", delta: -4,
      stakeLines: expect.arrayContaining(["  - Resources ○", "Project Collapsed!"]),
    }] });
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
