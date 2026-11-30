import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  deepMergeOverlay,
  emptyOfflineQueue,
  normalizeOfflineQueue,
  normalizeSnapshotMeta,
  type GameStateOverlay,
  type OfflineOp,
  type OfflineQueueFile,
  type TtsSnapshotMeta,
  type TtsSnapshotsBundle
} from "../shared/ttsOffline.js";

const writeJsonAtomic = async (filePath: string, value: unknown): Promise<void> => {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tmp, filePath);
};

const readJsonOrNull = async (filePath: string): Promise<unknown | null> => {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as unknown;
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
};

export type TtsOfflineStore = {
  readonly paths: {
    readonly world: string;
    readonly pcs: string;
    readonly projects: string;
    readonly meta: string;
    readonly queue: string;
  };
  readonly readSnapshots: () => Promise<TtsSnapshotsBundle>;
  readonly writeWorld: (world: unknown, meta?: Partial<TtsSnapshotMeta>) => Promise<void>;
  readonly writePcs: (pcs: unknown, meta?: Partial<TtsSnapshotMeta>) => Promise<void>;
  readonly writeProjects: (projects: unknown, meta?: Partial<TtsSnapshotMeta>) => Promise<void>;
  readonly readQueue: () => Promise<OfflineQueueFile>;
  readonly enqueue: (op: OfflineOp, overlayPatch: GameStateOverlay) => Promise<OfflineQueueFile>;
  readonly replaceQueue: (next: OfflineQueueFile) => Promise<OfflineQueueFile>;
  readonly clearQueue: () => Promise<OfflineQueueFile>;
};

export const createTtsOfflineStore = (dataDir: string): TtsOfflineStore => {
  const paths = {
    world: path.join(dataDir, "tts-snapshot-world.json"),
    pcs: path.join(dataDir, "tts-snapshot-pcs.json"),
    projects: path.join(dataDir, "tts-snapshot-projects.json"),
    meta: path.join(dataDir, "tts-snapshot-meta.json"),
    queue: path.join(dataDir, "tts-offline-queue.json")
  };

  let queueChain: Promise<unknown> = Promise.resolve();
  const serial = <R>(task: () => Promise<R>): Promise<R> => {
    const next = queueChain.then(task);
    queueChain = next.catch(() => undefined);
    return next;
  };

  const touchMeta = async (partial?: Partial<TtsSnapshotMeta>): Promise<void> => {
    const prev = normalizeSnapshotMeta(await readJsonOrNull(paths.meta));
    const bridgeMode = partial?.bridgeMode ?? prev?.bridgeMode;
    const note = partial?.note ?? prev?.note;
    const next: TtsSnapshotMeta = {
      capturedAt: partial?.capturedAt ?? new Date().toISOString(),
      ...(bridgeMode !== undefined ? { bridgeMode } : {}),
      ...(note !== undefined ? { note } : {})
    };
    await writeJsonAtomic(paths.meta, next);
  };

  const readQueue = (): Promise<OfflineQueueFile> =>
    serial(async () => normalizeOfflineQueue(await readJsonOrNull(paths.queue)));

  return {
    paths,
    readSnapshots: async () => {
      const [world, pcs, projects, metaRaw] = await Promise.all([
        readJsonOrNull(paths.world),
        readJsonOrNull(paths.pcs),
        readJsonOrNull(paths.projects),
        readJsonOrNull(paths.meta)
      ]);
      return {
        world,
        pcs,
        projects,
        meta: normalizeSnapshotMeta(metaRaw)
      };
    },
    writeWorld: (world, meta) =>
      serial(async () => {
        await writeJsonAtomic(paths.world, world);
        await touchMeta(meta);
      }),
    writePcs: (pcs, meta) =>
      serial(async () => {
        await writeJsonAtomic(paths.pcs, pcs);
        await touchMeta(meta);
      }),
    writeProjects: (projects, meta) =>
      serial(async () => {
        await writeJsonAtomic(paths.projects, projects);
        await touchMeta(meta);
      }),
    readQueue,
    enqueue: (op, overlayPatch) =>
      serial(async () => {
        const current = normalizeOfflineQueue(await readJsonOrNull(paths.queue));
        const next: OfflineQueueFile = {
          version: current.version,
          updatedAt: new Date().toISOString(),
          ops: [...current.ops, op],
          gameStateOverlay: deepMergeOverlay(current.gameStateOverlay, overlayPatch)
        };
        await writeJsonAtomic(paths.queue, next);
        return next;
      }),
    replaceQueue: (next) =>
      serial(async () => {
        const normalized = normalizeOfflineQueue(next);
        await writeJsonAtomic(paths.queue, normalized);
        return normalized;
      }),
    clearQueue: () =>
      serial(async () => {
        const empty = emptyOfflineQueue();
        await writeJsonAtomic(paths.queue, empty);
        return empty;
      })
  };
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Parse Global LuaScriptState from a TTS save object. */
export const parseLuaScriptState = (save: unknown): Record<string, unknown> => {
  if (!isPlainObject(save)) {
    return {};
  }
  const raw = save.LuaScriptState;
  if (typeof raw !== "string" || raw.trim() === "") {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

/**
 * Deep-merge `overlay` into the save's Global LuaScriptState and return the mutated save object.
 * Does not touch ObjectStates or dashboard-only files.
 */
export const mergeOverlayIntoSave = (
  save: Record<string, unknown>,
  overlay: GameStateOverlay
): Record<string, unknown> => {
  if (!overlay || Object.keys(overlay).length === 0) {
    return save;
  }
  const state = parseLuaScriptState(save);
  const merged = deepMergeOverlay(state, overlay);
  return {
    ...save,
    LuaScriptState: JSON.stringify(merged)
  };
};
