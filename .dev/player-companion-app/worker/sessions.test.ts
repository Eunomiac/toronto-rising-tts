/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import {
  addSession,
  approveComplete,
  emptyProjectDraft,
  endDateFrom,
  finishedSessions,
  finishSession,
  normalizeProjectStage,
  projectDashboardTitle,
  projectSection,
  publicSessions,
  removeSession,
  sortLibraryForPlayer,
  type SessionRecord,
} from "./sessions";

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
});
