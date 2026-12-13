import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { NpcStats, NpcStatsFile } from "../shared/npcStats.js";

/** The first local edit captures the common base. Older queues only held timestamps. */
export type PendingEdit = string | { readonly at: string; readonly base: NpcStats };
export type PendingEdits = Readonly<Record<string, PendingEdit>>;

export const PENDING_FILE_NAME = "npc-stats-pending.json";

let queue: Promise<unknown> = Promise.resolve();
const serial = <R>(task: () => Promise<R>): Promise<R> => {
  const next = queue.then(task);
  queue = next.catch(() => undefined);
  return next;
};

export const readPending = async (filePath: string): Promise<PendingEdits> => {
  let text: string;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    throw error;
  }
  const value: unknown = JSON.parse(text);
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${filePath} is not an object of character keys`);
  }
  for (const [key, edit] of Object.entries(value)) {
    if (typeof edit !== "string" && !(edit && typeof edit.at === "string" && edit.base && typeof edit.base === "object")) {
      throw new Error("Invalid pending NPC edit for " + key);
    }
  }
  return value as PendingEdits;
};

const writePending = async (filePath: string, pending: PendingEdits): Promise<void> => {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  await writeFile(tmp, `${JSON.stringify(pending, null, 2)}\n`, "utf8");
  await rename(tmp, filePath);
};

/** Kept characters have no corresponding authoring row. */
export const editedStatsKeys = (before: NpcStatsFile, after: NpcStatsFile, keys: readonly string[]): string[] =>
  keys.filter((key) => !key.startsWith("kept:") && !isDeepStrictEqual(before[key], after[key]));

export const markPending = async (filePath: string, keys: readonly string[], at: Date, before: NpcStatsFile): Promise<void> =>
  serial(async () => {
    const pending = { ...(await readPending(filePath)) };
    for (const key of keys) {
      const prior = pending[key];
      pending[key] = typeof prior === "string" ? at.toISOString() : { at: at.toISOString(), base: prior?.base ?? before[key] ?? {} };
    }
    await writePending(filePath, pending);
  });

/** Removes the entries in `done` unless the key was edited again since (its time changed). */
export const clearPending = (filePath: string, done: PendingEdits): Promise<void> =>
  serial(async () => {
    const pending = { ...(await readPending(filePath)) };
    for (const [key, at] of Object.entries(done)) {
      if (isDeepStrictEqual(pending[key], at)) {
        delete pending[key];
      }
    }
    await writePending(filePath, pending);
  });
