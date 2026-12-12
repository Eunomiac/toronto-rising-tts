import {
  collectEntryLabel,
  type CompanionCollectPayload,
} from "../shared/projectCollect.js";
import { applyCollectedProjectToTts } from "./projectCollectApply.js";
import {
  acknowledgeCollectedProject,
  fetchPendingProjectCollects,
} from "./projectCollectWeb.js";
import type { ProjectCollectStore } from "./projectCollectStore.js";
import type { TtsOfflineStore } from "./ttsOfflineStore.js";
import { dashboardTtsBridge } from "./ttsExecuteLua.js";

let store: ProjectCollectStore | null = null;
let offlineStore: TtsOfflineStore | null = null;

export function bindProjectCollectStore(
  next: ProjectCollectStore,
  offline?: TtsOfflineStore,
): void {
  store = next;
  offlineStore = offline ?? null;
}

async function offlineQueueBusy(): Promise<boolean> {
  if (!offlineStore) return false;
  const queue = await offlineStore.readQueue();
  return queue.ops.length > 0;
}

export async function listCollectedProjects() {
  if (!store) return { version: 1 as const, updatedAt: new Date(0).toISOString(), entries: [] as const };
  return store.read();
}

async function acceptPayload(
  payload: CompanionCollectPayload,
  opts: { tryLiveWrite: boolean },
): Promise<{ queued: boolean; written: boolean; error?: string }> {
  if (!store) return { queued: false, written: false, error: "Collect store is not ready." };
  await store.upsert(payload, false);
  try {
    await acknowledgeCollectedProject(
      payload.sessionId,
      payload.revision || undefined,
    );
    await store.markAcked(payload.sessionId);
  } catch (error: unknown) {
    return {
      queued: true,
      written: false,
      error: error instanceof Error ? error.message : "Could not acknowledge the companion project.",
    };
  }

  if (!opts.tryLiveWrite) {
    return { queued: true, written: false };
  }

  const status = await dashboardTtsBridge.getBridgeStatus();
  if (!status.usable || await offlineQueueBusy()) {
    return { queued: true, written: false };
  }

  const applied = await applyCollectedProjectToTts(payload);
  if (!applied.ok) {
    // TTS closed / command port down: keep the durable queue, do not surface as a hard failure.
    const softOffline = /not running|not answering|ECONNREFUSED|command port/i.test(applied.error);
    return {
      queued: true,
      written: false,
      ...(softOffline ? {} : { error: applied.error }),
    };
  }
  await store.remove(payload.sessionId);
  return { queued: false, written: true };
}

/** Host WebSocket / check: durable enqueue + companion ack, then live write when TTS is up. */
export async function ingestProjectCollectNotice(
  payload: CompanionCollectPayload,
): Promise<void> {
  await acceptPayload(payload, { tryLiveWrite: true });
}

export async function syncPendingProjectCollects(opts?: {
  tryLiveWrite?: boolean;
}): Promise<{
  readonly queued: number;
  readonly written: number;
  readonly errors: readonly string[];
}> {
  const tryLiveWrite = opts?.tryLiveWrite !== false;
  const incoming = await fetchPendingProjectCollects();
  let queued = 0;
  let written = 0;
  const errors: string[] = [];
  for (const payload of incoming) {
    const result = await acceptPayload(payload, { tryLiveWrite });
    if (result.error) errors.push(`${collectEntryLabel(payload)}: ${result.error}`);
    if (result.written) written += 1;
    else if (result.queued) queued += 1;
  }
  return { queued, written, errors };
}

export async function flushProjectCollectQueue(): Promise<{
  readonly applied: number;
  readonly remaining: number;
  readonly errors: readonly string[];
}> {
  if (!store) return { applied: 0, remaining: 0, errors: ["Collect store is not ready."] };
  const status = await dashboardTtsBridge.getBridgeStatus();
  if (!status.usable) {
    const queue = await store.read();
    return {
      applied: 0,
      remaining: queue.entries.length,
      errors: ["Tabletop Simulator is not running. Changes stay queued on the Dashboard."],
    };
  }
  const queue = await store.read();
  let applied = 0;
  const errors: string[] = [];
  for (const entry of queue.entries) {
    const result = await applyCollectedProjectToTts(entry);
    if (!result.ok) {
      const softOffline = /not running|not answering|ECONNREFUSED|command port/i.test(result.error);
      errors.push(
        softOffline
          ? "Tabletop Simulator is not running. Changes stay queued on the Dashboard."
          : `${collectEntryLabel(entry)}: ${result.error}`,
      );
      break;
    }
    await store.remove(entry.sessionId);
    applied += 1;
  }
  const remaining = (await store.read()).entries.length;
  return { applied, remaining, errors };
}
