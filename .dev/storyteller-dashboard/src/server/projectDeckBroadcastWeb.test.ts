import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./ttsEvents.js", () => {
  const listeners = new Set<(event: { topic: string; data?: unknown }) => void>();
  return {
    ttsEventHub: {
      addListener(listener: (event: { topic: string; data?: unknown }) => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      /** Test helper */
      _emit(event: { topic: string; data?: unknown }) {
        for (const listener of listeners) listener(event);
      },
      _listeners: listeners,
    },
  };
});

describe("projectDeckBroadcastWeb passive cache", () => {
  afterEach(async () => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it("filters dismissed rows from a passive projectLaunchBroadcasts push without executeLua", async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: {
        _emit: (event: { topic: string; data?: unknown }) => void;
      };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    mod.noteBroadcastApplied("sess-1", "room-1");

    ttsEventHub._emit({
      topic: "projectLaunchBroadcasts",
      data: {
        broadcasts: {
          "sess-1": { roomId: "room-1", effectsApplied: true, dismissed: true },
          "sess-2": { effectsApplied: false, dismissed: false },
        },
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [
            {
              sessionId: "sess-1",
              roomId: "room-1",
              color: "Pink",
              rollId: "r1",
              settlement: "launched",
              queue: [],
            },
            {
              sessionId: "sess-2",
              roomId: "room-2",
              color: "Red",
              rollId: "r2",
              settlement: "collapsed",
              queue: [],
            },
          ],
        }),
      })),
    );
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "secret";

    const pending = await mod.fetchPendingProjectDeckBroadcasts();
    expect(pending.map((row) => row.sessionId)).toEqual(["sess-2"]);
  });

  it("clears the cache on reload", async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: {
        _emit: (event: { topic: string; data?: unknown }) => void;
      };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    mod.noteBroadcastDismissed("sess-1");
    ttsEventHub._emit({ topic: "reload" });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [
            {
              sessionId: "sess-1",
              roomId: "room-1",
              color: "Pink",
              rollId: "r1",
              settlement: "launched",
              queue: [],
            },
          ],
        }),
      })),
    );
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "secret";

    const pending = await mod.fetchPendingProjectDeckBroadcasts();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.sessionId).toBe("sess-1");
  });
});
