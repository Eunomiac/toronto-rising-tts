import { describe, expect, it } from "vitest";
import { mergeOverlayIntoSave, parseLuaScriptState } from "./ttsOfflineStore.js";

describe("ttsOfflineStore save merge", () => {
  it("parses empty LuaScriptState as {}", () => {
    expect(parseLuaScriptState({ LuaScriptState: "" })).toEqual({});
    expect(parseLuaScriptState({})).toEqual({});
  });

  it("merges overlay into Global LuaScriptState only", () => {
    const save = {
      LuaScriptState: JSON.stringify({ sessionName: "Old", playerData: { p1: { stats: { hunger: 1 } } } }),
      ObjectStates: [{ GUID: "abc" }]
    };
    const next = mergeOverlayIntoSave(save, {
      sessionName: "New",
      playerData: { p1: { stats: { hunger: 4 } } }
    });
    expect(next.ObjectStates).toEqual([{ GUID: "abc" }]);
    expect(JSON.parse(String(next.LuaScriptState))).toEqual({
      sessionName: "New",
      playerData: { p1: { stats: { hunger: 4 } } }
    });
  });

  it("no-ops when overlay is empty", () => {
    const save = { LuaScriptState: "{\"a\":1}" };
    expect(mergeOverlayIntoSave(save, {})).toBe(save);
  });
});
