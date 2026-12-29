import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BROADCAST_FADE_HOLD_MS,
  broadcastHoldBlocksOtherLua,
  noteBroadcastFadeOutStarted,
  noteBroadcastOverlayShowing,
  resetBroadcastFadeGateForTests,
  waitUntilBroadcastLuaAllowed,
} from "./broadcastFadeGate.js";

afterEach(() => {
  resetBroadcastFadeGateForTests();
});

describe("broadcastFadeGate", () => {
  it("lets other Lua run when no Broadcast overlay is up", () => {
    expect(broadcastHoldBlocksOtherLua()).toBe(false);
  });

  it("blocks other Lua while the overlay is showing", () => {
    noteBroadcastOverlayShowing(true);
    expect(broadcastHoldBlocksOtherLua()).toBe(true);
  });

  it("keeps blocking through FadeOut, then releases", async () => {
    noteBroadcastOverlayShowing(true);
    const started = Date.now();
    noteBroadcastFadeOutStarted(started);
    expect(broadcastHoldBlocksOtherLua(started + 200)).toBe(true);
    expect(broadcastHoldBlocksOtherLua(started + BROADCAST_FADE_HOLD_MS)).toBe(false);
  });

  it("waitUntilBroadcastLuaAllowed returns after FadeOut", async () => {
    noteBroadcastFadeOutStarted();
    const t0 = Date.now();
    await waitUntilBroadcastLuaAllowed();
    expect(Date.now() - t0).toBeGreaterThanOrEqual(BROADCAST_FADE_HOLD_MS - 60);
    expect(broadcastHoldBlocksOtherLua()).toBe(false);
  });
});

it("holds ordinary Lua until TTS acknowledges the end of a delayed hide", async () => {
  const { finishBroadcastFadeOut } = await import("./broadcastFadeGate.js");
  noteBroadcastFadeOutStarted(100, true);
  expect(broadcastHoldBlocksOtherLua(4500)).toBe(true);
  finishBroadcastFadeOut();
  expect(broadcastHoldBlocksOtherLua(4500)).toBe(false);
});

it("lets Show and Dismiss pass a queued snapshot without interrupting an in-flight command", async () => {
  const { DashboardTtsBridge } = await import("./ttsExecuteLua.js");
  const bridge = new DashboardTtsBridge();
  const calls: string[] = [];
  let release!: () => void;
  const stalled = new Promise<void>((resolve) => { release = resolve; });
  const run = vi.spyOn(bridge as unknown as {
    runExecute: (script: string) => Promise<{ prints: string[]; timedOut: boolean }>;
  }, "runExecute").mockImplementation(async (script) => {
    calls.push(script);
    if (script === "busy") await stalled;
    return { prints: [], timedOut: false };
  });
  const busy = bridge.executeLua("busy");
  const snapshot = bridge.executeLua("snapshot");
  await vi.waitFor(() => expect(calls).toEqual(["busy"]));
  noteBroadcastOverlayShowing(true);
  const show = bridge.executeLua("show", { bypassBroadcastHold: true });
  release();
  await Promise.all([busy, show]);
  await bridge.executeLua("hide", { bypassBroadcastHold: true });
  expect(calls).toEqual(["busy", "show", "hide"]);
  noteBroadcastOverlayShowing(false);
  await snapshot;
  expect(calls).toEqual(["busy", "show", "hide", "snapshot"]);
  run.mockRestore();
});
