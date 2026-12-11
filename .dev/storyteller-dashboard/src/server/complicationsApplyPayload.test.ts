import { describe, expect, it } from "vitest";
import { buildComplicationsApplyPayload } from "./complicationsApplyPayload.js";

describe("buildComplicationsApplyPayload", () => {
  it("keeps the effect queue for Lua and strips private postGame notices", () => {
    const { payload, notices } = buildComplicationsApplyPayload({
      target: {
        color: "Pink",
        rollId: "roll-1",
        rollType: "standard",
        playerLabel: "Aishe",
        margin: -2,
      },
      finalTotal: 3,
      adjustedMargin: 1,
      queue: [
        {
          id: "fx-1",
          helper: "queueConditions",
          effectData: { condition: "A Matter of Pride" },
          postGame: { notice: "ST only note" },
        },
      ],
    }, "room-9");

    expect(notices).toEqual(["ST only note"]);
    expect(payload).toMatchObject({
      color: "Pink",
      rollId: "roll-1",
      finalTotal: 3,
      appliedDelta: 3,
      roomId: "room-9",
      effectsOnly: false,
    });
    expect(payload.queue).toEqual([{
      id: "fx-1",
      helper: "queueConditions",
      effectData: { condition: "A Matter of Pride" },
    }]);
  });

  it("skips notices for launch-embedded effectsOnly applies", () => {
    const { payload, notices } = buildComplicationsApplyPayload({
      target: {
        color: "Pink",
        rollId: "launch-1",
        rollType: "launch",
        playerLabel: "Aishe",
        margin: -1,
      },
      finalTotal: 0,
      adjustedMargin: -1,
      effectsOnly: true,
      queue: [{
        id: "fx-2",
        helper: "queueConditions",
        effectData: { condition: "Ennui" },
        postGame: { notice: "hidden" },
      }],
    }, "room-embed");

    expect(notices).toEqual([]);
    expect(payload.effectsOnly).toBe(true);
    expect(payload.queue).toHaveLength(1);
  });
});
