/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { createStorytellerNotice, deckNoticeDrafts } from "./storytellerNotices";
import { SessionRegistryV2 } from "./registry";
import { createGame, reveal } from "../src/deck/engine/game";
import {
  addSession,
  addsDuplicateStakeAdvantage,
  applyComplicationsFinish,
  approveComplete,
  baseRequiredStake,
  coerceLaunchOutcome,
  emptyProjectDraft,
  endDateFrom,
  finishedSessions,
  finishSession,
  normalizeProjectStage,
  projectDashboardTitle,
  projectSection,
  publicSessions,
  requiredStake,
  removeSession,
  resolveProjectAfterComplications,
  sortLibraryForPlayer,
  stakeNeedsAttention,
  stakeRequirementsMet,
  type SessionRecord,
} from "./sessions";

it("rejects newly duplicated stake Advantages while allowing existing rows to be repaired", () => {
  const personal = { source: "aishe", name: "Contacts", focus: "Media", qty: 0 };
  const equivalent = { ...personal, name: " contacts ", focus: "media", qty: 2 };
  const shared = { ...personal, source: "coterie" };
  const alternate = { ...personal, focus: "Police" };
  expect(addsDuplicateStakeAdvantage([personal], [personal, equivalent])).toBe(true);
  expect(addsDuplicateStakeAdvantage([personal], [personal, shared, alternate])).toBe(false);
  expect(addsDuplicateStakeAdvantage([personal, equivalent], [equivalent])).toBe(false);
  expect(addsDuplicateStakeAdvantage([personal, equivalent], [personal, equivalent, personal])).toBe(true);
});

function session(id: string, charKey: SessionRecord["charKey"], status: SessionRecord["status"] = "open"): SessionRecord {
  return {
    id,
    charKey,
    kind: "table-roll",
    stage: "complications",
    subject: {
      rollId: `roll-${id}`,
      color: "Red",
      rollType: "standard",
      playerLabel: charKey,
      margin: -1,
      result: "failure",
    },
    deckRoomId: id,
    playerToken: `player-${id}`,
    observerToken: `watch-${id}`,
    stToken: `st-${id}`,
    status,
    finalTotal: status === "finished" ? 3 : null,
    createdAt: 1,
  };
}

describe("session registry", () => {
  it("persists the completed deck's notices once and keeps a deleted notice gone after a retried finish", async () => {
    const project = { ...session("source", "aishe"), kind: "project-launch" as const };
    const values = new Map<string, unknown>([["sessions", [project]]]);
    const registry = new SessionRegistryV2({
      storage: {
        get: async (key: string) => values.get(key),
        put: async (key: string, value: unknown) => { values.set(key, value); },
      },
    } as unknown as ConstructorParameters<typeof SessionRegistryV2>[0]);
    const post = (path: string, body: object) => registry.fetch(new Request(`https://registry/${path}`, {
      method: "POST", body: JSON.stringify(body),
    }));
    const game = createGame({ ...project.subject, playerLabel: "Aishe Tache", rollType: "launch" }, [{
      index: 16, name: "Espionage", imageStem: "16-espionage", value: 1, category: "", rarity: "Very Common",
      requiresPause: false, rollTypes: { standard: false, discipline: false, willpowerRoll: false, launch: true, goal: false },
    }], () => 0);
    const card = game.cards[game.slots[1]!]!;
    reveal(game, card.publicId, game.catalog!);
    const notices = deckNoticeDrafts(game);
    expect(notices).toHaveLength(1);
    const finish = { sessionId: project.id, finalTotal: 2, adjustedMargin: 1, notices };
    expect((await post("finish", finish)).ok).toBe(true);
    expect((await post("finish", finish)).ok).toBe(true);
    const sessions = () => values.get("sessions") as SessionRecord[];
    expect(sessions()[0]?.storytellerNotices).toMatchObject([{
      notice: "Randomly choose an undiscovered NPC Project, then reveal it to Aishe Tache.",
    }]);
    expect((await post("delete-storyteller-notice", { project: project.id, noticeId: notices[0]!.id })).ok).toBe(true);
    expect((await post("finish", finish)).ok).toBe(true);
    expect(sessions()[0]?.storytellerNotices).toEqual([]);
  });

  it("applies project changes once and acknowledges only the completed deck", async () => {
    const project: SessionRecord = {
      ...session("project", "aishe"), kind: "project-launch", deckRoomId: "deck",
      draft: { ...emptyProjectDraft("Watch", "aishe"), projectDie: 5 },
    };
    let stored = [project];
    const registry = new SessionRegistryV2({
      storage: {
        get: async () => stored,
        put: async (_: string, value: SessionRecord[]) => { stored = value; },
      },
      getWebSockets: () => [],
    } as unknown as ConstructorParameters<typeof SessionRegistryV2>[0]);
    const post = (path: string, body: object) => registry.fetch(new Request(`https://registry/${path}`, {
      method: "POST", body: JSON.stringify(body),
    }));
    const finish = {
      sessionId: "project", roomId: "deck", finalTotal: 2, adjustedMargin: 1, target: project.subject,
      queue: [
        { postGame: { project: { id: "project", op: "halveDie" } } },
        { helper: "queueTracker", effectData: { tracker: "willpower", amount: 2 } },
      ],
    };
    expect((await post("finish", finish)).ok).toBe(true);
    expect((await post("finish", finish)).ok).toBe(true);
    expect(stored[0]?.draft?.projectDie).toBe(2);
    expect(finishedSessions(stored)).toMatchObject([{ roomId: "deck", finalTotal: 2, kind: "project-launch" }]);
    expect((await post("ack", { sessionId: "deck" })).ok).toBe(true);
    expect(finishedSessions(stored)).toEqual([]);
    expect(stored[0]?.id).toBe("project");
  });

  it("renders the project named in a notice and lists the notice in Storyteller view", () => {
    const original = { ...session("source", "aishe"), kind: "project-launch" as const };
    const chosen = {
      ...session("chosen", "rashid"), kind: "project-launch" as const,
      draft: emptyProjectDraft("Hidden Haven", "rashid"),
    };
    const notice = createStorytellerNotice(original, {
      id: "n1", chosenProject: chosen.id,
      text: "<PC.fullName> may Rush <CHOSEN_PROJECT.owner.fullName>'s <CHOSEN_PROJECT.title>.",
    }, [original, chosen], 0);
    expect(notice).toMatchObject({
      project: "source", player: "aishe", notice: "Aishe Tache may Rush Rashid's Hidden Haven.",
    });
    const list = [{ ...original, storytellerNotices: [notice!] }, chosen];
    expect(publicSessions(list, "storyteller")[0]?.storytellerNotices).toEqual([notice]);
    expect(publicSessions(list, "aishe")[0]?.storytellerNotices).toBeUndefined();
    expect(publicSessions(list, "rashid").every((row) => !row.storytellerNotices)).toBe(true);
  });

  it("keeps a second game beside the first", () => {
    const list = addSession(addSession([], session("a", "aishe")), session("b", "aishe"));
    expect(list.map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("lists every game for the Storyteller with the storyteller token", () => {
    const list = [
      session("a", "aishe"),
      finishSession([session("b", "rashid")], "b", 2)[0]!,
    ];
    const rows = publicSessions(list, "storyteller");
    expect(rows.map((row) => row.id)).toEqual(["a", "b"]);
    expect(rows.every((row) => row.join.role === "storyteller")).toBe(true);
  });

  it("hides project launches from watchers and sorts own projects before decks", () => {
    const project: SessionRecord = {
      id: "p1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "draft",
      subject: {
        rollId: "",
        color: "",
        rollType: "project-launch",
        playerLabel: "Aishe",
        margin: 0,
      },
      draft: emptyProjectDraft("Haven Watch", "aishe"),
      playerToken: "pp",
      observerToken: "po",
      stToken: "ps",
      status: "open",
      finalTotal: null,
      createdAt: 2,
    };
    const deck = session("d1", "aishe");
    const other = session("d2", "rashid");
    expect(publicSessions([project, deck, other], "rashid").map((row) => row.id)).toEqual(["d1", "d2"]);
    const own = publicSessions([project, deck, other], "aishe");
    expect(sortLibraryForPlayer(own, "aishe").map((row) => row.id)).toEqual(["p1", "d1", "d2"]);
  });

  it("normalizes legacy U7 stages", () => {
    expect(normalizeProjectStage("goal")).toBe("draft");
    expect(normalizeProjectStage("open")).toBe("ready");
    expect(normalizeProjectStage("storyteller-finish")).toBe("stake");
  });

  it("computes required stake from scope, margin, and contributors", () => {
    const draft = {
      ...emptyProjectDraft("T", "aishe"),
      scope: 5,
      pcContributors: ["aishe" as const, "rashid" as const],
      otherContributors: ["NPC"],
    };
    expect(baseRequiredStake(5, 2)).toBe(4);
    expect(requiredStake(draft, 2)).toBe(4);
    expect(requiredStake(draft, 10)).toBe(3); // contributor floor
  });

  it("shows stake projects to PC contributors who are not the owner", () => {
    const project: SessionRecord = {
      id: "p1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "stake",
      subject: {
        rollId: "",
        color: "",
        rollType: "project-launch",
        playerLabel: "Aishe",
        margin: 1,
        result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Haven Watch", "aishe"),
        pcContributors: ["aishe", "rashid"],
        scope: 3,
      },
      playerToken: "pp",
      observerToken: "po",
      stToken: "ps",
      status: "open",
      finalTotal: 1,
      createdAt: 2,
    };
    expect(publicSessions([project], "rashid").map((row) => row.id)).toEqual(["p1"]);
    expect(publicSessions([project], "fomorach")).toEqual([]);
  });

  it("gates stake attention for owner vs contributors", () => {
    const draft = {
      ...emptyProjectDraft("T", "aishe"),
      scope: 2,
      pcContributors: ["aishe" as const, "rashid" as const],
      otherContributors: [] as string[],
      stakeRows: [
        { source: "aishe", name: "Allies", focus: "", qty: 3 },
      ],
    };
    const session = {
      charKey: "aishe" as const,
      stage: "stake" as const,
      status: "open" as const,
      draft,
      finalTotal: 1,
      subject: {
        rollId: "",
        color: "",
        rollType: "project-launch",
        playerLabel: "Aishe",
        margin: 1,
      },
    };
    // baseRequired = 2+1-1 = 2; sum = 3; rashid unpaid → owner not active
    expect(stakeNeedsAttention(session, "aishe")).toBe(false);
    expect(stakeNeedsAttention(session, "rashid")).toBe(true);
    expect(stakeRequirementsMet(draft, 1)).toBe(false);
  });

  it("maps returned and for-review into existing hub sections", () => {
    const base = {
      id: "p1",
      charKey: "aishe" as const,
      kind: "project-launch" as const,
      subject: {
        rollId: "",
        color: "",
        rollType: "project-launch",
        playerLabel: "Aishe",
        margin: 0,
      },
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "open" as const,
      finalTotal: null,
      createdAt: 1,
      draft: emptyProjectDraft("T", "aishe"),
    };
    expect(projectSection({ ...base, stage: "returned" })).toBe("draft");
    expect(projectSection({ ...base, stage: "for-review" })).toBe("submitted");
    expect(projectSection({ ...base, stage: "draft" })).toBe("draft");
    expect(projectSection({ ...base, stage: "submitted" })).toBe("submitted");
  });

  it("requires Approve fields including rewards and launchAdvantage", () => {
    const draft = emptyProjectDraft("Title", "aishe");
    expect(approveComplete(draft)).toBe(false);
    expect(approveComplete({
      ...draft,
      goal: "Secure the haven",
      incrementUnit: "weeks",
      incrementNum: 1,
      startDate: { year: 2026, month: 11, day: 30 },
      scope: 3,
      difficulty: 5,
      launchSkill: "politics",
      launchAdvantage: "Resources",
      rewards: "Major Influence in the Ward",
      pcContributors: ["aishe"],
    })).toBe(true);
    expect(approveComplete({
      ...draft,
      goal: "Secure the haven",
      incrementUnit: "weeks",
      incrementNum: 1,
      startDate: { year: 2026, month: 11, day: 30 },
      scope: 3,
      difficulty: 5,
      launchSkill: "politics",
      launchAdvantage: "",
      rewards: "Major Influence",
      pcContributors: ["aishe"],
      reviewNotes: "please revise",
    })).toBe(false);
  });

  it("computes endDate from projectDie plus modifier blocks", () => {
    expect(endDateFrom({
      startDate: { year: 2026, month: 1, day: 15 },
      incrementUnit: "months",
      incrementNum: 1,
      projectDie: 10,
      projectDieModifier: 0,
    })).toEqual({ year: 2026, month: 11, day: 15 });
  });

  it("names each character dashboard", () => {
    expect(projectDashboardTitle("blackCaesar")).toBe("Caesar's Conspiracies");
  });

  it("finished deck list ignores abandoned projects", () => {
    const list = finishSession([session("a", "aishe")], "a", 4);
    expect(finishedSessions(list)[0]?.finalTotal).toBe(4);
    expect(removeSession(list, "a")).toEqual([]);
  });

  it("coerces a persisted Launch roll outcome", () => {
    const outcome = coerceLaunchOutcome({
      dice: [
        { value: 10, face: "crit" },
        { value: 10, face: "crit" },
        { value: 3, face: "blank" },
      ],
      pairedCrit: [true, true, false],
      poolSize: 3,
      difficulty: 4,
      successes: 6,
      tens: 2,
      margin: 2,
      label: "Critical Win",
      hasCriticalPair: true,
    });
    expect(outcome?.label).toBe("Critical Win");
    expect(outcome?.dice).toHaveLength(3);
    expect(coerceLaunchOutcome({ label: "Win" })).toBeNull();
  });
});

describe("post-Complications project finish", () => {
  it("routes adjusted margins by critical-pair memory", () => {
    expect(resolveProjectAfterComplications({ adjustedMargin: -2, hasCriticalPair: true })).toEqual({
      stage: "complications-failed",
      adjustedMargin: -2,
      resultLabel: "Failure",
    });
    expect(resolveProjectAfterComplications({ adjustedMargin: 1, hasCriticalPair: true })).toEqual({
      stage: "ongoing",
      adjustedMargin: 1,
      resultLabel: "Critical Win",
    });
    expect(resolveProjectAfterComplications({ adjustedMargin: 0, hasCriticalPair: false })).toEqual({
      stage: "stake",
      adjustedMargin: 0,
      resultLabel: "Win",
    });
  });

  it("applies a deck finish onto a project without marking the session finished", () => {
    const project: SessionRecord = {
      id: "p1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "complications",
      subject: {
        rollId: "p1",
        color: "Pink",
        rollType: "launch",
        playerLabel: "Aishe",
        margin: -3,
        result: "Failure",
      },
      deckRoomId: "room-1",
      draft: {
        ...emptyProjectDraft("Repair", "aishe"),
        launchOutcome: {
          dice: [
            { value: 10, face: "crit" },
            { value: 10, face: "crit" },
            { value: 6, face: "success" },
          ],
          pairedCrit: [true, true, false],
          poolSize: 3,
          difficulty: 8,
          successes: 6,
          tens: 2,
          margin: -2,
          label: "Failure",
          hasCriticalPair: true,
        },
      },
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "open",
      finalTotal: -3,
      createdAt: 1,
    };
    const next = applyComplicationsFinish(project, {
      complicationsTotal: 5,
      adjustedMargin: 2,
    });
    expect(next.status).toBe("open");
    expect(next.stage).toBe("ongoing");
    expect(next.finalTotal).toBe(2);
    expect(next.subject.result).toBe("Critical Win");
  });
});
