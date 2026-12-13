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

vi.mock("./ttsExecuteLua.js", () => ({
  dashboardTtsBridge: {
    getBridgeStatus: vi.fn(async () => ({ usable: false })),
    executeLua: vi.fn(async () => ({ timedOut: false })),
  },
}));

describe("projectDeckBroadcastWeb passive cache", () => {
  afterEach(async () => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it("filters dismissed and effectsApplied rows from Broadcast list; keeps active overlay", async () => {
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
          "sess-showing": { roomId: "room-s", effectsApplied: true, dismissed: false },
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
              label: "Done Project",
              playerLabel: "A",
            },
            {
              sessionId: "sess-showing",
              roomId: "room-s",
              color: "Blue",
              rollId: "rs",
              settlement: "launched",
              queue: [],
              label: "Showing Project",
              playerLabel: "B",
              charKey: "pc_b",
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
    expect(pending.sessions.map((row) => row.sessionId)).toEqual(["sess-2"]);
    expect(pending.activeOverlays.map((row) => row.sessionId)).toEqual(["sess-showing"]);
    expect(pending.activeOverlays[0]?.label).toBe("Showing Project");
  });

  it("still lists Companion-acked rows when TTS save has no Broadcast record (older File→Load)", async () => {
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [
            {
              sessionId: "acked",
              roomId: "room-a",
              color: "Pink",
              rollId: "ra",
              settlement: "launched",
              queue: [],
              companionAcked: true,
            },
            {
              sessionId: "fresh",
              roomId: "room-f",
              color: "Red",
              rollId: "rf",
              settlement: "launched",
              queue: [],
              companionAcked: false,
            },
          ],
        }),
      })),
    );
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "secret";

    const pending = await mod.fetchPendingProjectDeckBroadcasts();
    expect(pending.sessions.map((row) => row.sessionId)).toEqual(["acked", "fresh"]);
    expect(pending.activeOverlays).toEqual([]);
  });

  it("clears the cache on reload so Broadcast can show again until hydrate", async () => {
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
    expect(pending.sessions).toHaveLength(1);
    expect(pending.sessions[0]?.sessionId).toBe("sess-1");
  });

  it("hydrates once from TTS statusOnly when the bridge is usable", async () => {
    const { dashboardTtsBridge } = await import("./ttsExecuteLua.js") as {
      dashboardTtsBridge: {
        getBridgeStatus: ReturnType<typeof vi.fn>;
        executeLua: ReturnType<typeof vi.fn>;
      };
    };
    dashboardTtsBridge.getBridgeStatus.mockResolvedValue({ usable: true });
    dashboardTtsBridge.executeLua.mockResolvedValue({
      timedOut: false,
      returnValue: {
        ok: true,
        broadcasts: {
          "already": { roomId: "r", effectsApplied: true, dismissed: true },
        },
      },
    });

    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [
            {
              sessionId: "already",
              roomId: "r",
              color: "Pink",
              rollId: "r1",
              settlement: "launched",
              queue: [],
            },
            {
              sessionId: "fresh",
              roomId: "r2",
              color: "Red",
              rollId: "r2",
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
    expect(dashboardTtsBridge.executeLua).toHaveBeenCalledTimes(1);
    expect(pending.sessions.map((row) => row.sessionId)).toEqual(["fresh"]);

    // Second fetch must not re-hydrate.
    await mod.fetchPendingProjectDeckBroadcasts();
    expect(dashboardTtsBridge.executeLua).toHaveBeenCalledTimes(1);
  });
});
