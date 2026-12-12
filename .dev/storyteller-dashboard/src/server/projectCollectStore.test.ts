import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createProjectCollectStore } from "./projectCollectStore.js";
import type { CompanionCollectPayload } from "../shared/projectCollect.js";

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const payload = (sessionId = "launch-1"): CompanionCollectPayload => ({
  action: "upsert",
  sessionId,
  charKey: "aishe",
  label: "Spy Ring",
  revision: "rev-1",
  displaySources: ["aishe"],
  fields: {
    owner: "aishe",
    goal: "Spy Ring",
    scope: 1,
    increment: "daily",
    startDate: { year: 2026, month: 1, day: 1 },
    launchRollSkill: "Politics",
    launchRollAdvantage: "Resources",
    launchRollDifficulty: 3,
    numContributors: 1,
    projectDieMod: 0,
    launchRollResult: "win",
    launchRollMargin: 1,
  },
  stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 1 }],
  warnings: [],
});

describe("projectCollectStore", () => {
  it("upserts, marks acked, and removes entries", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "project-collect-"));
    dirs.push(dir);
    const store = createProjectCollectStore(dir);
    const entry = await store.upsert(payload(), false);
    expect(entry.companionAcked).toBe(false);
    expect((await store.read()).entries).toHaveLength(1);
    await store.markAcked("launch-1");
    expect((await store.read()).entries[0]?.companionAcked).toBe(true);
    await store.remove("launch-1");
    expect((await store.read()).entries).toEqual([]);
  });
});
