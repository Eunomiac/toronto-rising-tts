import { describe, expect, it, vi } from "vitest";

vi.mock("../ttsBridge.js", () => ({
  executeLua: vi.fn(),
  luaJsonArg: (value: unknown) => JSON.stringify(value),
}));

vi.mock("../ttsOffline/api.js", () => ({
  persistProjectsSnapshot: vi.fn(async () => undefined),
  fetchTtsSnapshots: vi.fn(async () => ({})),
}));

vi.mock("../ttsOffline/store.js", () => ({
  queueDataOp: vi.fn(),
  shouldQueueDataEdits: () => false,
}));

const raw = {
  ok: true,
  presentDayText: "Jun. 3, 2027",
  presentDay: { year: 2027, month: 6, day: 3 },
  sources: [{ key: "coterie", label: "Coterie" }],
  advantages: { coterie: [] },
  order: { coterie: [] },
  increments: [],
  projects: [],
};

describe("projectsSnapshotFromPush", () => {
  it("reads a Projects snapshot already on the push", async () => {
    const { projectsSnapshotFromPush, readProjectsSnapshotFromPush } = await import("./projectsBridge.js");
    expect(projectsSnapshotFromPush(raw)?.ok).toBe(true);
    expect(projectsSnapshotFromPush(undefined)).toBeNull();
    expect(projectsSnapshotFromPush({ topic: "projects" })).toBeNull();
    await expect(readProjectsSnapshotFromPush(raw)).resolves.toMatchObject({ ok: true, presentDayText: "Jun. 3, 2027" });
  });
});
