import type { GameStateOverlay, OfflineOp, OfflineQueueFile, TtsSnapshotsBundle } from "../../shared/ttsOffline.js";

const asError = async (response: Response): Promise<never> => {
  const payload = await response.json().catch(() => ({})) as { error?: string };
  throw new Error(payload.error ?? `Request failed (${response.status})`);
};

export const fetchTtsSnapshots = async (): Promise<TtsSnapshotsBundle> => {
  const response = await fetch("/api/tts-snapshots");
  if (!response.ok) {
    await asError(response);
  }
  return await response.json() as TtsSnapshotsBundle;
};

export const persistWorldSnapshot = async (world: unknown, bridgeMode?: string): Promise<void> => {
  const response = await fetch("/api/tts-snapshots/world", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ world, bridgeMode })
  });
  if (!response.ok) {
    await asError(response);
  }
};

export const persistPcsSnapshot = async (pcs: unknown, bridgeMode?: string): Promise<void> => {
  const response = await fetch("/api/tts-snapshots/pcs", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pcs, bridgeMode })
  });
  if (!response.ok) {
    await asError(response);
  }
};

export const persistProjectsSnapshot = async (projects: unknown, bridgeMode?: string): Promise<void> => {
  const response = await fetch("/api/tts-snapshots/projects", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projects, bridgeMode })
  });
  if (!response.ok) {
    await asError(response);
  }
};

export const fetchOfflineQueue = async (): Promise<OfflineQueueFile> => {
  const response = await fetch("/api/tts-offline-queue");
  if (!response.ok) {
    await asError(response);
  }
  return await response.json() as OfflineQueueFile;
};

export const enqueueOfflineOp = async (
  op: Omit<OfflineOp, "id" | "createdAt"> & { readonly id?: string },
  overlayPatch: GameStateOverlay
): Promise<OfflineQueueFile> => {
  const response = await fetch("/api/tts-offline-queue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, overlayPatch })
  });
  if (!response.ok) {
    await asError(response);
  }
  return await response.json() as OfflineQueueFile;
};

export const clearOfflineQueue = async (): Promise<OfflineQueueFile> => {
  const response = await fetch("/api/tts-offline-queue", { method: "DELETE" });
  if (!response.ok) {
    await asError(response);
  }
  return await response.json() as OfflineQueueFile;
};

/** Ask the Dashboard server to rebuild and POST the companion chronicle snapshot from disk. */
export const requestChronicleSnapshotPush = async (source: "live" | "offline" = "offline"): Promise<void> => {
  const response = await fetch("/api/chronicle-snapshot/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source }),
  });
  if (response.status === 503) {
    return;
  }
  if (!response.ok) {
    await asError(response);
  }
};
