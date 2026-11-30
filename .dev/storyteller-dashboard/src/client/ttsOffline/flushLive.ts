import { applySheetCommands } from "../pcSheet/bridge.js";
import { applyProjectCommand } from "../pcSheet/projectsBridge.js";
import type { ApplyCommand } from "../pcSheet/types.js";
import type { ProjectCommand } from "../pcSheet/projects.js";
import { sendScenesCommands } from "../scenesPanel/bridge.js";
import type { ScenesCommand } from "../scenesPanel/commands.js";
import type { OfflineOp } from "../../shared/ttsOffline.js";
import { wipeOfflineQueue } from "./store.js";

export type FlushLiveResult =
  | { readonly ok: true; readonly applied: number }
  | { readonly ok: false; readonly applied: number; readonly error: string; readonly remaining: number };

const asPc = (payload: unknown): ApplyCommand => payload as ApplyCommand;
const asScenes = (payload: unknown): ScenesCommand => payload as ScenesCommand;
const asProjects = (payload: unknown): ProjectCommand => payload as ProjectCommand;

/**
 * Replay queued DATA ops through the live Apply bridges, then clear the queue on full success.
 */
export const flushOfflineQueueLive = async (ops: readonly OfflineOp[]): Promise<FlushLiveResult> => {
  let applied = 0;
  try {
    const pcBatch: ApplyCommand[] = [];
    const flushPc = async (): Promise<void> => {
      if (pcBatch.length === 0) {
        return;
      }
      const batch = pcBatch.splice(0, pcBatch.length);
      const reply = await applySheetCommands(batch);
      if (!reply.ok) {
        throw new Error(reply.error ?? "PC apply failed.");
      }
      applied += batch.length;
    };

    for (const entry of ops) {
      if (entry.domain === "pc") {
        pcBatch.push(asPc(entry.payload));
        continue;
      }
      await flushPc();
      if (entry.domain === "scenes") {
        const reply = await sendScenesCommands([asScenes(entry.payload)]);
        if (!reply.ok) {
          throw new Error(reply.error ?? "Scenes apply failed.");
        }
        applied += 1;
        continue;
      }
      if (entry.domain === "projects") {
        await applyProjectCommand(asProjects(entry.payload));
        applied += 1;
      }
    }
    await flushPc();
    await wipeOfflineQueue();
    return { ok: true, applied };
  } catch (error: unknown) {
    return {
      ok: false,
      applied,
      error: error instanceof Error ? error.message : String(error),
      remaining: Math.max(0, ops.length - applied)
    };
  }
};
