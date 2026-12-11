import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  emptyProjectCollectQueue,
  normalizeProjectCollectQueue,
  type CompanionCollectPayload,
  type ProjectCollectQueueEntry,
  type ProjectCollectQueueFile,
} from "../shared/projectCollect.js";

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

export type ProjectCollectStore = {
  readonly path: string;
  readonly read: () => Promise<ProjectCollectQueueFile>;
  readonly upsert: (payload: CompanionCollectPayload, companionAcked: boolean) => Promise<ProjectCollectQueueEntry>;
  readonly markAcked: (sessionId: string) => Promise<ProjectCollectQueueEntry | null>;
  readonly remove: (sessionId: string) => Promise<ProjectCollectQueueFile>;
  readonly replace: (next: ProjectCollectQueueFile) => Promise<ProjectCollectQueueFile>;
};

export const createProjectCollectStore = (dataDir: string): ProjectCollectStore => {
  const filePath = path.join(dataDir, "tts-project-collect-queue.json");
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <R>(task: () => Promise<R>): Promise<R> => {
    const next = chain.then(task);
    chain = next.catch(() => undefined);
    return next;
  };

  const read = (): Promise<ProjectCollectQueueFile> =>
    serial(async () => normalizeProjectCollectQueue(await readJsonOrNull(filePath)));

  const write = async (next: ProjectCollectQueueFile): Promise<ProjectCollectQueueFile> => {
    const stamped: ProjectCollectQueueFile = {
      ...next,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    await writeJsonAtomic(filePath, stamped);
    return stamped;
  };

  return {
    path: filePath,
    read,
    upsert: (payload, companionAcked) =>
      serial(async () => {
        const current = normalizeProjectCollectQueue(await readJsonOrNull(filePath));
        const existing = current.entries.find((row) => row.sessionId === payload.sessionId);
        const entry: ProjectCollectQueueEntry = {
          ...payload,
          id: existing?.id ?? payload.sessionId,
          collectedAt: existing?.collectedAt ?? new Date().toISOString(),
          companionAcked: companionAcked || existing?.companionAcked === true,
        };
        const entries = [
          ...current.entries.filter((row) => row.sessionId !== payload.sessionId),
          entry,
        ];
        await write({ version: 1, updatedAt: "", entries });
        return entry;
      }),
    markAcked: (sessionId) =>
      serial(async () => {
        const current = normalizeProjectCollectQueue(await readJsonOrNull(filePath));
        const entry = current.entries.find((row) => row.sessionId === sessionId);
        if (!entry) return null;
        const next: ProjectCollectQueueEntry = { ...entry, companionAcked: true };
        await write({
          version: 1,
          updatedAt: "",
          entries: current.entries.map((row) => (row.sessionId === sessionId ? next : row)),
        });
        return next;
      }),
    remove: (sessionId) =>
      serial(async () => {
        const current = normalizeProjectCollectQueue(await readJsonOrNull(filePath));
        return write({
          version: 1,
          updatedAt: "",
          entries: current.entries.filter((row) => row.sessionId !== sessionId),
        });
      }),
    replace: (next) => serial(async () => write(normalizeProjectCollectQueue(next))),
  };
};
