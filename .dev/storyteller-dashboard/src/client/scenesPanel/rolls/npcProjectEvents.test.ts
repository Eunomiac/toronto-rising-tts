import { describe, expect, it } from "vitest";
import type { Project } from "../../pcSheet/projects";
import {
  eventsInPresentWindow,
  eventTiming,
  groupNpcProjects,
  mergeDueList,
  parseChronicleDate,
  ownerDisplayName,
  eventFiredMoreThanOneDayAgo,
  eventCoveredByActiveAreas,
  eventHasAreaOfFocus,
  ownerInitials,
  parseNpcProjectEvents,
  projectDie,
  type NpcProjectEvent
} from "./npcProjectEvents";

const row = (overrides: Record<string, string> = {}): Record<string, string> => ({
  "Project Key": "sampleProject",
  "Owner Key": "lucasMerrow",
  "Event Num": "1",
  "Event Date": "Dec. 19, 2026",
  "Event Status": "UPCOMING",
  "Event Summary": "The seventh shop",
  "Event Description": "The proprietors vote.",
  "The Lead": "Ask Max.",
  "Areas of Focus": "anarchs,elysium",
  "Project Goal": "Buy out Corktown.",
  "Ambition Served": "Keep the shops.",
  "Rewards for Looting": "The shop ledgers.",
  "Means of Hijacking": "A forged delivery.",
  "Potential Encounter": "A night clerk.",
  "After Completion": "The shops stay open.",
  "Project Notes": "Watch Max.",
  "Start Date": "Oct. 1, 2026",
  "End Date": "Jan. 9, 2027",
  "Increment Num": "1",
  "Increment Unit": "Week",
  ...overrides
});

const events = (): readonly NpcProjectEvent[] => parseNpcProjectEvents([
  row({ "Event Num": "1", "Event Date": "Dec. 13, 2026" }),
  row({ "Event Num": "2", "Event Date": "Dec. 19, 2026" }),
  row({ "Event Num": "3", "Event Date": "Jan. 10, 2027" }),
  row({ "Event Num": "4", "Event Date": "Jan. 20, 2027" })
]);

const pc = (id: string, end: { year: number; month: number; day: number }): Project => ({
  id,
  companionSessionId: null,
  owner: "red",
  phase: "inProgress",
  goal: id,
  scope: 1,
  startDate: { year: 2026, month: 10, day: 1 },
  increment: "week",
  incrementNum: 1,
  projectDieMod: 0,
  launchRollSkill: "",
  launchRollAdvantage: "",
  launchRollDifficulty: null,
  numContributors: 1,
  launchRollResult: "",
  launchRollMargin: null,
  stakeRows: [],
  derived: {
    autoPhase: "inProgress",
    requiredStake: null,
    sumStake: 0,
    die: 5,
    startText: "",
    endText: "",
    endDate: end,
    beginEligible: false,
    beginMessage: "",
    launchEligible: false,
    launchRollDisplay: "",
    displayFor: []
  }
});

describe("parseChronicleDate", () => {
  it("reads the chronicle month form", () => {
    expect(parseChronicleDate("Aug. 31, 2026")).toEqual({ year: 2026, month: 8, day: 31 });
    expect(parseChronicleDate("May 3, 2026")).toEqual({ year: 2026, month: 5, day: 3 });
    expect(parseChronicleDate("not a date")).toBeNull();
  });
});

describe("eventsInPresentWindow", () => {
  it("keeps the seven-day past and twenty-eight-day future boundaries", () => {
    const present = { year: 2026, month: 12, day: 19 };
    const kept = eventsInPresentWindow(events(), present).map((event) => event.eventNum);
    expect(kept).toEqual([1, 2, 3]);
    expect(eventsInPresentWindow(events(), null)).toEqual([]);
  });
});

describe("projectDie", () => {
  it("starts at 10 and drops by one for each elapsed tenth of the duration", () => {
    const start = { year: 2026, month: 10, day: 1 };
    const end = { year: 2026, month: 10, day: 11 };
    expect(projectDie(start, end, { year: 2026, month: 9, day: 30 })).toBe(10);
    expect(projectDie(start, end, start)).toBe(10);
    expect(projectDie(start, end, { year: 2026, month: 10, day: 2 })).toBe(9);
    expect(projectDie(start, end, end)).toBe(0);
  });
});

describe("eventFiredMoreThanOneDayAgo", () => {
  it("collapses events older than yesterday, and leaves yesterday and today full height", () => {
    const present = { year: 2026, month: 12, day: 22 };
    expect(eventFiredMoreThanOneDayAgo({ year: 2026, month: 12, day: 20 }, present)).toBe(true);
    expect(eventFiredMoreThanOneDayAgo({ year: 2026, month: 12, day: 21 }, present)).toBe(false);
    expect(eventFiredMoreThanOneDayAgo({ year: 2026, month: 12, day: 22 }, present)).toBe(false);
  });
});

describe("eventTiming", () => {
  it("greys past events and marks the next event on or after present day", () => {
    const timing = eventTiming(groupNpcProjects(events()).get("sampleProject")?.events ?? [], {
      year: 2026, month: 12, day: 19
    });
    expect(timing.get(1)).toBe("past");
    expect(timing.get(2)).toBe("next");
    expect(timing.get(3)).toBe("later");
  });
});

describe("parseNpcProjectEvents", () => {
  it("keeps project loot and hijack text with each event encounter", () => {
    const parsed = events();
    const project = groupNpcProjects(parsed).get("sampleProject");
    expect(parsed[0]?.potentialEncounter).toBe("A night clerk.");
    expect(project?.rewardsForLooting).toBe("The shop ledgers.");
    expect(project?.meansOfHijacking).toBe("A forged delivery.");
  });
});

describe("ownerInitials", () => {
  it("uses the named-character Initials value and falls back to the owner key", () => {
    const initials = new Map([["bee", "BEE"]]);
    expect(ownerInitials("bee", initials)).toBe("BEE");
    expect(ownerInitials("missing", initials)).toBe("missing");
  });
});

describe("ownerDisplayName", () => {
  it("uses the named-character full name and falls back to the owner key", () => {
    const names = new Map([["bee", "Beatrix Vega"]]);
    expect(ownerDisplayName("bee", names)).toBe("Beatrix Vega");
    expect(ownerDisplayName("missing", names)).toBe("missing");
  });
});

describe("eventHasAreaOfFocus", () => {
  it("matches one key in the comma-separated Areas of Focus list", () => {
    const event = events()[0]!;
    expect(eventHasAreaOfFocus(event, "elysium")).toBe(true);
    expect(eventHasAreaOfFocus(event, "anarchs")).toBe(true);
    expect(eventHasAreaOfFocus(event, "moonClub")).toBe(false);
  });
});

describe("eventCoveredByActiveAreas", () => {
  it("keeps an event only when one of its keys is in the active catalog", () => {
    const event = events()[0]!;
    expect(eventCoveredByActiveAreas(event, [{ label: "Elysium", key: "elysium" }])).toBe(true);
    expect(eventCoveredByActiveAreas(event, [{ label: "The Moon Club", key: "moonClub" }])).toBe(false);
    expect(eventCoveredByActiveAreas(event, [])).toBe(false);
  });
});

describe("mergeDueList", () => {
  it("orders PC project end dates and NPC event dates on one timeline", () => {
    const merged = mergeDueList(
      [pc("later-pc", { year: 2026, month: 12, day: 21 }), pc("soon-pc", { year: 2026, month: 12, day: 19 })],
      eventsInPresentWindow(events(), { year: 2026, month: 12, day: 19 })
    );
    expect(merged.map((entry) => entry.kind === "pc" ? entry.project.id : `${entry.event.projectKey}:${entry.event.eventNum}`)).toEqual([
      "sampleProject:1",
      "soon-pc",
      "sampleProject:2",
      "later-pc",
      "sampleProject:3"
    ]);
  });
});
