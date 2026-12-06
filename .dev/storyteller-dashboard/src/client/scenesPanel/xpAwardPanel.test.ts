import { describe, expect, it } from "vitest";
import { colorsAwarded, feedbackPcs } from "./xpAwardPanel";

describe("feedbackPcs", () => {
  it("lists every sheet PC, including one who is not on a chair", () => {
    const chairs = [{ slot: 1, kind: "pc" as const, color: "Pink" as const, name: "Aishe Tache" }];
    const sheets = [
      { color: "Brown" as const, charName: "Fomorach" },
      { color: "Red" as const, charName: "Lord Lucien" },
      { color: "Pink" as const, charName: "Aishe Tache" }
    ];
    expect(feedbackPcs(chairs, sheets).map((seat) => seat.name)).toEqual(["Fomorach", "Lord Lucien", "Aishe Tache"]);
  });

  it("uses the chairs until the sheet has loaded", () => {
    const chairs = [{ slot: 1, kind: "pc" as const, color: "Pink" as const, name: "Aishe Tache" }];
    expect(feedbackPcs(chairs, undefined).map((seat) => seat.color)).toEqual(["Pink"]);
  });
});

describe("colorsAwarded", () => {
  it("lights a seat from the latest Experience Log line or from a click this visit", () => {
    const seats = [
      { color: "Pink" as const, lastXpEntry: { kind: "gain" as const, amount: 1, description: "Provided Feedback" } },
      { color: "Red" as const, lastXpEntry: { kind: "gain" as const, amount: 1, description: "Session Attendance" } }
    ];
    expect([...colorsAwarded(seats, "Provided Feedback", new Set())]).toEqual(["Pink"]);
    expect([...colorsAwarded(seats, "Promoted Team Play", new Set(["Promoted Team Play|Orange"]))]).toEqual(["Orange"]);
  });
});
