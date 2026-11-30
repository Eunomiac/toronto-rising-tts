import { describe, expect, it } from "vitest";
import {
  emptyProjectDraft,
  libraryRowNeedsPlayerAction,
  projectLabel,
  r20Complete,
  waitingOnPlayer,
  type LibrarySession,
} from "./sessions";
import { emptyChronicleView } from "./chronicleSnapshot";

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
    draft: emptyProjectDraft("Secure the haven"),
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
    expect(waitingOnPlayer({ mode: "stop", ended: true })).toBe(false);
    expect(waitingOnPlayer(null)).toBe(false);
  });

  it("does not flash on project goal stage", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("goal"))).toBe(false);
  });

  it("flashes after Open Roll (open stage)", () => {
    expect(libraryRowNeedsPlayerAction(projectRow("open"))).toBe(true);
  });
});

describe("project labels and R20", () => {
  it("shows goal until title exists", () => {
    expect(projectLabel(projectRow("goal"))).toBe("Secure the haven");
    expect(projectLabel(projectRow("goal", {
      draft: { ...emptyProjectDraft("Secure the haven"), title: "Haven Watch" },
    }))).toBe("Haven Watch");
  });

  it("locks Open Roll until R20 fields are complete", () => {
    const draft = emptyProjectDraft("goal");
    expect(r20Complete(draft)).toBe(false);
    expect(r20Complete({
      ...draft,
      title: "Haven",
      increment: "week",
      scope: 3,
      startDate: { year: 2026, month: 11, day: 30 },
      launchSkill: "awareness",
      launchAdvantage: "",
      difficulty: 5,
      contributors: 1,
    })).toBe(true);
  });

  it("empty chronicle snapshot leaves skill lists empty", () => {
    const empty = emptyChronicleView();
    expect(Object.keys(empty.pcs)).toEqual([]);
    expect(empty.sources).toEqual([]);
  });
});
