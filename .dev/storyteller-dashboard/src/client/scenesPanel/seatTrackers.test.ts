import { describe, expect, it } from "vitest";
import { seatTrackerOpen } from "./seatTrackers";

describe("seatTrackerOpen", () => {
  it("opens PC trackers for a normal PC seat", () => {
    expect(seatTrackerOpen({
      slot: 1,
      kind: "pc",
      color: "Pink",
      characterKey: "aishe",
      name: "Aishe Tache",
    })).toEqual({ kind: "pc" });
  });

  it("opens NPC trackers when a PC is playing an NPC", () => {
    expect(seatTrackerOpen({
      slot: 2,
      kind: "pc",
      color: "Orange",
      characterKey: "victorVex",
      name: "Victor Vex",
      playedBy: "Rashid Abdulrahman",
      pcKey: "rashid",
    })).toEqual({
      kind: "npc",
      characterKey: "victorVex",
      name: "Victor Vex",
    });
  });

  it("opens NPC trackers for a seated NPC", () => {
    expect(seatTrackerOpen({
      slot: 6,
      kind: "npc",
      characterKey: "drake",
      name: "Drake",
      seatKey: "NPC1",
    })).toEqual({ kind: "npc", characterKey: "drake", name: "Drake" });
  });

  it("opens nothing on an empty chair", () => {
    expect(seatTrackerOpen({ slot: 3, kind: "empty" })).toBeNull();
  });
});
