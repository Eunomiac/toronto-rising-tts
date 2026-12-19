import { describe, expect, it } from "vitest";
import {
  displayStakes,
  draftFieldDiff,
  draftFromProject,
  emptyProjectDraft,
  formatProjectIncrementLabel,
  launchMissing,
  launchResultMissing,
  parseDateInput,
  parseProjectsSnapshot,
  projectsDueNearPresent,
  projectsForSource,
  rebaseDraft,
  stakeCapacity,
  stakeClass
} from "./projects.js";

const raw = {
  ok: true,
  presentDayText: "Jun. 3, 2027",
  presentDay: { year: 2027, month: 6, day: 3 },
  sources: [{ key: "rashid", label: "Rashid Abdulrahman", color: "Red" }, { key: "coterie", label: "Coterie" }],
  advantages: {
    rashid: [{ name: "Resources", focus: "", label: "Resources", free: 1 }],
    coterie: []
  },
  order: { rashid: ["p2", "p1"], coterie: [] },
  increments: [{ key: "weekly", label: "Weekly" }],
  projects: [
    {
      id: "p1",
      owner: "rashid",
      phase: "inProgress",
      goal: "Take the docks",
      scope: 3,
      startDate: { year: 2027, month: 5, day: 1 },
      increment: "weekly",
      projectDieMod: 0,
      launchRollSkill: "Politics",
      launchRollAdvantage: "Resources",
      launchRollDifficulty: 5,
      numContributors: 1,
      launchRollResult: "win",
      launchRollMargin: 2,
      stakeRows: [
        { source: "rashid", name: "Resources", focus: "", qty: 2 },
        { source: "coterie", qty: 0 }
      ],
      derived: { autoPhase: "inProgress", requiredStake: 2, sumStake: 2, die: 6, startText: "May 1, 2027", endText: "Jul. 10, 2027", beginEligible: false, beginMessage: "", launchEligible: false, launchRollDisplay: "Politics + Resources", displayFor: ["rashid", "coterie"] }
    },
    { id: "p2", owner: "rashid", phase: "setup", goal: "", stakeRows: [], derived: [] }
  ]
};

describe("parseProjectsSnapshot", () => {
  it("parses projects, order, and Lua empty-table arrays", () => {
    const snapshot = parseProjectsSnapshot(raw);
    expect(snapshot.ok).toBe(true);
    expect(projectsForSource(snapshot, "rashid").map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(projectsForSource(snapshot, "coterie")).toEqual([]);
    const p1 = snapshot.projects.find((p) => p.id === "p1");
    expect(p1?.derived.die).toBe(6);
    expect(p1?.incrementNum).toBe(1);
    expect(formatProjectIncrementLabel("daily", 1, [{ key: "daily", label: "Daily" }])).toBe("Daily");
    expect(formatProjectIncrementLabel("daily", 2, [{ key: "daily", label: "Daily" }])).toBe("every 2 days");
    expect(formatProjectIncrementLabel("yearly", 2, [{ key: "yearly", label: "Yearly" }])).toBe("every 2 years");
    expect(p1?.stakeRows[1]).toEqual({ source: "coterie", name: "", focus: "", qty: 0 });
    const p2 = snapshot.projects.find((p) => p.id === "p2");
    expect(p2?.scope).toBeNull();
    expect(p2?.derived.displayFor).toEqual([]);
  });

  it("returns the host error when ok is false", () => {
    expect(parseProjectsSnapshot({ ok: false, error: "nope" }).error).toBe("nope");
  });
});

const dueProject = (
  id: string,
  day: { year: number; month: number; day: number },
  phase = "inProgress"
): { id: string; owner: string; phase: string; goal: string; derived: { endDate: typeof day; endText: string } } => ({
  id,
  owner: "rashid",
  phase,
  goal: id,
  derived: { endDate: day, endText: `${day.year}-${day.month}-${day.day}` }
});

describe("projectsDueNearPresent", () => {
  it("keeps every project ending within seven days, then fills to five with the next active endings", () => {
    const snapshot = parseProjectsSnapshot({
      ok: true,
      presentDay: { year: 2026, month: 11, day: 25 },
      projects: [
        dueProject("later", { year: 2026, month: 12, day: 20 }),
        dueProject("soon", { year: 2026, month: 11, day: 28 }),
        dueProject("past", { year: 2026, month: 11, day: 18 }),
        dueProject("old", { year: 2026, month: 11, day: 10 }),
        dueProject("after", { year: 2027, month: 1, day: 4 }),
        dueProject("done", { year: 2026, month: 12, day: 8 }, "complete"),
        { id: "undated", owner: "rashid", phase: "inProgress", goal: "No date", derived: {} }
      ]
    });
    expect(projectsDueNearPresent(snapshot).map((project) => project.id)).toEqual(["past", "soon", "later", "after"]);
  });

  it("shows more than five when they all end inside the seven-day window", () => {
    const snapshot = parseProjectsSnapshot({
      ok: true,
      presentDay: { year: 2026, month: 11, day: 25 },
      projects: [
        ...[19, 20, 21, 22, 23, 24].map((day) => dueProject(`d${day}`, { year: 2026, month: 11, day })),
        dueProject("far", { year: 2026, month: 12, day: 20 })
      ]
    });
    expect(projectsDueNearPresent(snapshot).map((project) => project.id)).toEqual(["d19", "d20", "d21", "d22", "d23", "d24"]);
  });
});

describe("stakes", () => {
  it("classifies and limits displayed stakes", () => {
    const p1 = parseProjectsSnapshot(raw).projects.find((p) => p.id === "p1");
    if (!p1) throw new Error("missing p1");
    expect(displayStakes(p1)).toHaveLength(1);
    expect(stakeClass(p1.stakeRows[0]!, "rashid")).toBe("self");
    expect(stakeClass(p1.stakeRows[0]!, "aishe")).toBe("other");
    expect(stakeClass(p1.stakeRows[1]!, "rashid")).toBe("coterie");
  });

  it("adds this project's held dots back to free capacity", () => {
    const snapshot = parseProjectsSnapshot(raw);
    const p1 = snapshot.projects.find((p) => p.id === "p1");
    const row = { source: "rashid", name: "Resources", focus: "" };
    expect(stakeCapacity(snapshot, undefined, row)).toBe(1);
    expect(stakeCapacity(snapshot, p1, row)).toBe(3);
  });
});

describe("launch readiness", () => {
  const ready = {
    ...emptyProjectDraft("blackCaesar", { year: 2026, month: 10, day: 12 }),
    goal: "Take the Distillery",
    scope: "3",
    increment: "weeks",
    launchRollSkill: "Politics",
    launchRollAdvantage: "Influence"
  };

  it("lists the setup fields the launch roll still needs, with Difficulty covered by Scope", () => {
    expect(launchMissing(emptyProjectDraft("", null))).toEqual([
      "owner", "goal", "scope", "increment", "startDate", "launchRollSkill", "launchRollAdvantage", "launchRollDifficulty"
    ]);
    expect(launchMissing(ready)).toEqual([]);
    expect(launchMissing({ ...ready, scope: "", launchRollDifficulty: "5" })).toEqual(["scope"]);
  });

  it("asks for the Result, then the Margin of a plain Win", () => {
    expect(launchResultMissing(ready)).toBe("launchRollResult");
    expect(launchResultMissing({ ...ready, launchRollResult: "win" })).toBe("launchRollMargin");
    expect(launchResultMissing({ ...ready, launchRollResult: "win", launchRollMargin: "2" })).toBeNull();
    expect(launchResultMissing({ ...ready, launchRollResult: "criticalWin" })).toBeNull();
  });
});

describe("drafts", () => {
  it("diffs only changed fields and converts types", () => {
    const p1 = parseProjectsSnapshot(raw).projects.find((p) => p.id === "p1");
    if (!p1) throw new Error("missing p1");
    const base = draftFromProject(p1);
    expect(draftFieldDiff(base, base)).toEqual({});
    expect(draftFieldDiff({ ...base, scope: "4", launchRollMargin: "" }, base)).toEqual({ scope: 4, launchRollMargin: "" });
    expect(draftFieldDiff({ ...base, startDate: "2027-07-04" }, base)).toEqual({ startDate: { year: 2027, month: 7, day: 4 } });
  });

  it("sends non-empty fields for a new project", () => {
    const draft = { ...emptyProjectDraft("rashid", { year: 2027, month: 6, day: 3 }), goal: "Win" };
    expect(draftFieldDiff(draft, null)).toEqual({
      owner: "rashid",
      goal: "Win",
      startDate: { year: 2027, month: 6, day: 3 },
      numContributors: 1,
      projectDieMod: 0
    });
  });

  it("rebases untouched fields onto fresh TTS values", () => {
    const old = emptyProjectDraft("rashid", null);
    const draft = { ...old, goal: "typed" };
    const fresh = { ...old, scope: "3", launchRollDifficulty: "5" };
    const out = rebaseDraft(draft, old, fresh);
    expect(out.goal).toBe("typed");
    expect(out.launchRollDifficulty).toBe("5");
  });

  it("parses date input values", () => {
    expect(parseDateInput("1888-02-29")).toEqual({ year: 1888, month: 2, day: 29 });
    expect(parseDateInput("June 3")).toBeNull();
  });
});
