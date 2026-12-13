/**
 * Companion Launch settlements waiting for Storyteller Broadcast on the Rolls strip.
 * First click shows the TTS overlay and applies any Deck queue; dismiss hides the overlay.
 *
 * Source of truth for “already Broadcast / effects applied / dismissed” is the TTS JSON
 * save (`gameState.projectLaunchBroadcasts`). Completion arrives via:
 *   - passive `<@DASHBOARD@>` topic `projectLaunchBroadcasts` (after show/dismiss / full UI refresh)
 *   - local cache updates when this Dashboard’s own apply/dismiss executeLua succeeds
 *   - one-shot statusOnly hydrate on cold start (empty cache before any passive push)
 * Companion only supplies settlement payloads (who/what to show). Already-Broadcast rows
 * never stay in the Broadcast button list — they belong under open projects / dismiss overlay.
 */

import { dashboardTtsBridge } from "./ttsExecuteLua.js";
import { ttsEventHub, type TtsPushEvent } from "./ttsEvents.js";

export type ProjectLaunchBroadcastPending = {
  readonly sessionId: string;
  readonly charKey: string;
  readonly label: string;
  readonly roomId: string;
  readonly color: string;
  readonly rollId: string;
  readonly rollType: string;
  readonly playerLabel: string;
  readonly initialMargin: number;
  readonly initialOutcome: string;
  readonly deckPlayed: boolean;
  readonly deckScore: number | null;
  readonly adjustedMargin: number | null;
  readonly adjustedOutcome: string | null;
  readonly startDateLabel: string | null;
  readonly endDateLabel: string | null;
  readonly settlement: "launched" | "collapsed";
  readonly completedAlready: boolean;
  /** Companion already released sheet-sync after a prior Broadcast. */
  readonly companionAcked: boolean;
  /** First Page 5 / stake-dot upsert; present when settlement is launched and sheet-eligible. */
  readonly sheetSync: Record<string, unknown> | null;
  readonly queue: readonly Record<string, unknown>[];
  readonly showing: boolean;
};

/** @deprecated Prefer ProjectLaunchBroadcastPending. */
export type ProjectDeckBroadcastPending = ProjectLaunchBroadcastPending;

/** Overlay still up after Broadcast — Dismiss only (not a Broadcast candidate). */
export type ProjectLaunchBroadcastOverlay = {
  readonly sessionId: string;
  readonly charKey: string;
  readonly label: string;
  readonly playerLabel: string;
};

export type ProjectLaunchBroadcastSaveRecord = {
  readonly roomId?: string;
  readonly effectsApplied?: boolean;
  readonly dismissed?: boolean;
};

export type ProjectLaunchBroadcastFetch = {
  readonly sessions: readonly ProjectLaunchBroadcastPending[];
  readonly activeOverlays: readonly ProjectLaunchBroadcastOverlay[];
};

const showingSessionIds = new Set<string>();

/** Passive mirror of TTS gameState.projectLaunchBroadcasts — never filled by polling. */
let saveCache: Record<string, ProjectLaunchBroadcastSaveRecord> = {};

/** True after passive push, local note, or one-shot statusOnly hydrate. */
let saveCacheHydrated = false;

let passiveBound = false;
let onSaveCacheChanged: (() => void) | null = null;
let hydrateInFlight: Promise<void> | null = null;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .dev/storyteller-dashboard/.env to broadcast Launch results.`,
    );
  }
  return value;
}

function asOutcome(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function normalizePending(row: unknown): ProjectLaunchBroadcastPending | null {
  if (!row || typeof row !== "object") return null;
  const value = row as Record<string, unknown>;
  if (typeof value.sessionId !== "string" || !value.sessionId) return null;
  if (typeof value.roomId !== "string" || !value.roomId) return null;
  if (typeof value.color !== "string" || !value.color) return null;
  if (typeof value.rollId !== "string" || !value.rollId) return null;
  const settlement = value.settlement === "collapsed" ? "collapsed" : "launched";
  const queue = Array.isArray(value.queue) ? (value.queue as readonly Record<string, unknown>[]) : [];
  const initialMargin = typeof value.initialMargin === "number" && Number.isFinite(value.initialMargin)
    ? value.initialMargin
    : (typeof value.margin === "number" && Number.isFinite(value.margin) ? value.margin : 0);
  return {
    sessionId: value.sessionId,
    charKey: typeof value.charKey === "string" ? value.charKey : "",
    label: typeof value.label === "string" ? value.label : "Project",
    roomId: value.roomId,
    color: value.color,
    rollId: value.rollId,
    rollType: typeof value.rollType === "string" && value.rollType ? value.rollType : "project-launch",
    playerLabel: typeof value.playerLabel === "string" ? value.playerLabel : "",
    initialMargin,
    initialOutcome: asOutcome(value.initialOutcome, settlement === "collapsed" ? "FAILURE" : "WIN"),
    deckPlayed: value.deckPlayed === true || queue.length > 0,
    deckScore: typeof value.deckScore === "number" && Number.isFinite(value.deckScore)
      ? value.deckScore
      : null,
    adjustedMargin: typeof value.adjustedMargin === "number" && Number.isFinite(value.adjustedMargin)
      ? value.adjustedMargin
      : (typeof value.finalTotal === "number" && Number.isFinite(value.finalTotal) ? value.finalTotal : null),
    adjustedOutcome: typeof value.adjustedOutcome === "string" ? value.adjustedOutcome : null,
    startDateLabel: typeof value.startDateLabel === "string" ? value.startDateLabel : null,
    endDateLabel: typeof value.endDateLabel === "string" ? value.endDateLabel : null,
    settlement,
    completedAlready: value.completedAlready === true,
    companionAcked: value.companionAcked === true,
    sheetSync: value.sheetSync && typeof value.sheetSync === "object" && !Array.isArray(value.sheetSync)
      ? (value.sheetSync as Record<string, unknown>)
      : null,
    queue,
    showing: showingSessionIds.has(value.sessionId),
  };
}

function parseStatusBroadcasts(returnValue: unknown): Record<string, ProjectLaunchBroadcastSaveRecord> | null {
  let payload: unknown = returnValue;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== "object") return null;
  const root = payload as { ok?: boolean; broadcasts?: unknown };
  if (root.ok === false) return null;
  if (!root.broadcasts || typeof root.broadcasts !== "object") return {};
  const next: Record<string, ProjectLaunchBroadcastSaveRecord> = {};
  for (const [sessionId, row] of Object.entries(root.broadcasts as Record<string, unknown>)) {
    if (!sessionId || !row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    next[sessionId] = {
      ...(typeof record.roomId === "string" ? { roomId: record.roomId } : {}),
      effectsApplied: record.effectsApplied === true,
      dismissed: record.dismissed === true,
    };
  }
  return next;
}

/**
 * One-shot cold-start read of gameState.projectLaunchBroadcasts.
 * Not a poll — runs only until the first successful hydrate / passive push / local note.
 */
async function hydrateBroadcastSaveCacheOnce(): Promise<void> {
  if (saveCacheHydrated) return;
  if (hydrateInFlight) {
    await hydrateInFlight;
    return;
  }
  hydrateInFlight = (async () => {
    if (saveCacheHydrated) return;
    const bridge = await dashboardTtsBridge.getBridgeStatus();
    if (!bridge.usable) return;
    const payloadJson = JSON.stringify({ statusOnly: true });
    let delimiter = "===";
    while (payloadJson.includes(`]${delimiter}]`)) delimiter += "=";
    const script = `return GlobalDashboardProjectLaunchBroadcast([${delimiter}[${payloadJson}]${delimiter}])`;
    const result = await dashboardTtsBridge.executeLua(script);
    if (result.error || result.timedOut) return;
    const map = parseStatusBroadcasts(result.returnValue);
    if (!map) return;
    replaceBroadcastSaveCache(map);
  })().finally(() => {
    hydrateInFlight = null;
  });
  await hydrateInFlight;
}

export function markProjectLaunchBroadcastShowing(sessionId: string): void {
  showingSessionIds.add(sessionId);
}

export function clearProjectLaunchBroadcastShowing(sessionId: string): void {
  showingSessionIds.delete(sessionId);
}

export function noteBroadcastApplied(sessionId: string, roomId?: string): void {
  if (!sessionId) return;
  const resolvedRoomId = typeof roomId === "string" && roomId
    ? roomId
    : saveCache[sessionId]?.roomId;
  saveCache = {
    ...saveCache,
    [sessionId]: {
      ...(typeof resolvedRoomId === "string" ? { roomId: resolvedRoomId } : {}),
      effectsApplied: true,
      dismissed: false,
    },
  };
  showingSessionIds.add(sessionId);
  saveCacheHydrated = true;
  onSaveCacheChanged?.();
}

export function noteBroadcastDismissed(sessionId: string): void {
  if (!sessionId) return;
  const prior = saveCache[sessionId];
  saveCache = {
    ...saveCache,
    [sessionId]: {
      ...(typeof prior?.roomId === "string" ? { roomId: prior.roomId } : {}),
      effectsApplied: true,
      dismissed: true,
    },
  };
  showingSessionIds.delete(sessionId);
  saveCacheHydrated = true;
}

export function replaceBroadcastSaveCache(
  map: Readonly<Record<string, ProjectLaunchBroadcastSaveRecord>>,
): void {
  saveCache = { ...map };
  showingSessionIds.clear();
  for (const [sessionId, row] of Object.entries(saveCache)) {
    if (row.effectsApplied === true && row.dismissed !== true) {
      showingSessionIds.add(sessionId);
    }
  }
  saveCacheHydrated = true;
  onSaveCacheChanged?.();
}

export function clearBroadcastSaveCache(): void {
  saveCache = {};
  showingSessionIds.clear();
  saveCacheHydrated = false;
}

/** Session ids whose TTS save record already has Broadcast effects applied (including dismissed). */
export function listEffectsAppliedSessionIds(): readonly string[] {
  return Object.entries(saveCache)
    .filter(([, row]) => row.effectsApplied === true)
    .map(([sessionId]) => sessionId);
}

/** Dashboard boot / passive push: release Companion sheet-sync for Broadcast-complete rows. */
export function setBroadcastSaveCacheListener(listener: (() => void) | null): void {
  onSaveCacheChanged = listener;
}

function onPassivePush(event: TtsPushEvent): void {
  if (event.topic === "reload") {
    clearBroadcastSaveCache();
    return;
  }
  if (event.topic !== "projectLaunchBroadcasts") return;
  if (!event.data || typeof event.data !== "object") return;
  const broadcasts = (event.data as { broadcasts?: unknown }).broadcasts;
  if (!broadcasts || typeof broadcasts !== "object") return;
  const next: Record<string, ProjectLaunchBroadcastSaveRecord> = {};
  for (const [sessionId, row] of Object.entries(broadcasts as Record<string, unknown>)) {
    if (!sessionId || !row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    next[sessionId] = {
      ...(typeof record.roomId === "string" ? { roomId: record.roomId } : {}),
      effectsApplied: record.effectsApplied === true,
      dismissed: record.dismissed === true,
    };
  }
  replaceBroadcastSaveCache(next);
}

/** Wire passive TTS console pushes. Safe to call once at Dashboard server boot. */
export function bindProjectLaunchBroadcastPassive(): void {
  if (passiveBound) return;
  passiveBound = true;
  ttsEventHub.addListener(onPassivePush);
}

export async function fetchPendingProjectDeckBroadcasts(): Promise<ProjectLaunchBroadcastFetch> {
  bindProjectLaunchBroadcastPassive();
  await hydrateBroadcastSaveCacheOnce();

  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/projects/pending-broadcast`, {
    headers: { "x-host-secret": hostSecret },
  });
  const body = (await response.json()) as { sessions?: unknown[]; error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not list pending Launch broadcasts (${response.status})`);
  }
  const all = (body.sessions ?? []).flatMap((row) => {
    const pending = normalizePending(row);
    return pending ? [pending] : [];
  });

  const bySession = new Map(all.map((row) => [row.sessionId, row]));
  const sessions: ProjectLaunchBroadcastPending[] = [];
  for (const row of all) {
    const saved = saveCache[row.sessionId];
    // Already Broadcast in TTS save — never offer Broadcast again.
    if (saved?.effectsApplied === true || saved?.dismissed === true) continue;
    // Companion ack after a prior Broadcast (cache miss / TTS offline) — same rule.
    if (!saved && row.companionAcked) continue;
    sessions.push(row);
  }

  const activeOverlays: ProjectLaunchBroadcastOverlay[] = [];
  for (const [sessionId, saved] of Object.entries(saveCache)) {
    if (saved.effectsApplied !== true || saved.dismissed === true) continue;
    showingSessionIds.add(sessionId);
    const fromCompanion = bySession.get(sessionId);
    activeOverlays.push({
      sessionId,
      charKey: fromCompanion?.charKey ?? "",
      label: fromCompanion?.label ?? "Project Launch",
      playerLabel: fromCompanion?.playerLabel ?? "",
    });
  }

  return { sessions, activeOverlays };
}

/** Tell Companion sheet-sync may run (after Broadcast). Does not decide TTS Broadcast completion. */
export async function releaseCompanionSheetMirror(sessionId: string): Promise<void> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(
    `${apiBase}/api/projects/${encodeURIComponent(sessionId)}/ack-broadcast`,
    {
      method: "POST",
      headers: { "x-host-secret": hostSecret },
    },
  );
  const body = (await response.json()) as { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not release Companion sheet sync (${response.status})`);
  }
}

export function buildProjectLaunchBroadcastLuaPayload(
  pending: ProjectLaunchBroadcastPending,
): Record<string, unknown> {
  return {
    sessionId: pending.sessionId,
    color: pending.color,
    charKey: pending.charKey,
    rollId: pending.rollId,
    rollType: pending.rollType,
    roomId: pending.roomId,
    playerLabel: pending.playerLabel,
    label: pending.label,
    initialMargin: pending.initialMargin,
    initialOutcome: pending.initialOutcome,
    deckPlayed: pending.deckPlayed,
    deckScore: pending.deckScore,
    adjustedMargin: pending.adjustedMargin,
    adjustedOutcome: pending.adjustedOutcome,
    startDateLabel: pending.startDateLabel,
    endDateLabel: pending.endDateLabel,
    settlement: pending.settlement,
    completedAlready: pending.completedAlready,
    queue: pending.queue,
  };
}
