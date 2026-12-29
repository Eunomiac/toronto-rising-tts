import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./ttsEvents.js", () => {
  const listeners = new Set<(event: { topic: string; data?: unknown }) => void>();
  const latest: { topic: string; data?: unknown }[] = [];
  const emit = (event: { topic: string; data?: unknown }) => {
    latest.push(event);
    for (const listener of listeners) listener(event);
  };
  return {
    ttsEventHub: {
      addListener(listener: (event: { topic: string; data?: unknown }) => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      cached() {
        return latest;
      },
      publish(event: { topic: string; data?: unknown }) {
        emit(event);
      },
      /** Test helper */
      _emit: emit,
      _clear() {
        latest.length = 0;
        listeners.clear();
      },
      _listeners: listeners,
    },
  };
});

describe("projectDeckBroadcastWeb passive cache", () => {
  afterEach(async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: { _clear: () => void };
    };
    ttsEventHub._clear();
    const { resetBroadcastFadeGateForTests } = await import("./broadcastFadeGate.js");
    resetBroadcastFadeGateForTests();
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it("keeps dismissed and broadcasting cards on the strip; Broadcast candidates stay ready-only", async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: {
        _emit: (event: { topic: string; data?: unknown }) => void;
      };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    mod.noteBroadcastApplied("sess-1", "room-1");
    expect(mod.listEffectsAppliedSessionIds()).toEqual([]);
    expect(mod.launchBroadcastPhase(mod.broadcastSaveRecord("sess-1"))).toBe("broadcasting");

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
    expect(pending.cards.map((row) => [row.sessionId, row.phase])).toEqual([
      ["sess-1", "dismissed"],
      ["sess-showing", "broadcasting"],
      ["sess-2", "ready"],
    ]);
  });

  it("leaves NPC project launches off the Broadcast list", async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: { _emit: (event: { topic: string; data?: unknown }) => void };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    ttsEventHub._emit({ topic: "projectLaunchBroadcasts", data: { broadcasts: {} } });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [
            {
              sessionId: "pc-launch",
              roomId: "room-pc",
              color: "Orange",
              rollId: "rpc",
              settlement: "launched",
              queue: [],
              charKey: "rashid",
              label: "PC Project",
            },
            {
              sessionId: "npc-launch",
              roomId: "room-npc",
              color: "Black",
              rollId: "rnpc",
              settlement: "launched",
              queue: [],
              charKey: "npc",
              label: "Sabbat PR Coup",
            },
          ],
          events: [
            {
              sessionId: "npc-done",
              cardId: "npc-done:completed",
              kind: "completed",
              roomId: "npc-done:completed",
              color: "Black",
              rollId: "npc-done:completed",
              charKey: "npc",
              label: "The Letter",
            },
          ],
        }),
      })),
    );
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "secret";

    const pending = await mod.fetchPendingProjectDeckBroadcasts();
    expect(pending.sessions.map((row) => row.sessionId)).toEqual(["pc-launch"]);
    expect(pending.cards.map((row) => row.sessionId)).toEqual(["pc-launch"]);
    expect(await mod.pendingBroadcastForApply("npc-launch")).toBeUndefined();
  });

  it("still lists Companion-acked rows when TTS save has no Broadcast record (older File→Load)", async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: { _emit: (event: { topic: string; data?: unknown }) => void };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    // Empty map = synced from TTS with nothing applied (do not hide on companionAcked alone).
    ttsEventHub._emit({ topic: "projectLaunchBroadcasts", data: { broadcasts: {} } });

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

  it("clears the cache on reload so Broadcast can show again until a passive push", async () => {
    const executeLua = vi.fn(async () => ({
      prints: [],
      timedOut: false,
      returnValue: JSON.stringify({ ok: true, broadcasts: {} }),
    }));
    vi.doMock("./ttsExecuteLua.js", () => ({
      dashboardTtsBridge: {
        getBridgeStatus: vi.fn(async () => ({ usable: true })),
        executeLua,
      },
    }));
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

  it("does not call executeLua while listing after the Broadcast map is already synced", async () => {
    const executeLua = vi.fn();
    vi.doMock("./ttsExecuteLua.js", () => ({
      dashboardTtsBridge: {
        getBridgeStatus: vi.fn(async () => ({ usable: true })),
        executeLua,
      },
    }));

    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: { _emit: (event: { topic: string; data?: unknown }) => void };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    ttsEventHub._emit({
      topic: "projectLaunchBroadcasts",
      data: { broadcasts: {} },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [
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

    await mod.fetchPendingProjectDeckBroadcasts();
    await mod.fetchPendingProjectDeckBroadcasts();
    expect(executeLua).not.toHaveBeenCalled();
  });

  it("hydrates once via statusOnly when listing before any Broadcast push", async () => {
    const executeLua = vi.fn(async () => ({
      prints: [],
      timedOut: false,
      returnValue: JSON.stringify({
        ok: true,
        broadcasts: {
          done: { effectsApplied: true, dismissed: true },
        },
      }),
    }));
    vi.doMock("./ttsExecuteLua.js", () => ({
      dashboardTtsBridge: {
        getBridgeStatus: vi.fn(async () => ({ usable: true })),
        executeLua,
      },
    }));

    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [
            {
              sessionId: "done",
              roomId: "r1",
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

    const first = await mod.fetchPendingProjectDeckBroadcasts();
    const second = await mod.fetchPendingProjectDeckBroadcasts();
    expect(executeLua).toHaveBeenCalledTimes(1);
    expect(first.sessions.map((row) => row.sessionId)).toEqual(["fresh"]);
    expect(second.sessions.map((row) => row.sessionId)).toEqual(["fresh"]);
  });

  it("connect resync reads statusOnly and publishes projectLaunchBroadcasts", async () => {
    const executeLua = vi.fn(async () => ({
      prints: [],
      timedOut: false,
      returnValue: JSON.stringify({
        ok: true,
        broadcasts: {
          "sess-1": { roomId: "room-1", effectsApplied: true, dismissed: true },
        },
      }),
    }));
    vi.doMock("./ttsExecuteLua.js", () => ({
      dashboardTtsBridge: {
        executeLua,
      },
    }));

    const mod = await import("./projectDeckBroadcastWeb.js");
    await mod.requestProjectLaunchBroadcastResync();
    expect(executeLua).toHaveBeenCalledTimes(1);
    expect(String(executeLua.mock.calls[0]?.[0])).toContain("statusOnly");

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
    expect(pending.sessions).toEqual([]);
  });

  it("reuses the last listed Companion row for Broadcast instead of fetching again", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        sessions: [
          {
            sessionId: "listed",
            roomId: "room-listed",
            color: "Red",
            rollId: "r-listed",
            settlement: "launched",
            queue: [],
            sheetSync: { sessionId: "listed", revision: "rev-listed", fields: { owner: "lucien" } },
          },
        ],
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "secret";

    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: { _emit: (event: { topic: string; data?: unknown }) => void };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    ttsEventHub._emit({
      topic: "projectLaunchBroadcasts",
      data: { broadcasts: {} },
    });

    await mod.fetchPendingProjectDeckBroadcasts();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const cached = await mod.pendingBroadcastForApply("listed");
    expect(cached?.sessionId).toBe("listed");
    expect(cached?.sheetSync).toEqual({ sessionId: "listed", revision: "rev-listed", fields: { owner: "lucien" } });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const payload = mod.buildProjectLaunchBroadcastLuaPayload(cached!);
    const { mirrorRevisionKey } = await import("./projectMirrorRevision.js");
    expect(payload.sheetSync).toEqual({
      sessionId: "listed",
      revision: "rev-listed",
      fields: { owner: "lucien" },
      mirrorRevision: mirrorRevisionKey("rev-listed"),
    });
  });

  it("lists completion and Rush events beside Launch cards and hides them from the save maps", async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: { _emit: (event: { topic: string; data?: unknown }) => void };
    };
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    ttsEventHub._emit({
      topic: "projectLaunchBroadcasts",
      data: {
        broadcasts: {},
        completionBroadcasts: {
          "done-1": { effectsApplied: true, dismissed: true },
        },
        rushBroadcasts: {
          "rush-1": { effectsApplied: true, dismissed: false },
        },
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sessions: [],
          events: [
            {
              sessionId: "done-1",
              cardId: "done-1:completed",
              kind: "completed",
              color: "Pink",
              roomId: "done-1:completed",
              rollId: "done-1:completed",
              label: "Finished Haven",
              playerLabel: "Aishe",
              rewards: "A safer haven.\n\nA grateful contact.",
              completedOnLabel: "Dec 20",
            },
            {
              sessionId: "rush-1",
              cardId: "rush-1",
              kind: "rushAdvance",
              color: "Red",
              roomId: "rush-1",
              rollId: "rush-1",
              label: "Rushed Project",
              playerLabel: "Rashid",
              originalDie: 4,
              newDie: 1,
            },
            {
              sessionId: "fail-1",
              cardId: "fail-1",
              kind: "rushFailure",
              color: "White",
              roomId: "fail-1",
              rollId: "fail-1",
              label: "Failed Rush",
              playerLabel: "Fomórach",
              charKey: "fomorach",
              rusherLabel: "Aishe",
              delta: -2,
              stakeLines: ["Aishe must absorb 1 damage.", "Fomórach absorbed 1 damage:", "  - Resources •○"],
            },
          ],
        }),
      })),
    );
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "secret";

    const pending = await mod.fetchPendingProjectDeckBroadcasts();
    expect(pending.sessions.map((row) => row.kind)).toEqual(["rushFailure"]);
    expect(pending.cards.map((row) => [row.kind, row.phase])).toEqual([
      ["completed", "dismissed"],
      ["rushAdvance", "broadcasting"],
      ["rushFailure", "ready"],
    ]);

    const fail = pending.all.find((row) => row.kind === "rushFailure");
    const payload = mod.buildProjectLaunchBroadcastLuaPayload(fail!);
    expect(payload).toMatchObject({
      charKey: "fomorach", rusherLabel: "Aishe", delta: -2, stakeLines: fail!.stakeLines,
    });
    expect(payload).not.toHaveProperty("queue");
    expect(payload).not.toHaveProperty("sheetSync");
    const done = pending.all.find((row) => row.kind === "completed")!;
    expect(mod.buildProjectLaunchBroadcastLuaPayload(done).rewards).toBe("A safer haven.\n\nA grateful contact.");
    mod.noteBroadcastApplied(done.cardId!);
    mod.noteBroadcastApplied("fail-1");
    expect(mod.listEffectsAppliedSessionIds()).toEqual([]);
    expect((await mod.fetchPendingProjectDeckBroadcasts()).cards.map((row) => row.phase))
      .toEqual(["broadcasting", "broadcasting", "broadcasting"]);
    mod.noteBroadcastDismissed(done.cardId!);
    expect(mod.broadcastSaveRecord(done.cardId!)?.dismissed).toBe(true);
    ttsEventHub._emit({ topic: "projectLaunchBroadcasts", data: { broadcasts: {} } });
    expect((await mod.fetchPendingProjectDeckBroadcasts()).sessions).toHaveLength(3);
  });

  it("keeps the fade hold when a completion or Rush overlay is still showing", async () => {
    const { ttsEventHub } = await import("./ttsEvents.js") as {
      ttsEventHub: { _emit: (event: { topic: string; data?: unknown }) => void };
    };
    const { broadcastHoldBlocksOtherLua } = await import("./broadcastFadeGate.js");
    const mod = await import("./projectDeckBroadcastWeb.js");
    mod.bindProjectLaunchBroadcastPassive();
    ttsEventHub._emit({
      topic: "projectLaunchBroadcasts",
      data: {
        broadcasts: {},
        completionBroadcasts: {
          "done-1": { effectsApplied: true, dismissed: false },
        },
        rushBroadcasts: {
          "rush-1": { effectsApplied: true, dismissed: false },
        },
      },
    });
    expect(broadcastHoldBlocksOtherLua()).toBe(true);

    ttsEventHub._emit({
      topic: "projectLaunchBroadcasts",
      data: {
        broadcasts: {},
        completionBroadcasts: {
          "done-1": { effectsApplied: true, dismissed: true },
        },
        rushBroadcasts: {
          "rush-1": { effectsApplied: true, dismissed: true },
        },
      },
    });
    expect(broadcastHoldBlocksOtherLua()).toBe(false);
  });

  it("separates played and applied Minor cards, and builds a display-only montage in strip order", async () => {
    const mod = await import("./projectDeckBroadcastWeb.js");
    const { broadcastHoldBlocksOtherLua } = await import("./broadcastFadeGate.js");
    mod.replaceBroadcastSaveCache({
      a: { presented: true, dismissed: true, effectsApplied: false },
      b: { presented: false, dismissed: false, effectsApplied: true },
    });
    const sessions = ["a", "b", "other"].map((sessionId) => ({
      sessionId, roomId: sessionId, rollId: sessionId, color: "Pink", charKey: "aishe",
      broadcastType: sessionId === "other" ? "Cornerstone" : "Minor",
      sheetSync: { fields: { title: sessionId } },
      queue: [{ listDisplay: "One effect", effectData: { amount: 1 } }],
    }));
    vi.stubEnv("COMPLICATIONS_API_URL", "http://localhost");
    vi.stubEnv("COMPLICATIONS_HOST_SECRET", "test");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ sessions })));
    const data = await mod.fetchPendingProjectDeckBroadcasts();
    expect(data.cards[0]).toMatchObject({ phase: "dismissed", needsWork: true });
    expect(data.cards[1]).toMatchObject({ phase: "ready", needsWork: false });
    expect(mod.listEffectsAppliedSessionIds()).toEqual(["b"]);
    expect(broadcastHoldBlocksOtherLua()).toBe(false);
    expect(mod.minorCommand("play", ["b", "a"])).toMatchObject({ cards: [{sessionId: "b"}, {sessionId: "a"}] });
    for (const action of ["play", "single"] as const) {
      const text = JSON.stringify(mod.minorCommand(action, ["a"]));
      expect(text).toContain("One effect");
      expect(text).not.toMatch(/effectData|sheetSync/);
    }
    expect(JSON.stringify(mod.minorCommand("apply", ["a"]))).toContain("effectData");
    expect(() => mod.minorCommand("play", ["other"])).toThrow();
    expect(() => mod.minorCommand("play", ["a", "a"])).toThrow();
    mod.setMontageRunning(true);
    expect(broadcastHoldBlocksOtherLua()).toBe(true);
    mod.clearBroadcastSaveCache();
    expect(broadcastHoldBlocksOtherLua()).toBe(false);
    vi.unstubAllEnvs();
  });
});
