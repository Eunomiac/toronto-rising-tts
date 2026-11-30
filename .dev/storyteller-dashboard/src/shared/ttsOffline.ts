/**
 * Offline Storyteller Dashboard: durable TTS snapshots + DATA queue.
 * FULL build merges `gameStateOverlay` into save 230's LuaScriptState only.
 * Dashboard-only files (scene library, npc-overrides) stay on disk.
 */

export const OFFLINE_QUEUE_VERSION = 1;

export type OfflineDomain = "pc" | "scenes" | "projects";

export type OfflineOp = {
  readonly id: string;
  readonly domain: OfflineDomain;
  readonly op: string;
  readonly payload: unknown;
  readonly createdAt: string;
};

export type GameStateOverlay = Record<string, unknown>;

export type OfflineQueueFile = {
  readonly version: number;
  readonly updatedAt: string;
  readonly ops: readonly OfflineOp[];
  readonly gameStateOverlay: GameStateOverlay;
};

export type TtsSnapshotMeta = {
  readonly capturedAt: string;
  readonly bridgeMode?: string;
  readonly note?: string;
};

export type TtsSnapshotsBundle = {
  readonly meta: TtsSnapshotMeta | null;
  readonly world: unknown | null;
  readonly pcs: unknown | null;
  readonly projects: unknown | null;
};

export const emptyOfflineQueue = (now = () => new Date()): OfflineQueueFile => ({
  version: OFFLINE_QUEUE_VERSION,
  updatedAt: now().toISOString(),
  ops: [],
  gameStateOverlay: {}
});

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Deep-merge for gameState overlays: objects merge; arrays and scalars replace; JSON null deletes. */
export const deepMergeOverlay = <T>(base: T, patch: unknown): T => {
  if (patch === undefined) {
    return base;
  }
  if (patch === null) {
    return null as T;
  }
  if (Array.isArray(patch)) {
    return patch as T;
  }
  if (!isPlainObject(patch)) {
    return patch as T;
  }
  const baseRecord: Record<string, unknown> = isPlainObject(base) ? { ...base } : {};
  const out: Record<string, unknown> = { ...baseRecord };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      continue;
    }
    if (value === null) {
      delete out[key];
      continue;
    }
    out[key] = deepMergeOverlay(baseRecord[key], value);
  }
  return out as T;
};

export const normalizeOfflineQueue = (value: unknown): OfflineQueueFile => {
  if (!isPlainObject(value)) {
    return emptyOfflineQueue();
  }
  const ops = Array.isArray(value.ops)
    ? value.ops.flatMap((row): OfflineOp[] => {
        if (!isPlainObject(row) || typeof row.id !== "string" || typeof row.domain !== "string" || typeof row.op !== "string") {
          return [];
        }
        if (row.domain !== "pc" && row.domain !== "scenes" && row.domain !== "projects") {
          return [];
        }
        return [{
          id: row.id,
          domain: row.domain,
          op: row.op,
          payload: row.payload,
          createdAt: typeof row.createdAt === "string" ? row.createdAt : new Date(0).toISOString()
        }];
      })
    : [];
  return {
    version: OFFLINE_QUEUE_VERSION,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date(0).toISOString(),
    ops,
    gameStateOverlay: isPlainObject(value.gameStateOverlay) ? value.gameStateOverlay : {}
  };
};

export const normalizeSnapshotMeta = (value: unknown): TtsSnapshotMeta | null => {
  if (!isPlainObject(value) || typeof value.capturedAt !== "string") {
    return null;
  }
  return {
    capturedAt: value.capturedAt,
    ...(typeof value.bridgeMode === "string" ? { bridgeMode: value.bridgeMode } : {}),
    ...(typeof value.note === "string" ? { note: value.note } : {})
  };
};
