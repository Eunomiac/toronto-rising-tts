import { describe, expect, it } from "vitest";
import { pcCommandOverlay, scenesCommandOverlay } from "./overlayReduce.js";
import type { SeatSnapshot } from "../pcSheet/types.js";

const seat = (overrides: Partial<SeatSnapshot> = {}): SeatSnapshot =>
  ({
    color: "Pink",
    playerId: "pid-1",
    charKey: "pc1",
    charName: "Test",
    playerName: "Player",
    clan: "",
    bloodline: "",
    titles: [],
    generation: "",
    birthPlace: "",
    birthYear: 0,
    embracePlace: "",
    embraceYear: 0,
    convictions: [],
    desire: "",
    ambition: "",
    absentFromSession: false,
    connected: true,
    deferAutoSeat: false,
    deferConnect: false,
    attributes: {},
    skills: {},
    specialties: [],
    health: { base: 4, temp: 0, disabled: 0, superficial: 0, aggravated: 0, stains: 0 },
    willpower: { base: 3, temp: 0, disabled: 0, superficial: 0, aggravated: 0, stains: 0 },
    humanity: { base: 7, temp: 0, disabled: 0, superficial: 0, aggravated: 0, stains: 0 },
    bloodPotency: { base: 1, temp: 0, disabled: 0 },
    playerData: {},
    hunger: 2,
    hungerMax: 5,
    resolvedStatChanges: {},
    badges: {},
    bloodSurge: 0,
    mending: 0,
    discBonus: 0,
    discReroll: 0,
    baneSeverity: 0,
    healthMax: 4,
    willpowerMax: 3,
    humanityMax: 7,
    torpor: false,
    hudFrenzy: false,
    hudBlindfold: false,
    projectStakes: {},
    relationships: [],
    ...overrides
  }) as SeatSnapshot;

describe("overlayReduce", () => {
  it("writes hunger into playerData.stats for FULL merge", () => {
    expect(pcCommandOverlay({ op: "hunger", color: "Pink", delta: 1 }, seat({ hunger: 3 }))).toEqual({
      playerData: { "pid-1": { stats: { hunger: 3 } } }
    });
  });

  it("writes session name and location into gameState", () => {
    expect(scenesCommandOverlay({ op: "sessionName", name: "Session 12" })).toEqual({ sessionName: "Session 12" });
    expect(scenesCommandOverlay({ op: "location", districtKey: "d1", siteKey: "s1" })).toEqual({
      sessionScene: { districtKey: "d1", siteKey: "s1" }
    });
  });
});
