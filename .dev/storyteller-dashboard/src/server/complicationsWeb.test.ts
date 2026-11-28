import { describe, expect, it } from "vitest";
import { mergeFinished, type FinishedDeckSession } from "./complicationsWeb.js";

const finished = (sessionId: string): FinishedDeckSession => ({
  sessionId,
  roomId: sessionId,
  charKey: "aishe",
  subject: { color: "Red", rollId: "r1", playerLabel: "Aishe", margin: -1 },
  finalTotal: 2,
});

describe("finished deck notices", () => {
  it("keeps a game found at startup and adds one that ends while the dashboard is open", () => {
    const started = mergeFinished([], [finished("a")]);
    const live = mergeFinished(started, [finished("b")]);
    expect(live.map((row) => row.sessionId)).toEqual(["a", "b"]);
  });

  it("does not duplicate a game the check finds again", () => {
    const once = mergeFinished([finished("a")], [finished("a")]);
    expect(once).toHaveLength(1);
  });
});
