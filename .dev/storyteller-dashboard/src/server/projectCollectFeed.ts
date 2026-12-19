import {
  collectEntryLabel,
  normalizeCompanionCollectPayload,
  type CompanionCollectPayload,
} from "../shared/projectCollect.js";
import { applyCollectedProjectToTts } from "./projectCollectApply.js";
import {
  acknowledgeCollectedProject,
  fetchPendingProjectCollects,
} from "./projectCollectWeb.js";
import type { ProjectCollectStore } from "./projectCollectStore.js";
import { mirrorsNeedingWrite, parseMirrorIndex } from "./projectMirrorRevision.js";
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

async function acknowledgeAfterWrite(payload: CompanionCollectPayload): Promise<string | undefined> {
  try {
    await acknowledgeCollectedProject(
      payload.sessionId,
      payload.revision || undefined,
    );
    if (store) await store.markAcked(payload.sessionId);
    return undefined;
  } catch (error: unknown) {
    return error instanceof Error ? error.message : "Could not acknowledge the companion project.";
  }
}

async function acceptPayload(
  payload: CompanionCollectPayload,
  opts: { tryLiveWrite: boolean },
): Promise<{ queued: boolean; written: boolean; error?: string }> {
  if (!store) return { queued: false, written: false, error: "Collect store is not ready." };
  await store.upsert(payload, false);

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

  // Ack Companion only after TTS confirms the mirror write — keeps pending-collect retryable.
  const ackError = await acknowledgeAfterWrite(payload);
  await store.remove(payload.sessionId);
  return {
    queued: false,
    written: true,
    ...(ackError ? { error: ackError } : {}),
  };
}

/** Host WebSocket / check: durable enqueue, then live write when TTS is up; ack after write. */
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

const MIRROR_INDEX_SCRIPT =
  'return type(GlobalDashboardProjectMirrorIndex)=="function" and GlobalDashboardProjectMirrorIndex()'
  + ' or [[{"ok":false,"error":"GlobalDashboardProjectMirrorIndex is missing (Save & Play needed)"}]]';

let reconcileInFlight: Promise<{ readonly written: number; readonly errors: readonly string[] }> | null = null;

/**
 * Connect / game load: compare every current Companion mirror with the fingerprints on the TTS
 * rows and re-send the ones that differ. Companion only re-sends when its own copy changes, so
 * loading an older save would otherwise leave stale rows in TTS.
 */
export async function reconcileProjectMirrorsWithTts(
  broadcastSessionIds: ReadonlySet<string>,
): Promise<{ readonly written: number; readonly errors: readonly string[] }> {
  if (reconcileInFlight) return reconcileInFlight;
  reconcileInFlight = (async () => {
    const status = await dashboardTtsBridge.getBridgeStatus();
    if (!status.usable || await offlineQueueBusy()) return { written: 0, errors: [] };
    const result = await dashboardTtsBridge.executeLua(MIRROR_INDEX_SCRIPT);
    if (result.error || result.timedOut) {
      throw new Error(result.error || "Project mirror index timed out.");
    }
    const index = parseMirrorIndex(result.returnValue);
    const intents = await fetchPendingProjectCollects({ all: true });
    let written = 0;
    const errors: string[] = [];
    for (const payload of mirrorsNeedingWrite(intents, index, broadcastSessionIds)) {
      const outcome = await acceptPayload(payload, { tryLiveWrite: true });
      if (outcome.error) errors.push(`${collectEntryLabel(payload)}: ${outcome.error}`);
      if (outcome.written) written += 1;
    }
    return { written, errors };
  })().finally(() => {
    reconcileInFlight = null;
  });
  return reconcileInFlight;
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
    const ackError = await acknowledgeAfterWrite(entry);
    if (ackError) errors.push(`${collectEntryLabel(entry)}: ${ackError}`);
    await store.remove(entry.sessionId);
    applied += 1;
  }
  const remaining = (await store.read()).entries.length;
  return { applied, remaining, errors };
}

/**
 * First sheet mirror for a launched Project at Broadcast time (before Companion
 * `deckBroadcastAcked` releases ongoing sheet-sync).
 */
export async function writeSheetMirrorFromBroadcast(
  sheetSync: Record<string, unknown>,
): Promise<{ ok: true; sessionId: string } | { ok: false; error: string }> {
  const payload = normalizeCompanionCollectPayload({ ...sheetSync, action: "upsert" });
  if (!payload || payload.action !== "upsert") {
    return { ok: false, error: "Broadcast sheet payload is missing project fields." };
  }
  if (store) await store.upsert(payload, false);
  const applied = await applyCollectedProjectToTts(payload);
  if (!applied.ok) {
    return { ok: false, error: applied.error };
  }
  const ackError = await acknowledgeAfterWrite(payload);
  if (store) await store.remove(payload.sessionId);
  if (ackError) {
    return { ok: false, error: ackError };
  }
  return { ok: true, sessionId: payload.sessionId };
}
