import { describe, expect, it } from "vitest";
import {
  dismissStageReminder,
  isInNight,
  nightKey,
  readStageReminderStore,
  visibleStageReminders,
  writeStageReminderStore,
  type StageReminderStore
} from "./stageReminders.js";

const at = (y: number, m: number, d: number, h: number, min = 0): Date => new Date(y, m - 1, d, h, min);

const emptyStore = (): StageReminderStore => ({
  intermission: { recorder: true, scenesPreloaded: true, sessionTitle: true },
  awakeningDismissedNights: {},
  desiresDismissedSessions: {},
  onboardingDismissedSessions: {},
  endBySession: {}
});

describe("nightKey / isInNight", () => {
  it("keys a night by dusk stamp", () => {
    expect(nightKey(at(2026, 11, 14, 19, 2))).toBe("2026-11-14T19:02");
  });

  it("treats dusk→dawn as one night across midnight", () => {
    const dusk = at(2026, 11, 14, 19, 0);
    const dawn = at(2026, 11, 15, 7, 0);
    expect(isInNight(at(2026, 11, 14, 21, 0), dusk, dawn)).toBe(true);
    expect(isInNight(at(2026, 11, 15, 1, 30), dusk, dawn)).toBe(true);
    expect(isInNight(at(2026, 11, 15, 6, 59), dusk, dawn)).toBe(true);
    expect(isInNight(at(2026, 11, 15, 7, 0), dusk, dawn)).toBe(false);
    expect(isInNight(at(2026, 11, 14, 12, 0), dusk, dawn)).toBe(false);
  });
});

describe("visibleStageReminders", () => {
  const dusk = at(2026, 11, 14, 19, 0);
  const dawn = at(2026, 11, 15, 7, 0);

  it("shows Intermission recorder and session title until dismissed or filled, and not the preload reminder", () => {
    const store = emptyStore();
    expect(visibleStageReminders({ phase: "Intermission", sessionName: "" }, store).map((r) => r.id)).toEqual([
      "recorder",
      "sessionTitle"
    ]);
    const after = dismissStageReminder(store, "recorder", { phase: "Intermission" });
    expect(visibleStageReminders({ phase: "Intermission", sessionName: "" }, after).map((r) => r.id)).toEqual([
      "sessionTitle"
    ]);
    expect(visibleStageReminders({ phase: "Intermission", sessionName: "The Wake" }, after).map((r) => r.id)).toEqual([]);
    const opening = { phase: "Intermission" as const, sessionName: "The Wake", sessionNum: 4 };
    expect(visibleStageReminders(opening, after).map((r) => r.id)).toEqual(["onboarding"]);
    const done = dismissStageReminder(after, "onboarding", opening);
    expect(visibleStageReminders(opening, done).map((r) => r.id)).toEqual([]);
    expect(visibleStageReminders({ ...opening, sessionNum: 5 }, done).map((r) => r.id)).toEqual(["onboarding"]);
  });

  it("shows the Desire reminder on End, not on opening Play downtime", () => {
    const store = emptyStore();
    const opening = { phase: "Play" as const, subPhase: "Downtime", sessionStartDowntime: true, sessionNum: 4 };
    expect(visibleStageReminders(opening, store).map((r) => r.id)).toEqual([]);
    const end = { phase: "End" as const, sessionNum: 4 };
    expect(visibleStageReminders(end, store).map((r) => r.id)).toEqual([
      "setDesires",
      "darkBetween",
      "blackCaesar",
    ]);
    const both = dismissStageReminder(store, "setDesires", end);
    expect(visibleStageReminders(end, both).map((r) => r.id)).toEqual(["darkBetween", "blackCaesar"]);
    expect(visibleStageReminders({ ...end, sessionNum: 5 }, both).map((r) => r.id)).toContain("setDesires");
  });

  it("shows awakening on Downtime inside the night", () => {
    const ids = visibleStageReminders(
      { phase: "Play", subPhase: "Downtime", now: at(2026, 11, 14, 22, 0), dusk, dawn },
      emptyStore()
    ).map((r) => r.id);
    expect(ids).toEqual(["awakening"]);
  });

  it("hides awakening in daylight", () => {
    const ids = visibleStageReminders(
      { phase: "Play", subPhase: "Downtime", now: at(2026, 11, 15, 12, 0), dusk, dawn },
      emptyStore()
    );
    expect(ids).toEqual([]);
  });

  it("suppresses awakening after dismiss for the same night, even on a later Downtime", () => {
    const ctx = { phase: "Play" as const, subPhase: "Downtime", now: at(2026, 11, 15, 2, 0), dusk, dawn };
    const dismissed = dismissStageReminder(emptyStore(), "awakening", ctx);
    expect(visibleStageReminders(ctx, dismissed)).toEqual([]);
    expect(
      visibleStageReminders(
        { ...ctx, now: at(2026, 11, 15, 5, 0) },
        dismissed
      )
    ).toEqual([]);
  });

  it("re-arms awakening when dusk advances to a new night", () => {
    const firstNight = { phase: "Play" as const, subPhase: "Downtime", now: at(2026, 11, 14, 22, 0), dusk, dawn };
    const dismissed = dismissStageReminder(emptyStore(), "awakening", firstNight);
    const nextDusk = at(2026, 11, 15, 19, 0);
    const nextDawn = at(2026, 11, 16, 7, 0);
    const ids = visibleStageReminders(
      { phase: "Play", subPhase: "Downtime", now: at(2026, 11, 15, 21, 0), dusk: nextDusk, dawn: nextDawn },
      dismissed
    ).map((r) => r.id);
    expect(ids).toEqual(["awakening"]);
  });

  it("shows End reminders once per sessionNum and dismisses independently", () => {
    const ctx = { phase: "End" as const, sessionNum: 12 };
    const store = emptyStore();
    expect(visibleStageReminders(ctx, store).map((r) => r.id)).toEqual([
      "setDesires",
      "darkBetween",
      "blackCaesar",
    ]);
    const afterDesires = dismissStageReminder(store, "setDesires", ctx);
    expect(visibleStageReminders(ctx, afterDesires).map((r) => r.id)).toEqual([
      "darkBetween",
      "blackCaesar",
    ]);
    const afterOne = dismissStageReminder(afterDesires, "darkBetween", ctx);
    expect(visibleStageReminders(ctx, afterOne).map((r) => r.id)).toEqual(["blackCaesar"]);
    expect(visibleStageReminders({ phase: "End", sessionNum: 13 }, afterOne).map((r) => r.id)).toEqual([
      "setDesires",
      "darkBetween",
      "blackCaesar",
    ]);
  });

  it("shows Save the game on the Intermission after End, not the opening reminders", () => {
    const closing = { phase: "Intermission" as const, sessionName: "The Wake", sessionNum: 5, closingIntermission: true };
    expect(visibleStageReminders(closing, emptyStore()).map((row) => row.id)).toEqual(["saveGame"]);
    const dismissed = dismissStageReminder(emptyStore(), "saveGame", closing);
    expect(visibleStageReminders(closing, dismissed)).toEqual([]);
    expect(visibleStageReminders({ phase: "Intermission", sessionName: "", sessionNum: 5 }, dismissed).map((row) => row.id)).toEqual([
      "recorder",
      "sessionTitle",
      "onboarding"
    ]);
  });

  it("omits End reminders without a sessionNum", () => {
    expect(visibleStageReminders({ phase: "End" }, emptyStore())).toEqual([]);
  });

  it("offers a Remorse reminder for each player with Stains, and a click clears only that player", () => {
    const ctx = {
      phase: "End" as const,
      sessionNum: 4,
      stained: [
        { color: "Pink", name: "Aishe Tache" },
        { color: "Red", name: "Lord Lucien" }
      ]
    };
    expect(visibleStageReminders(ctx, emptyStore()).map((row) => row.text)).toEqual([
      "Tell the players to set their Desires.",
      "Ask Aishe for her 'Dark Between the Stars' question.",
      "Confirm Black Caesar has performed his nightly scourging.",
      "Click to initiate Aishe Tache's Remorse Roll",
      "Click to initiate Lord Lucien's Remorse Roll",
    ]);
    const after = dismissStageReminder(emptyStore(), "remorse:Pink", ctx);
    expect(visibleStageReminders(ctx, after).map((row) => row.id)).toEqual([
      "setDesires",
      "darkBetween",
      "blackCaesar",
      "remorse:Red",
    ]);
    expect(visibleStageReminders({ ...ctx, sessionNum: 5 }, after).map((row) => row.id)).toContain("remorse:Pink");
  });
});

describe("sessionStorage round-trip", () => {
  it("persists dismissals and migrates the legacy Intermission key", () => {
    const memory: Record<string, string> = {};
    const storage = {
      getItem: (key: string) => memory[key] ?? null,
      setItem: (key: string, value: string) => {
        memory[key] = value;
      },
      removeItem: (key: string) => {
        delete memory[key];
      },
      clear: () => {
        for (const key of Object.keys(memory)) {
          delete memory[key];
        }
      },
      key: () => null,
      length: 0
    } as Storage;

    storage.setItem(
      "tr.dashboard.intermissionRemindersDismissed",
      JSON.stringify({ recorder: false, scenesPreloaded: true })
    );
    const migrated = readStageReminderStore(storage);
    expect(migrated.intermission.recorder).toBe(false);
    expect(migrated.intermission.scenesPreloaded).toBe(true);

    const next = dismissStageReminder(migrated, "scenesPreloaded", { phase: "Intermission" });
    writeStageReminderStore(next, storage);
    expect(readStageReminderStore(storage).intermission).toEqual({
      recorder: false,
      scenesPreloaded: false,
      sessionTitle: true
    });
  });
});
