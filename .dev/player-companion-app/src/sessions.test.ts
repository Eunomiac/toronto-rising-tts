import { describe, expect, it } from "vitest";
import { waitingOnPlayer } from "./sessions";

describe("library token", () => {
  it("flashes only when this character can flip a card", () => {
    expect(waitingOnPlayer({ mode: "stop", ended: false })).toBe(true);
    expect(waitingOnPlayer({ mode: "confirm", ended: false })).toBe(false);
    expect(waitingOnPlayer({ mode: "stop", ended: true })).toBe(false);
    expect(waitingOnPlayer(null)).toBe(false);
  });
});
