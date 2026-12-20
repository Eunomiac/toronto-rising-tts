/**
 * Overlay FadeIn / FadeOut are 1s. Other Dashboard executeLua (project snapshots, sheet
 * mirrors, collect writes) must not share the TTS command queue during those fades, or
 * while the Broadcast overlay is still up — a snapshot in flight delays Dismiss and
 * prints a large JSON block into the TTS console mid-animation.
 */
export const BROADCAST_FADE_HOLD_MS = 1100;

const wait = (ms: number): Promise<void> => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

let overlayShowing = false;
let fadeOutUntil = 0;

export function noteBroadcastOverlayShowing(showing: boolean): void {
  overlayShowing = showing;
}

export function noteBroadcastFadeOutStarted(now = Date.now()): void {
  overlayShowing = false;
  fadeOutUntil = now + BROADCAST_FADE_HOLD_MS;
}

export function broadcastHoldBlocksOtherLua(now = Date.now()): boolean {
  return overlayShowing || now < fadeOutUntil;
}

export async function waitUntilBroadcastLuaAllowed(): Promise<void> {
  while (broadcastHoldBlocksOtherLua()) {
    await wait(50);
  }
}

/** Test helper — not used by the live Dashboard. */
export function resetBroadcastFadeGateForTests(): void {
  overlayShowing = false;
  fadeOutUntil = 0;
}
