import { useSyncExternalStore } from "react";
import { emptyOfflineQueue, type OfflineQueueFile, type TtsSnapshotMeta } from "../../shared/ttsOffline.js";
import { fetchBridgeStatus, isBridgeConnected, type BridgeStatus } from "../ttsBridge.js";
import {
  clearOfflineQueue,
  enqueueOfflineOp,
  fetchOfflineQueue,
  fetchTtsSnapshots,
  requestChronicleSnapshotPush
} from "./api.js";
import type { GameStateOverlay, OfflineDomain } from "../../shared/ttsOffline.js";

export type OfflineMode = {
  readonly bridgeConnected: boolean;
  readonly usingSnapshot: boolean;
  readonly snapshotMeta: TtsSnapshotMeta | null;
  readonly queue: OfflineQueueFile;
  readonly queueBusy: boolean;
  readonly lastError: string | null;
};

let mode: OfflineMode = {
  bridgeConnected: false,
  usingSnapshot: false,
  snapshotMeta: null,
  queue: emptyOfflineQueue(),
  queueBusy: false,
  lastError: null
};

const listeners = new Set<() => void>();

const setMode = (patch: Partial<OfflineMode>): void => {
  mode = { ...mode, ...patch };
  for (const listener of listeners) {
    listener();
  }
};

export const getOfflineMode = (): OfflineMode => mode;

export const useOfflineMode = (): OfflineMode =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => mode,
    () => mode
  );

export const setUsingSnapshot = (usingSnapshot: boolean, snapshotMeta?: TtsSnapshotMeta | null): void => {
  setMode({
    usingSnapshot,
    ...(snapshotMeta !== undefined ? { snapshotMeta } : {})
  });
};

export const setBridgeConnected = (bridgeConnected: boolean): void => {
  setMode({ bridgeConnected });
};

export const setOfflineError = (lastError: string | null): void => {
  setMode({ lastError });
};

/** True when DATA edits should append to the offline queue instead of applying live. */
export const shouldQueueDataEdits = (): boolean =>
  !mode.bridgeConnected || mode.queue.ops.length > 0;

export const refreshOfflineQueue = async (): Promise<OfflineQueueFile> => {
  const queue = await fetchOfflineQueue();
  setMode({ queue, lastError: null });
  return queue;
};

export const refreshBridgeAndQueue = async (): Promise<BridgeStatus> => {
  const status = await fetchBridgeStatus();
  setMode({ bridgeConnected: isBridgeConnected(status) });
  try {
    await refreshOfflineQueue();
  } catch (error: unknown) {
    setMode({ lastError: error instanceof Error ? error.message : String(error) });
  }
  return status;
};

export const queueDataOp = async (input: {
  readonly domain: OfflineDomain;
  readonly op: string;
  readonly payload: unknown;
  readonly overlayPatch: GameStateOverlay;
}): Promise<OfflineQueueFile> => {
  setMode({ queueBusy: true });
  try {
    const queue = await enqueueOfflineOp(
      { domain: input.domain, op: input.op, payload: input.payload },
      input.overlayPatch
    );
    setMode({ queue, queueBusy: false, lastError: null });
    return queue;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    setMode({ queueBusy: false, lastError: message });
    throw error;
  }
};

export const wipeOfflineQueue = async (): Promise<void> => {
  const queue = await clearOfflineQueue();
  setMode({ queue, lastError: null });
};

/** Load snapshot meta once at app start (does not force usingSnapshot). */
export const hydrateOfflineBootstrap = async (): Promise<void> => {
  try {
    const [status, snapshots, queue] = await Promise.all([
      fetchBridgeStatus(),
      fetchTtsSnapshots(),
      fetchOfflineQueue()
    ]);
    setMode({
      bridgeConnected: isBridgeConnected(status),
      snapshotMeta: snapshots.meta,
      queue,
      lastError: null
    });
    if (snapshots.pcs && snapshots.projects) {
      void requestChronicleSnapshotPush(isBridgeConnected(status) ? "live" : "offline");
    }
  } catch (error: unknown) {
    setMode({ lastError: error instanceof Error ? error.message : String(error) });
  }
};
