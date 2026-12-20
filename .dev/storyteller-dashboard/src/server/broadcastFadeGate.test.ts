import { afterEach, describe, expect, it } from "vitest";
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
