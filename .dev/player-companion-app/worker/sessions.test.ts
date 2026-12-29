/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { createStorytellerNotice, deckNoticeDrafts } from "./storytellerNotices";
import { SessionRegistryV2 } from "./registry";
import { patchProjectStake } from "./projectStake";
import { createGame, reveal } from "../src/deck/engine/game";
import { emptyNpcPartialPresentation } from "./npcPartialPresentation";
import {
  addSession,
  addsDuplicateStakeAdvantage,
  applyComplicationsFinish,
  approveComplete,
  baseRequiredStake,
  buildTtsCollectPayload,
  coerceLaunchOutcome,
  isSheetEligibleOngoing,
  isSheetMirrorLive,
  emptyProjectDraft,
  endDateFrom,
  finishedSessions,
  finishSession,
  normalizeProjectStage,
  normalizeSession,
  pendingCollectSessions,
  pendingLaunchBroadcastSessions,
  projectDashboardTitle,
  projectCommittedStake,
  projectContributorStake,
  projectSection,
  publicSessions,
  requiredStake,
  removeSession,
  resolveProjectAfterComplications,
  sortLibraryForPlayer,
  stakeNeedsAttention,
  stakeRequirementsMet,
  sumCommittedAdvantageDots,
  effectiveAdvantageFree,
  type ProjectDraft,
  type SessionRecord,
} from "./sessions";

it("reserves Advantage dots already committed on other open projects", () => {
  const sessions = [
    {
      id: "a",
      kind: "project-launch" as const,
      status: "open" as const,
      charKey: "aishe",
      stage: "ongoing" as const,
      draft: {
        ...emptyProjectDraft("One", "aishe"),
        startDate: { year: 2026, month: 1, day: 1 },
        incrementUnit: "months" as const,
        stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 2 }],
      },
    },
    {
      id: "b",
      kind: "project-launch" as const,
      status: "open" as const,
      charKey: "aishe",
      draft: emptyProjectDraft("Two", "aishe"),
    },
  ];
  expect(sumCommittedAdvantageDots(sessions, {
    name: "Resources",
    focus: "",
    coterie: false,
    stakerKey: "aishe",
    excludeSessionId: "b",
  })).toBe(2);
  expect(effectiveAdvantageFree(3, 2)).toBe(1);
  expect(sumCommittedAdvantageDots(sessions, {
    name: "Resources",
    focus: "",
    coterie: false,
    stakerKey: "rashid",
    excludeSessionId: "b",
  })).toBe(0);
  expect(sumCommittedAdvantageDots(sessions, {
    name: "Resources",
    focus: "",
    coterie: false,
    stakerKey: "aishe",
    excludeSessionId: "b",
    presentDay: { year: 2026, month: 12, day: 1 },
  })).toBe(0);
});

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

it("counts volunteered dots, enforces individual additions, and reserves the owner's extra rows for the card", () => {
  const draft: ProjectDraft = {
    ...emptyProjectDraft("Watch", "aishe"), scope: 2,
    pcContributors: ["aishe", "rashid"],
    lateContributors: { pcContributors: ["fomorach"], otherContributors: ["Courier"] },
    requiredStakeMods: { aishe: 2, rashid: 1, lordLucien: 1 },
  };
  const rows = [
    { source: "aishe", name: "Resources", focus: "", qty: 3 },
    { source: "rashid", name: "Contacts", focus: "", qty: 2 },
    { source: "lordLucien", name: "Allies", focus: "", qty: 1 },
    { source: "Courier", name: "", focus: "", customLabel: "Safe transport", qty: 1 },
  ];
  expect(requiredStake(draft, 0)).toBe(7);
  expect(Object.fromEntries(projectContributorStake(draft))).toEqual({ aishe: 3, rashid: 2, lordLucien: 1 });
  const forcedOnNewMate = {
    ...emptyProjectDraft("Bind", "aishe"), scope: 3, pcContributors: ["aishe"],
    requiredStakeMods: { rashid: 1 },
  };
  const before = requiredStake({ ...forcedOnNewMate, requiredStakeMods: {} }, 11);
  expect(requiredStake(forcedOnNewMate, 11) - before).toBe(1);
  expect(projectContributorStake(forcedOnNewMate).get("rashid")).toBe(1);
  const alreadyIn = {
    ...forcedOnNewMate, pcContributors: ["aishe", "rashid"], requiredStakeMods: { rashid: 1 },
  };
  expect(projectContributorStake(alreadyIn).get("rashid")).toBe(2);
  expect(requiredStake(alreadyIn, 11) - requiredStake({ ...alreadyIn, requiredStakeMods: {} }, 11)).toBe(1);
  expect(stakeRequirementsMet({ ...draft, stakeRows: rows }, 0, "aishe")).toBe(false);
  const coterieOnly: ProjectDraft = {
    ...emptyProjectDraft("Cameras", "aishe"),
    scope: 3,
    pcContributors: ["aishe"],
    stakeRows: [{ source: "coterie", name: "Resources", focus: "", qty: 1 }],
  };
  expect(stakeRequirementsMet(coterieOnly, 3, "aishe")).toBe(true);
  expect(stakeRequirementsMet({ ...coterieOnly, stakeRows: [] }, 3, "aishe")).toBe(false);
  const sharedByContributor: ProjectDraft = {
    ...emptyProjectDraft("Shared", "aishe"),
    scope: 1,
    pcContributors: ["aishe", "rashid"],
    stakeRows: [
      { source: "aishe", name: "Status", focus: "", qty: 1 },
      { source: "rashid", name: "Resources", focus: "", qty: 1, coterie: true },
    ],
  };
  expect(stakeRequirementsMet(sharedByContributor, 1, "aishe")).toBe(true);
  const extra = { source: "aishe", name: "Influence", focus: "", qty: 2, extra: true as const };
  expect(stakeRequirementsMet({ ...draft, stakeRows: [...rows, extra] }, 0, "aishe")).toBe(true);
  const oversizedExtra = { ...draft, scope: 6, stakeRows: [...rows.slice(0, 3), { ...extra, qty: 10 }] };
  expect(projectCommittedStake(oversizedExtra, "aishe")).toBe(8);
  expect(stakeRequirementsMet(oversizedExtra, 0, "aishe")).toBe(false);
  const project: SessionRecord = { ...session("volunteers", "aishe"), kind: "project-launch", stage: "stake", draft };
  expect(publicSessions([project], "fomorach")).toHaveLength(1);
  expect(publicSessions([project], "lordLucien")).toHaveLength(1);
  expect(publicSessions([project], "blackCaesar")).toHaveLength(0);
});

it("merges stake edits by Advantage and removes only the stakes of a withdrawn volunteer", () => {
  const draft = emptyProjectDraft("Watch", "aishe");
  const invited = patchProjectStake(draft, "aishe", { latePc: { key: "rashid", enabled: true } }, false);
  if (!("draft" in invited)) throw new Error(invited.error);
  const npc = { lateNpc: { name: "Courier", advantage: "Safe transport", qty: 2 } };
  expect(patchProjectStake(invited.draft, "aishe", npc, false)).toHaveProperty("error");
  const added = patchProjectStake(invited.draft, "aishe", npc, true);
  if (!("draft" in added)) throw new Error(added.error);
  const row = { source: "rashid", name: "Allies", focus: "", qty: 1 };
  const edited = patchProjectStake(added.draft, "aishe", { previousStakeRows: [], stakeRows: [row] }, false);
  if (!("draft" in edited)) throw new Error(edited.error);
  expect(edited.draft.stakeRows).toMatchObject([{ source: "Courier", qty: 2 }, row]);
  const withdrawn = patchProjectStake(edited.draft, "aishe", { latePc: { key: "rashid", enabled: false } }, false);
  expect(withdrawn).toMatchObject({ draft: {
    lateContributors: { pcContributors: [], otherContributors: ["Courier"] },
    stakeRows: [{ source: "Courier", qty: 2 }],
  } });
  expect(patchProjectStake({ ...invited.draft, requiredStakeMods: { rashid: 1 } }, "aishe",
    { latePc: { key: "rashid", enabled: false } }, false)).toHaveProperty("error");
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
  it("checks the latest card-imposed stake before committing Launch", async () => {
    const draft = { ...emptyProjectDraft("Watch", "aishe"), scope: 1, requiredStakeMods: { aishe: 1 } };
    let stored: SessionRecord[] = [{ ...session("project", "aishe"), kind: "project-launch", stage: "stake", draft }];
    const storage = {
      get: async () => stored,
      put: async (_: string, value: SessionRecord[]) => { stored = value; },
    };
    const registry = new SessionRegistryV2({
      storage: { ...storage, transaction: async (run: (tx: typeof storage) => Promise<Response>) => run(storage) },
    } as unknown as ConstructorParameters<typeof SessionRegistryV2>[0]);
    const request = (body: object) => registry.fetch(new Request("https://registry/stake", {
      method: "POST", body: JSON.stringify({ sessionId: "project", ...body }),
    }));
    const standard = { source: "aishe", name: "Resources", focus: "", qty: 3 };
    const extra = { source: "aishe", name: "Influence", focus: "", qty: 1, extra: true };
    expect((await request({ patch: { stakeRows: [standard] } })).ok).toBe(true);
    expect((await request({ launch: true })).status).toBe(400);
    const patch = { previousStakeRows: [standard], stakeRows: [standard, extra] };
    expect((await request({ patch })).status).toBe(400);
    expect((await request({ patch, canEditOwnerExtra: true })).ok).toBe(true);
    expect((await request({ launch: true })).ok).toBe(true);
    expect(stored[0]?.stage).toBe("ongoing");
    expect(stored[0]?.status).toBe("open");
    expect((await request({ patch: { stakeRows: [] } })).status).toBe(400);
  });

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
      draft: {
        ...emptyProjectDraft("Watch", "aishe"), projectDie: 5, projectDieModifier: 2,
        startDate: { year: 2026, month: 9, day: 1 }, incrementUnit: "days", scope: 1,
        lateContributors: { pcContributors: ["rashid"], otherContributors: [] },
      },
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
      presentDay: { year: 2026, month: 9, day: 4 }, sessionNum: 5,
      queue: [
        { postGame: { project: { id: "project", op: "addDie", amount: 2 } } },
        { postGame: { project: { id: "project", op: "halveDie" } } },
        { id: "breakthrough", broadcastMsg: "The Increment was reduced.",
          postGame: { project: { id: "project", op: "stepUnit" } } },
        { id: "pyrrhic", broadcastMsg: "The Scope was reduced.",
          postGame: { project: { id: "project", op: "reduceScope" } } },
        { postGame: { project: { id: "project", op: "addStake", additions: { aishe: 2, rashid: 1 } } } },
        { postGame: { project: { id: "project", op: "addStake", additions: { rashid: 1 } } } },
        { helper: "queueTracker", effectData: { tracker: "willpower", amount: 2 } },
        { helper: "queueConditions", broadcastMsg: "The Condition lasts until the end of the Session after next.",
          effectData: { durationOffset: 2 } },
      ],
    };
    const first = await (await post("finish", finish)).json() as { queue: { broadcastMsg?: string }[] };
    const retry = await (await post("finish", finish)).json() as { queue: typeof first.queue };
    expect(retry.queue).toEqual(first.queue);
    expect(first.queue[0]?.broadcastMsg).toBe("Aishe delayed their 'Watch' Project from Sep. 8, 2026 to Sep. 10, 2026.");
    expect(first.queue[1]?.broadcastMsg).toBe("Aishe advanced their 'Watch' Project from Sep. 10, 2026 to Sep. 7, 2026.");
    expect(first.queue.slice(2, 4).map((entry) => entry.broadcastMsg)).toEqual([undefined, undefined]);
    expect(stored[0]?.storytellerNotices?.[0]?.notice).toContain("cannot reduce the Increment");
    expect(first.queue.at(-1)).toMatchObject({ broadcastMsg: "The Condition lasts until the end of Session Seven.", effectData: { endsAtSession: 7 } });
    expect(stored[0]?.draft).toMatchObject({ projectDie: 5, projectDieModifier: 1, scope: 1 });
    expect(stored[0]?.draft?.requiredStakeMods).toEqual({ aishe: 2, rashid: 2 });
    expect(stored[0]?.draft?.lateContributors.pcContributors).toEqual([]);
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

  it("shows full NPC Project truth for VISIBLE and the Partial mask for PARTIAL (pin 38)", () => {
    const npc: SessionRecord = {
      id: "npc-vis",
      charKey: "npc",
      ownerKind: "npc",
      npcOwnerLabel: "True Owner",
      kind: "project-launch",
      stage: "ongoing",
      subject: {
        rollId: "npc-vis",
        color: "Black",
        rollType: "project-launch",
        playerLabel: "True Title",
        margin: 2,
        result: "Win",
      },
      draft: {
        ...emptyProjectDraft("True Title", null),
        goal: "True Goal",
        rewards: "True Rewards",
        otherContributors: ["Secret Ally"],
      },
      visibilityByPc: {
        aishe: "VISIBLE",
        blackCaesar: "HIDDEN",
        fomorach: "HIDDEN",
        lordLucien: "HIDDEN",
        rashid: "PARTIAL",
      },
      partialPresentation: {
        ...emptyNpcPartialPresentation(),
        title: "Cover Title",
        ownerLabel: "Cover Owner",
        goal: "Cover Goal",
        rewards: "Cover Rewards",
        contributors: ["Public Friend"],
      },
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "open",
      finalTotal: 2,
      createdAt: 1,
    };
    const visible = publicSessions([npc], "aishe")[0];
    expect(visible?.draft?.title).toBe("True Title");
    expect(visible?.draft?.goal).toBe("True Goal");
    expect(visible?.draft?.rewards).toBe("True Rewards");
    expect(visible?.npcOwnerLabel).toBe("True Owner");
    expect(visible?.partialPlayerUi).toBeUndefined();

    const partial = publicSessions([npc], "rashid")[0];
    expect(partial?.draft?.title).toBe("Cover Title");
    expect(partial?.draft?.goal).toBe("Cover Goal");
    expect(partial?.npcOwnerLabel).toBe("Cover Owner");
    expect(partial?.partialPlayerUi?.title).toBe("Cover Title");
    expect(publicSessions([npc], "fomorach")).toEqual([]);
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

  it("uses endDateOverride instead of the calculated end date", () => {
    expect(endDateFrom({
      startDate: { year: 2026, month: 1, day: 15 },
      incrementUnit: "months",
      incrementNum: 1,
      projectDie: 10,
      projectDieModifier: 0,
      endDateOverride: { year: 2026, month: 3, day: 2 },
    })).toEqual({ year: 2026, month: 3, day: 2 });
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

  it("reopens legacy finished+collected-pending as open ongoing", () => {
    const session: SessionRecord = {
      id: "legacy-1",
      charKey: "lordLucien",
      kind: "project-launch",
      stage: "collected-pending",
      subject: {
        rollId: "legacy-1",
        color: "Brown",
        rollType: "project-launch",
        playerLabel: "Lord Lucien",
        margin: 2,
        result: "Critical Win",
      },
      draft: {
        ...emptyProjectDraft("Handoff", "lordLucien"),
        startDate: { year: 2026, month: 9, day: 8 },
        incrementUnit: "weeks",
        incrementNum: 1,
        projectDie: 8,
      },
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "finished",
      finalTotal: 2,
      createdAt: 1,
    };
    const next = normalizeSession(session);
    expect(next.stage).toBe("ongoing");
    expect(next.status).toBe("open");
  });

  it("marks a recovered Critical Win ongoing for lasting Companion + sheet sync", () => {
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

describe("sheet eligibility", () => {
  it("includes PC-owned ongoing projects and NPC projects with PC stake", () => {
    const pc: SessionRecord = {
      id: "pc-1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      subject: {
        rollId: "pc-1", color: "Pink", rollType: "project-launch",
        playerLabel: "Aishe", margin: 1, result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Own", "aishe"),
        stakeRows: [],
        reviewLaunchOutcome: {
          dice: [], pairedCrit: [], poolSize: 2, difficulty: 2, successes: 3, tens: 0,
          margin: 1, label: "Win", hasCriticalPair: false,
        },
      },
      playerToken: "p", observerToken: "o", stToken: "s",
      status: "open", finalTotal: 1, createdAt: 1,
    };
    expect(isSheetEligibleOngoing(pc)).toBe(true);
    expect(isSheetMirrorLive(pc)).toBe(false);
    expect(isSheetMirrorLive({ ...pc, deckBroadcastAcked: true })).toBe(true);
    expect(buildTtsCollectPayload(pc)?.displaySources).toEqual(["aishe"]);

    const npc: SessionRecord = {
      ...pc,
      id: "npc-1",
      charKey: "npc",
      ownerKind: "npc",
      npcOwnerLabel: "Mylène",
      draft: {
        ...emptyProjectDraft("Npc", null),
        stakeRows: [{ source: "rashid", name: "Resources", focus: "", qty: 1 }],
        reviewLaunchOutcome: pc.draft!.reviewLaunchOutcome,
        pcContributors: ["rashid"],
      },
      subject: { ...pc.subject, rollId: "npc-1", playerLabel: "Mylène" },
    };
    expect(isSheetEligibleOngoing(npc)).toBe(true);
    expect(buildTtsCollectPayload(npc)?.displaySources).toEqual(["rashid"]);
    expect(buildTtsCollectPayload(npc)?.fields.owner).toBe("rashid");

    const revealedOnly: SessionRecord = {
      ...npc,
      id: "npc-2",
      draft: {
        ...emptyProjectDraft("Hidden stake", null),
        stakeRows: [{ source: "npc-ally", name: "Influence", focus: "", qty: 2 }],
        reviewLaunchOutcome: pc.draft!.reviewLaunchOutcome,
      },
    };
    expect(isSheetEligibleOngoing(revealedOnly)).toBe(false);

    const finished: SessionRecord = { ...pc, status: "finished" };
    expect(isSheetEligibleOngoing(finished)).toBe(false);
  });
});

describe("pending Launch broadcast", () => {
  const reviewFail = {
    dice: [] as [], pairedCrit: [] as [], poolSize: 4, difficulty: 4, successes: 2, tens: 0,
    margin: -2, label: "Failure" as const, hasCriticalPair: false,
  };
  const reviewWin = {
    ...reviewFail, margin: 2, successes: 6, label: "Win" as const,
  };

  it("lists settled ongoing and abandoned projects after a Launch roll", () => {
    const launched: SessionRecord = {
      id: "deck-1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      subject: {
        rollId: "deck-1", color: "Pink", rollType: "project-launch",
        playerLabel: "Aishe", margin: 1, result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Broken Plan", "aishe"),
        startDate: { year: 2026, month: 9, day: 22 },
        incrementUnit: "weeks",
        incrementNum: 2,
        reviewLaunchOutcome: reviewFail,
      },
      playerToken: "p", observerToken: "o", stToken: "s",
      status: "open", finalTotal: 1, createdAt: 1,
      deckRoomId: "room-1",
      finalizedDeckQueue: {
        roomId: "room-1",
        queue: [{ id: "e1", broadcastMsg: "Aishe gains Oblivion." }],
      },
    };
    const pending = pendingLaunchBroadcastSessions([launched], { year: 2026, month: 1, day: 1 });
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({
      sessionId: "deck-1",
      label: "Broken Plan",
      settlement: "launched",
      initialOutcome: "FAILURE",
      initialMargin: -2,
      deckPlayed: true,
      deckScore: 3,
      adjustedMargin: 1,
      adjustedOutcome: "WIN",
      completedAlready: false,
      roomId: "room-1",
    });
    expect(pending[0]?.sheetSync?.action).toBe("upsert");
    expect(pending[0]?.sheetSync?.fields.owner).toBe("aishe");

    expect(pending[0]?.broadcastType).toBe("Spotlight");
    expect(pendingLaunchBroadcastSessions([{ ...launched, broadcastType: "Cornerstone" }])[0]?.broadcastType).toBe("Cornerstone");
    expect(pendingLaunchBroadcastSessions([{ ...launched, deckBroadcastAcked: true }])[0]?.companionAcked).toBe(true);
    expect(pendingLaunchBroadcastSessions([{ ...launched, stage: "stake" }])).toEqual([]);

    const abandoned: SessionRecord = {
      ...launched,
      id: "abandon-1",
      stage: "abandoned",
      status: "abandoned",
      subject: { ...launched.subject, rollId: "abandon-1", margin: -2, result: "Failure" },
      finalTotal: -2,
      draft: { ...launched.draft!, reviewLaunchOutcome: reviewFail },
      finalizedDeckQueue: undefined,
    };
    const collapsed = pendingLaunchBroadcastSessions([abandoned]);
    expect(collapsed).toHaveLength(1);
    expect(collapsed[0]).toMatchObject({
      settlement: "collapsed",
      deckPlayed: false,
      initialOutcome: "FAILURE",
      completedAlready: false,
    });
  });

  it("reports the roll before the Deck and the Deck score after a real finish", () => {
    const inDeck: SessionRecord = {
      id: "deck-2",
      charKey: "aishe",
      kind: "project-launch",
      stage: "complications",
      subject: {
        rollId: "deck-2", color: "Pink", rollType: "launch",
        playerLabel: "Aishe", margin: -2, result: "Failure",
      },
      // No stored roll on the draft: the snapshot taken at deck finish must be enough.
      draft: {
        ...emptyProjectDraft("Squeeze City Hall", "aishe"),
        startDate: { year: 2026, month: 10, day: 2 },
        incrementUnit: "weeks",
        incrementNum: 2,
      },
      playerToken: "p", observerToken: "o", stToken: "s",
      status: "open", finalTotal: null, createdAt: 1,
      deckRoomId: "room-2",
    };
    const finished = applyComplicationsFinish(inDeck, {
      complicationsTotal: 2,
      adjustedMargin: 0,
      target: { margin: -2, result: "Failure" },
    });
    const launched: SessionRecord = {
      ...finished,
      stage: "ongoing",
      status: "open",
      finalizedDeckQueue: { roomId: "room-2", queue: [{ id: "e1", broadcastMsg: "Aishe gains Oblivion." }] },
    };
    const [pending] = pendingLaunchBroadcastSessions([launched], { year: 2026, month: 1, day: 1 });
    expect(pending).toMatchObject({
      initialOutcome: "FAILURE",
      initialMargin: -2,
      deckPlayed: true,
      deckScore: 2,
      adjustedMargin: 0,
      adjustedOutcome: "WIN",
    });

    // Rows finished before the snapshot existed fall back to the deck's recorded target.
    const { launchBeforeDeck: _snapshot, ...legacy } = launched;
    const [fromLegacy] = pendingLaunchBroadcastSessions([{
      ...legacy,
      awaitingDeckEffects: [{ roomId: "room-2", finalTotal: 2, subject: inDeck.subject }],
    }], { year: 2026, month: 1, day: 1 });
    expect(fromLegacy).toMatchObject({ initialOutcome: "FAILURE", initialMargin: -2, deckScore: 2 });
  });

  it("flags already-due ongoing projects as completedAlready", () => {
    const due: SessionRecord = {
      id: "due-1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      subject: {
        rollId: "due-1", color: "Pink", rollType: "project-launch",
        playerLabel: "Aishe", margin: 2, result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Past Work", "aishe"),
        startDate: { year: 2025, month: 1, day: 1 },
        incrementUnit: "weeks",
        incrementNum: 1,
        reviewLaunchOutcome: reviewWin,
      },
      playerToken: "p", observerToken: "o", stToken: "s",
      status: "open", finalTotal: 2, createdAt: 1,
    };
    const pending = pendingLaunchBroadcastSessions([due], { year: 2026, month: 12, day: 1 });
    expect(pending[0]?.completedAlready).toBe(true);
    expect(pending[0]?.settlement).toBe("launched");
    expect(pending[0]?.deckPlayed).toBe(false);
  });
});

describe("Rush unlock board membership", () => {
  it("shows an unlocked ongoing Project to the Crisis Management rusher", () => {
    const session: SessionRecord = {
      id: "rush-1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      subject: {
        rollId: "rush-1", color: "Pink", rollType: "project-launch",
        playerLabel: "Aishe", margin: 2, result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Haven", "aishe"),
        rushUnlocks: [{ player: "rashid", modifier: 0, source: "Crisis Management" }],
      },
      playerToken: "p", observerToken: "o", stToken: "s",
      status: "open", finalTotal: 2, createdAt: 1,
    };
    const visible = publicSessions([session], "rashid");
    expect(visible.map((row) => row.id)).toEqual(["rush-1"]);
    expect(visible[0]?.join.token).toBe("o");
  });
});

describe("Dashboard sheet-sync payload", () => {
  it("shapes an ongoing project for TTS upsert with stake rows", () => {
    const session: SessionRecord = {
      id: "launch-1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      subject: {
        rollId: "launch-1",
        color: "Pink",
        rollType: "project-launch",
        playerLabel: "Aishe",
        margin: 2,
        result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Spy Ring", "aishe"),
        goal: "Watch the docks",
        scope: 2,
        incrementUnit: "weeks",
        incrementNum: 2,
        startDate: { year: 2026, month: 3, day: 1 },
        difficulty: 4,
        launchSkill: "Investigation",
        launchAdvantage: "aishe:Contacts:",
        projectDieModifier: 1,
        rewards: "A safehouse",
        stakeRows: [
          { source: "aishe", name: "Resources", focus: "", qty: 2 },
          { source: "npc-ally", name: "Influence", focus: "", qty: 1 },
        ],
        reviewLaunchOutcome: {
          dice: [],
          pairedCrit: [],
          poolSize: 5,
          difficulty: 4,
          successes: 6,
          tens: 0,
          margin: 2,
          label: "Win",
          hasCriticalPair: false,
        },
      },
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "open",
      finalTotal: 2,
      createdAt: 1,
    };
    const payload = buildTtsCollectPayload(session);
    expect(payload).toMatchObject({
      action: "upsert",
      sessionId: "launch-1",
      charKey: "aishe",
      label: "Spy Ring",
      displaySources: ["aishe"],
      fields: {
        owner: "aishe",
        goal: "Spy Ring",
        scope: 2,
        increment: "weekly",
        incrementNum: 2,
        launchRollSkill: "Investigation",
        launchRollResult: "win",
        launchRollMargin: 2,
        projectDieMod: 1,
      },
    });
    expect(payload?.stakeRows).toEqual([{ source: "aishe", name: "Resources", focus: "", qty: 2 }]);
    expect(payload?.warnings.some((row) => row.includes("npc-ally"))).toBe(true);
    expect(typeof payload?.revision).toBe("string");
    expect(JSON.parse(payload?.revision ?? "{}")).toMatchObject({ mirror: 3, fields: { incrementNum: 2 } });
    // Sheet sync waits for Broadcast (deckBroadcastAcked).
    expect(pendingCollectSessions([session])).toHaveLength(0);
    expect(pendingCollectSessions([{ ...session, deckBroadcastAcked: true }])).toHaveLength(1);
  });

  it("requeues a live mirror whose ack still holds the pre-incrementNum revision", () => {
    const session: SessionRecord = {
      id: "launch-1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      deckBroadcastAcked: true,
      subject: {
        rollId: "launch-1",
        color: "Pink",
        rollType: "project-launch",
        playerLabel: "Aishe",
        margin: 2,
        result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Spy Ring", "aishe"),
        incrementUnit: "days",
        incrementNum: 2,
        startDate: { year: 2026, month: 9, day: 24 },
        reviewLaunchOutcome: {
          dice: [],
          pairedCrit: [],
          poolSize: 5,
          difficulty: 4,
          successes: 6,
          tens: 0,
          margin: 2,
          label: "Win",
          hasCriticalPair: false,
        },
      },
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "open",
      finalTotal: 2,
      createdAt: 1,
    };
    const payload = buildTtsCollectPayload(session);
    expect(payload).not.toBeNull();
    const staleRevision = JSON.stringify({
      id: session.id,
      fields: payload?.fields,
      stakeRows: payload?.stakeRows,
      displaySources: payload?.displaySources,
    });
    expect(pendingCollectSessions([{ ...session, ttsMirrorRevision: staleRevision }])).toHaveLength(1);
    expect(pendingCollectSessions([{ ...session, ttsMirrorRevision: payload?.revision }])).toHaveLength(0);
    expect(pendingCollectSessions(
      [{ ...session, ttsMirrorRevision: payload?.revision }],
      undefined,
      { includeAcked: true },
    )).toEqual([expect.objectContaining({ action: "upsert", revision: payload?.revision })]);
  });

  it("drops due-complete mirrors from pending upserts and queues a TTS remove", () => {
    const session: SessionRecord = {
      id: "launch-due",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      deckBroadcastAcked: true,
      ttsMirrorRevision: "rev-live",
      subject: {
        rollId: "launch-due", color: "Pink", rollType: "project-launch",
        playerLabel: "Aishe", margin: 1, result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Due Ring", "aishe"),
        incrementUnit: "days",
        incrementNum: 1,
        startDate: { year: 2026, month: 9, day: 1 },
        projectDie: 0,
        reviewLaunchOutcome: {
          dice: [], pairedCrit: [], poolSize: 2, difficulty: 2, successes: 3, tens: 0,
          margin: 1, label: "Win", hasCriticalPair: false,
        },
      },
      playerToken: "p", observerToken: "o", stToken: "s",
      status: "open", finalTotal: 1, createdAt: 1,
    };
    const present = { year: 2026, month: 9, day: 1 };
    expect(pendingCollectSessions([session], present)).toEqual([
      expect.objectContaining({ action: "remove", sessionId: "launch-due" }),
    ]);
    expect(pendingCollectSessions([{ ...session, ttsMirrorRevision: "remove:launch-due:1" }], present)).toHaveLength(0);
    expect(pendingCollectSessions(
      [{ ...session, ttsMirrorRevision: "remove:launch-due:1" }],
      present,
      { includeAcked: true },
    )).toEqual([{ action: "remove", sessionId: "launch-due", revision: "remove:launch-due:1" }]);
  });

  it("acks sheet sync by keeping the companion session and recording revision", async () => {
    let stored: SessionRecord[] = [{
      id: "launch-1",
      charKey: "aishe",
      kind: "project-launch",
      stage: "ongoing",
      deckBroadcastAcked: true,
      subject: {
        rollId: "launch-1", color: "Pink", rollType: "project-launch",
        playerLabel: "Aishe", margin: 1, result: "Win",
      },
      draft: {
        ...emptyProjectDraft("Spy Ring", "aishe"),
        scope: 1,
        incrementUnit: "days",
        startDate: { year: 2026, month: 1, day: 1 },
        difficulty: 2,
        launchSkill: "Politics",
        stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 1 }],
        reviewLaunchOutcome: {
          dice: [], pairedCrit: [], poolSize: 2, difficulty: 2, successes: 3, tens: 0,
          margin: 1, label: "Win", hasCriticalPair: false,
        },
      },
      playerToken: "p", observerToken: "o", stToken: "s",
      status: "open", finalTotal: 1, createdAt: 1,
    }];
    const storage = {
      get: async () => stored,
      put: async (_: string, value: SessionRecord[]) => { stored = value; },
    };
    const registry = new SessionRegistryV2({
      storage: { ...storage, transaction: async (run: (tx: typeof storage) => Promise<Response>) => run(storage) },
    } as unknown as ConstructorParameters<typeof SessionRegistryV2>[0]);
    const pending = await registry.fetch(new Request("https://registry/pending-collect"));
    expect((await pending.json() as { sessions: unknown[] }).sessions).toHaveLength(1);
    const ack = await registry.fetch(new Request("https://registry/ack-collected", {
      method: "POST",
      body: JSON.stringify({ sessionId: "launch-1", revision: "rev-1" }),
    }));
    expect(ack.ok).toBe(true);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.ttsMirrorRevision).toBe("rev-1");
    expect(stored[0]?.stage).toBe("ongoing");
  });
});
