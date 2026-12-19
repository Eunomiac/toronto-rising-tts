import { describe, expect, it } from "vitest";
import type { CompanionCollectPayload } from "../shared/projectCollect.js";
import { mirrorRevisionKey, mirrorsNeedingWrite, parseMirrorIndex } from "./projectMirrorRevision.js";

const upsert = (sessionId: string, revision: string): CompanionCollectPayload => ({
  action: "upsert",
  sessionId,
  charKey: "fomorach",
  label: sessionId,
  revision,
  displaySources: ["fomorach"],
  fields: {
    owner: "fomorach",
    goal: sessionId,
    scope: 3,
    increment: "daily",
    incrementNum: 2,
    startDate: { year: 2026, month: 9, day: 24 },
    launchRollSkill: "investigation",
    launchRollAdvantage: "",
    launchRollDifficulty: 5,
    numContributors: 1,
    projectDieMod: 0,
    launchRollResult: "win",
    launchRollMargin: 0,
  },
  stakeRows: [],
  warnings: [],
});

describe("project mirror reconcile", () => {
  it("fingerprints revisions stably and leaves empty revisions empty", () => {
    expect(mirrorRevisionKey("rev-a")).toBe(mirrorRevisionKey("rev-a"));
    expect(mirrorRevisionKey("rev-a")).not.toBe(mirrorRevisionKey("rev-b"));
    expect(mirrorRevisionKey("rev-a")).toHaveLength(16);
    expect(mirrorRevisionKey("")).toBe("");
  });

  it("parses the TTS index, including an empty Lua table encoded as {}", () => {
    const index = parseMirrorIndex(JSON.stringify({
      ok: true,
      rows: [
        { companionSessionId: "a", mirrorRevision: "k1" },
        { companionSessionId: "b", mirrorRevision: "" },
      ],
    }));
    expect([...index]).toEqual([["a", "k1"], ["b", ""]]);
    expect(parseMirrorIndex('{"ok":true,"rows":{}}').size).toBe(0);
    expect(() => parseMirrorIndex('{"ok":false,"error":"Game is loading"}')).toThrow("Game is loading");
  });

  it("re-sends stale and unfingerprinted rows, skips matching rows", () => {
    const index = new Map([
      ["current", mirrorRevisionKey("rev-current")],
      ["stale", mirrorRevisionKey("rev-old")],
      ["legacy", ""],
    ]);
    const intents = [upsert("current", "rev-current"), upsert("stale", "rev-new"), upsert("legacy", "rev-x")];
    expect(mirrorsNeedingWrite(intents, index, new Set()).map((p) => p.sessionId)).toEqual(["stale", "legacy"]);
  });

  it("re-creates a missing row only when the save already Broadcast that Project", () => {
    const intents = [upsert("revealed", "rev-1"), upsert("not-yet", "rev-2")];
    expect(mirrorsNeedingWrite(intents, new Map(), new Set(["revealed"])).map((p) => p.sessionId))
      .toEqual(["revealed"]);
  });

  it("removes rows Companion has retired only while TTS still holds them", () => {
    const remove = (sessionId: string): CompanionCollectPayload => ({
      action: "remove",
      sessionId,
      revision: `remove:${sessionId}:1`,
    });
    const index = new Map([["still-there", "k"]]);
    expect(mirrorsNeedingWrite([remove("still-there"), remove("gone")], index, new Set()).map((p) => p.sessionId))
      .toEqual(["still-there"]);
  });
});
