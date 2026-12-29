/**
 * Companion Launch settlements waiting for Storyteller Broadcast on the Rolls strip.
 * First click shows the TTS overlay; Deck helpers, the first sheet mirror, and the Dashboard
 * push run in Lua after the overlay FadeIn. Dismiss hides the overlay, then pushes after FadeOut.
 *
 * Source of truth for “already Broadcast / effects applied / dismissed” is the TTS JSON
 * save (`gameState.projectLaunchBroadcasts`). Completion arrives via:
 *   - passive `<@DASHBOARD@>` topic `projectLaunchBroadcasts` (after show/dismiss / full UI refresh)
 *   - local cache updates when this Dashboard sends Broadcast / Dismiss
 * Never poll TTS / executeLua (and never timer-poll Companion lists for that reason).
 * Dashboard↔TTS: startup/connect + author actions only — see toronto-rising-dashboard.mdc.
 * Companion only supplies settlement payloads (who/what to show). Broadcast / Dismiss reuse
 * the last listed Companion row; Refresh (or mount / TTS push) rediscovers new Launches.
 * Already-Broadcast rows never stay in the Broadcast button list — they belong under open
 * projects / dismiss overlay.
 */

import {
  finishBroadcastFadeOut,
  noteBroadcastFadeOutStarted,
  noteBroadcastOverlayShowing,
} from "./broadcastFadeGate.js";
import { mirrorRevisionKey } from "./projectMirrorRevision.js";
import { ttsEventHub, type TtsPushEvent } from "./ttsEvents.js";

export type ProjectLaunchBroadcastPending = {
  readonly broadcastType?: "Minor" | "Spotlight" | "Cornerstone";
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
  readonly cardId?: string;
  readonly kind?: "launch" | "completed" | "rushFailure" | "rushAdvance" | "rushCompleted";
  readonly rusherLabel?: string;
  readonly rewards?: string;
  readonly completedOnLabel?: string | null;
  readonly delta?: number;
  readonly originalDie?: number;
  readonly newDie?: number;
  readonly originalEndDateLabel?: string | null;
  readonly newEndDateLabel?: string | null;
  readonly stakeLines?: readonly string[];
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
  readonly pending?: boolean;
  readonly presented?: boolean;
  readonly dismissed?: boolean;
};

export type ProjectLaunchBroadcastPhase = "ready" | "broadcasting" | "dismissed";

export type ProjectLaunchBroadcastCard = ProjectLaunchBroadcastPending & {
  readonly phase: ProjectLaunchBroadcastPhase;
  readonly needsWork?: boolean;
};

export type ProjectLaunchBroadcastFetch = {
  readonly sessions: readonly ProjectLaunchBroadcastPending[];
  readonly activeOverlays: readonly ProjectLaunchBroadcastOverlay[];
  readonly cards: readonly ProjectLaunchBroadcastCard[];
  readonly all: readonly ProjectLaunchBroadcastPending[];
};

export function launchBroadcastPhase(
  saved: ProjectLaunchBroadcastSaveRecord | undefined,
): ProjectLaunchBroadcastPhase {
  if (saved?.dismissed === true) return "dismissed";
  if (saved?.pending || (saved?.presented ?? saved?.effectsApplied) === true) return "broadcasting";
  return "ready";
}

const showingSessionIds = new Set<string>();

let montageRunning = false;
export function isMontageRunning(): boolean { return montageRunning; }
export function setMontageRunning(running: boolean): void {
  montageRunning = running;
  syncBroadcastFadeGate();
}

const syncBroadcastFadeGate = (): void => {
  noteBroadcastOverlayShowing(montageRunning || showingSessionIds.size > 0);
};

/** Passive mirror of TTS gameState.projectLaunchBroadcasts — never filled by polling. */
let saveCache: Record<string, ProjectLaunchBroadcastSaveRecord> = {};

/**
 * True after a successful passive push or statusOnly hydrate for this load.
 * Cleared on TTS `reload` so the next list can one-shot hydrate again.
 */
let saveCacheSynced = false;
let saveCacheHydrateInFlight: Promise<void> | null = null;

let passiveBound = false;
let onSaveCacheChanged: (() => void) | null = null;

/** Last Companion pending-broadcast list. Click uses this; Refresh / mount / push refill it. */
let lastPendingBySession = new Map<string, ProjectLaunchBroadcastPending>();
let completionSaveCache: Record<string, ProjectLaunchBroadcastSaveRecord> = {};
let rushSaveCache: Record<string, ProjectLaunchBroadcastSaveRecord> = {};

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

/** NPC projects surface as dated events on the Rolls due list, not as Broadcast cards. */
export function isNpcProjectBroadcast(row: Pick<ProjectLaunchBroadcastPending, "charKey">): boolean {
  return row.charKey === "npc";
}

function normalizePending(row: unknown): ProjectLaunchBroadcastPending | null {
  if (!row || typeof row !== "object") return null;
  const value = row as Record<string, unknown>;
  if (typeof value.sessionId !== "string" || !value.sessionId) return null;
  const lifecycle = value.kind === "completed" || value.kind === "rushFailure"
    || value.kind === "rushAdvance" || value.kind === "rushCompleted";
  const cardId = typeof value.cardId === "string" && value.cardId ? value.cardId : value.sessionId;
  const roomId = typeof value.roomId === "string" && value.roomId ? value.roomId : (lifecycle ? cardId : "");
  const color = typeof value.color === "string" && value.color ? value.color : (lifecycle ? "Black" : "");
  const rollId = typeof value.rollId === "string" && value.rollId ? value.rollId : (lifecycle ? cardId : "");
  if (!roomId || !color || !rollId) return null;
  const settlement = value.settlement === "collapsed" ? "collapsed" : "launched";
  const queue = Array.isArray(value.queue) ? (value.queue as readonly Record<string, unknown>[]) : [];
  const initialMargin = typeof value.initialMargin === "number" && Number.isFinite(value.initialMargin)
    ? value.initialMargin
    : (typeof value.margin === "number" && Number.isFinite(value.margin) ? value.margin : 0);
  return {
    sessionId: value.sessionId,
    broadcastType: value.broadcastType === "Minor" || value.broadcastType === "Cornerstone"
      ? value.broadcastType : "Spotlight",
    charKey: typeof value.charKey === "string" ? value.charKey : "",
    label: typeof value.label === "string" ? value.label : "Project",
    roomId,
    color,
    rollId,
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
    showing: showingSessionIds.has(typeof value.cardId === "string" && value.cardId ? value.cardId : value.sessionId),
    ...(typeof value.cardId === "string" && value.cardId ? { cardId: value.cardId } : {}),
    ...(value.kind === "completed" || value.kind === "rushFailure" || value.kind === "rushAdvance" || value.kind === "rushCompleted"
      ? { kind: value.kind }
      : {}),
    ...(typeof value.rusherLabel === "string" ? { rusherLabel: value.rusherLabel } : {}),
    ...(typeof value.rewards === "string" ? { rewards: value.rewards } : {}),
    ...(typeof value.completedOnLabel === "string" ? { completedOnLabel: value.completedOnLabel } : {}),
    ...(typeof value.delta === "number" ? { delta: value.delta } : {}),
    ...(typeof value.originalDie === "number" ? { originalDie: value.originalDie } : {}),
    ...(typeof value.newDie === "number" ? { newDie: value.newDie } : {}),
    ...(typeof value.originalEndDateLabel === "string" ? { originalEndDateLabel: value.originalEndDateLabel } : {}),
    ...(typeof value.newEndDateLabel === "string" ? { newEndDateLabel: value.newEndDateLabel } : {}),
    ...(Array.isArray(value.stakeLines) ? { stakeLines: value.stakeLines.filter((line): line is string => typeof line === "string") } : {}),
  };
}

function pendingKey(row: ProjectLaunchBroadcastPending): string {
  return row.cardId || row.sessionId;
}

/** Launch records alone release sheet sync. Use the same save map and key before and after a TTS push. */
function recordLocation(id: string) {
  const row = lastPendingBySession.get(id);
  if (row?.kind === "completed") return { map: completionSaveCache, key: row.sessionId };
  if (row?.kind && row.kind !== "launch") return { map: rushSaveCache, key: id };
  return { map: saveCache, key: id };
}

export function markProjectLaunchBroadcastShowing(sessionId: string): void {
  showingSessionIds.add(sessionId);
  syncBroadcastFadeGate();
}

export function clearProjectLaunchBroadcastShowing(sessionId: string): void {
  showingSessionIds.delete(sessionId);
  syncBroadcastFadeGate();
}

export function noteBroadcastApplied(
  sessionId: string,
  roomId?: string,
  opts?: { notify?: boolean },
): void {
  if (!sessionId) return;
  const { map, key } = recordLocation(sessionId);
  const resolvedRoomId = roomId || map[key]?.roomId;
  map[key] = {
    ...(resolvedRoomId ? { roomId: resolvedRoomId } : {}),
    // A click can change the card immediately. Only TTS confirms settlement.
    pending: true,
    effectsApplied: map[key]?.effectsApplied === true,
    dismissed: false,
  };
  showingSessionIds.add(sessionId);
  syncBroadcastFadeGate();
  if (opts?.notify !== false) onSaveCacheChanged?.();
}

export function noteBroadcastDismissed(
  sessionId: string,
  opts?: { notify?: boolean; waitForFade?: boolean },
): void {
  if (!sessionId) return;
  const { map, key } = recordLocation(sessionId);
  map[key] = { ...map[key], dismissed: true };
  showingSessionIds.delete(sessionId);
  if (opts?.waitForFade || showingSessionIds.size === 0) {
    noteBroadcastFadeOutStarted(Date.now(), opts?.waitForFade);
  } else {
    syncBroadcastFadeGate();
  }
  if (opts?.notify !== false) onSaveCacheChanged?.();
}

export function broadcastSaveRecord(
  sessionId: string,
): ProjectLaunchBroadcastSaveRecord | undefined {
  const { map, key } = recordLocation(sessionId);
  return map[key];
}

export function restoreBroadcastSaveRecord(
  sessionId: string,
  prior: ProjectLaunchBroadcastSaveRecord | undefined,
): void {
  if (!sessionId) return;
  const { map, key } = recordLocation(sessionId);
  if (!prior) {
    delete map[key];
    showingSessionIds.delete(sessionId);
  } else {
    map[key] = prior;
    if (launchBroadcastPhase(prior) === "broadcasting") {
      showingSessionIds.add(sessionId);
    } else {
      showingSessionIds.delete(sessionId);
    }
  }
  syncBroadcastFadeGate();
  onSaveCacheChanged?.();
}

export function cachedPendingBroadcast(
  sessionId: string,
): ProjectLaunchBroadcastPending | undefined {
  return lastPendingBySession.get(sessionId);
}

export function rememberPendingBroadcasts(
  rows: readonly ProjectLaunchBroadcastPending[],
): void {
  lastPendingBySession = new Map(rows.map((row) => [pendingKey(row), row]));
}

function addShowingIfActive(
  id: string,
  row: ProjectLaunchBroadcastSaveRecord | undefined,
): void {
  if (!id || !row) return;
  if (launchBroadcastPhase(row) === "broadcasting") {
    showingSessionIds.add(id);
  }
}

/** Rebuild overlay-showing ids from Launch, completion, and Rush save maps. */
function rebuildShowingSessionIds(): void {
  showingSessionIds.clear();
  for (const [sessionId, row] of Object.entries(saveCache)) {
    addShowingIfActive(sessionId, row);
  }
  for (const [sessionId, row] of Object.entries(completionSaveCache)) {
    if (launchBroadcastPhase(row) === "broadcasting") {
      showingSessionIds.add(sessionId);
      showingSessionIds.add(`${sessionId}:completed`);
    }
  }
  for (const [cardId, row] of Object.entries(rushSaveCache)) {
    addShowingIfActive(cardId, row);
  }
  for (const row of lastPendingBySession.values()) {
    addShowingIfActive(pendingKey(row), broadcastSaveRecord(pendingKey(row)));
  }
  syncBroadcastFadeGate();
}

export function replaceBroadcastSaveCache(
  map: Readonly<Record<string, ProjectLaunchBroadcastSaveRecord>>,
): void {
  saveCache = { ...map };
  saveCacheSynced = true;
  rebuildShowingSessionIds();
  onSaveCacheChanged?.();
}

export function clearBroadcastSaveCache(): void {
  montageRunning = false;
  finishBroadcastFadeOut();
  saveCache = {};
  completionSaveCache = {};
  rushSaveCache = {};
  saveCacheSynced = false;
  showingSessionIds.clear();
  syncBroadcastFadeGate();
}

function parseSaveMap(raw: unknown): Record<string, ProjectLaunchBroadcastSaveRecord> {
  const next: Record<string, ProjectLaunchBroadcastSaveRecord> = {};
  if (!raw || typeof raw !== "object") return next;
  for (const [id, row] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || !row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    next[id] = {
      ...(typeof record.roomId === "string" ? { roomId: record.roomId } : {}),
      effectsApplied: record.effectsApplied === true,
      ...(typeof record.presented === "boolean" ? { presented: record.presented } : {}),
      dismissed: record.dismissed === true,
    };
  }
  return next;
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
  const data = event.data as {
    phase?: string;
    montage?: boolean;
    broadcasts?: unknown;
    completionBroadcasts?: unknown;
    rushBroadcasts?: unknown;
  };
  const broadcasts = data.broadcasts;
  if (!broadcasts || typeof broadcasts !== "object") return;
  if (typeof data.montage === "boolean") montageRunning = data.montage;
  if (data.phase === "hidden" || data.phase === "failed") finishBroadcastFadeOut();
  completionSaveCache = parseSaveMap(data.completionBroadcasts);
  rushSaveCache = parseSaveMap(data.rushBroadcasts);
  replaceBroadcastSaveCache(parseSaveMap(broadcasts));
}

/** Wire passive TTS console pushes. Safe to call once at Dashboard server boot. */
export function bindProjectLaunchBroadcastPassive(): void {
  if (passiveBound) return;
  passiveBound = true;
  ttsEventHub.addListener(onPassivePush);
  // Apply any topic already in the hub (e.g. push arrived before this bind).
  for (const event of ttsEventHub.cached()) {
    onPassivePush(event);
  }
}

function broadcastsFromStatusOnlyReturn(returnValue: unknown): Record<string, ProjectLaunchBroadcastSaveRecord> | null {
  let parsed: unknown = returnValue;
  if (typeof returnValue === "string") {
    try {
      parsed = JSON.parse(returnValue) as unknown;
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object") return null;
  const row = parsed as {
    montage?: boolean;
    ok?: boolean;
    broadcasts?: unknown;
    completionBroadcasts?: unknown;
    rushBroadcasts?: unknown;
  };
  if (row.ok === false) return null;
  if (!row.broadcasts || typeof row.broadcasts !== "object") return null;
  montageRunning = row.montage === true;
  completionSaveCache = parseSaveMap(row.completionBroadcasts);
  rushSaveCache = parseSaveMap(row.rushBroadcasts);
  return parseSaveMap(row.broadcasts);
}

/**
 * One-shot: read the save-backed Broadcast map via Global statusOnly.
 * Used on bridge connect and when the Broadcast list is fetched before any passive push arrived.
 * Publishes through the same hub path as a tagged console print so SSE clients refetch.
 * Not a poll — at most once per load until `reload` clears the sync flag.
 */
export async function requestProjectLaunchBroadcastResync(manual = false): Promise<void> {
  bindProjectLaunchBroadcastPassive();
  const { dashboardTtsBridge } = await import("./ttsExecuteLua.js");
  // GlobalDashboardProjectLaunchBroadcast — do not require("dashboard.push") from executeLua
  // (require is nil in that sandbox; DashPush may also be missing until Save & Play).
  const result = await dashboardTtsBridge.executeLua(
    'return type(GlobalDashboardProjectLaunchBroadcast)=="function" and GlobalDashboardProjectLaunchBroadcast([==[{"statusOnly":true}]==]) or [[{"ok":false,"error":"GlobalDashboardProjectLaunchBroadcast missing"}]]',
    { bypassBroadcastHold: manual },
  );
  if (result.error || result.timedOut) {
    throw new Error(result.error || "Project Launch Broadcast statusOnly timed out");
  }
  const broadcasts = broadcastsFromStatusOnlyReturn(result.returnValue);
  if (!broadcasts) {
    throw new Error("Project Launch Broadcast statusOnly returned no map");
  }
  // Same path as a tagged console push: fill saveCache + SSE so Rolls reloads.
  ttsEventHub.publish({
    topic: "projectLaunchBroadcasts",
    data: {
      broadcasts,
      completionBroadcasts: completionSaveCache,
      rushBroadcasts: rushSaveCache,
    },
  });
}

/**
 * If this load has no Broadcast map yet, one statusOnly hydrate (policy: view needs missing data).
 * No timer; concurrent callers share one in-flight promise; success sticks until `reload`.
 */
export async function ensureBroadcastSaveCacheFromTts(): Promise<void> {
  if (saveCacheSynced) return;
  if (saveCacheHydrateInFlight) {
    await saveCacheHydrateInFlight;
    return;
  }
  saveCacheHydrateInFlight = (async () => {
    try {
      const { dashboardTtsBridge } = await import("./ttsExecuteLua.js");
      const status = await dashboardTtsBridge.getBridgeStatus();
      if (!status.usable) return;
      await requestProjectLaunchBroadcastResync();
    } catch (error: unknown) {
      console.warn(
        "[dashboard] projectLaunchBroadcasts list hydrate skipped:",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      saveCacheHydrateInFlight = null;
    }
  })();
  await saveCacheHydrateInFlight;
}

export async function fetchPendingProjectDeckBroadcasts(): Promise<ProjectLaunchBroadcastFetch> {
  bindProjectLaunchBroadcastPassive();
  // Connect-time resync is easy to miss; hydrate once when the strip actually lists.
  await ensureBroadcastSaveCacheFromTts();

  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/projects/pending-broadcast`, {
    headers: { "x-host-secret": hostSecret },
  });
  const body = (await response.json()) as { sessions?: unknown[]; events?: unknown[]; error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not list pending Launch broadcasts (${response.status})`);
  }
  const launchRows = (body.sessions ?? []).flatMap((row) => {
    const pending = normalizePending(row);
    return pending && !isNpcProjectBroadcast(pending) ? [pending] : [];
  });
  const eventRows = (body.events ?? []).flatMap((row) => {
    const pending = normalizePending(row);
    return pending && !isNpcProjectBroadcast(pending) ? [pending] : [];
  });
  const all = [...launchRows, ...eventRows];
  rememberPendingBroadcasts(all);

  const bySession = new Map(launchRows.map((row) => [row.sessionId, row]));
  const sessions: ProjectLaunchBroadcastPending[] = [];
  const cards: ProjectLaunchBroadcastCard[] = [];
  for (const row of all) {
    const saved = broadcastSaveRecord(pendingKey(row));
    const needsWork = (row.kind ?? "launch") === "launch" && saved?.effectsApplied !== true;
    // Reclassifying an already displayed Minor must not strand its unpaid effects.
    const phase = row.broadcastType !== "Minor" && needsWork && saved?.presented && saved.dismissed
      ? "ready" : launchBroadcastPhase(saved);
    cards.push({ ...row, phase, needsWork });
    // TTS save only — Companion deckBroadcastAcked must not hide Broadcast after File→Load of an older save.
    if (phase === "ready") sessions.push(row);
  }

  rebuildShowingSessionIds();
  const activeOverlays: ProjectLaunchBroadcastOverlay[] = [];
  for (const [sessionId, saved] of Object.entries(saveCache)) {
    if (launchBroadcastPhase(saved) !== "broadcasting") continue;
    const fromCompanion = bySession.get(sessionId);
    activeOverlays.push({
      sessionId,
      charKey: fromCompanion?.charKey ?? "",
      label: fromCompanion?.label ?? "Project Launch",
      playerLabel: fromCompanion?.playerLabel ?? "",
    });
  }
  for (const row of all) {
    if ((row.kind ?? "launch") === "launch") continue;
    const saved = broadcastSaveRecord(pendingKey(row));
    if (launchBroadcastPhase(saved) !== "broadcasting") continue;
    activeOverlays.push({
      sessionId: pendingKey(row),
      charKey: row.charKey,
      label: row.label,
      playerLabel: row.playerLabel,
    });
  }

  return { sessions, activeOverlays, cards, all };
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
  if (pending.kind && pending.kind !== "launch") {
    return {
      kind: pending.kind,
      broadcastType: pending.broadcastType,
      cardId: pending.cardId || pending.sessionId,
      sessionId: pending.sessionId,
      color: pending.color,
      charKey: pending.charKey,
      roomId: pending.roomId,
      playerLabel: pending.playerLabel,
      label: pending.label,
      rusherLabel: pending.rusherLabel,
      completedOnLabel: pending.completedOnLabel,
      delta: pending.delta,
      originalDie: pending.originalDie,
      newDie: pending.newDie,
      originalEndDateLabel: pending.originalEndDateLabel,
      newEndDateLabel: pending.newEndDateLabel,
      ...(pending.kind === "rushFailure" ? { stakeLines: pending.stakeLines ?? [] } : {}),
      ...(pending.kind === "completed" || pending.kind === "rushCompleted" ? { rewards: pending.rewards ?? "" } : {}),
    };
  }
  return {
    sessionId: pending.sessionId,
    broadcastType: pending.broadcastType,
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
    sheetSync: pending.sheetSync
      ? {
        ...pending.sheetSync,
        mirrorRevision: mirrorRevisionKey(
          typeof pending.sheetSync.revision === "string" ? pending.sheetSync.revision : undefined,
        ),
      }
      : null,
  };
}

/** Resolve the listed Companion row for Broadcast. Refetch only when the list cache is empty. */
export async function pendingBroadcastForApply(
  sessionId: string,
): Promise<ProjectLaunchBroadcastPending | undefined> {
  const cached = cachedPendingBroadcast(sessionId);
  if (cached && !isNpcProjectBroadcast(cached)) return cached;
  const fetched = await fetchPendingProjectDeckBroadcasts();
  return fetched.all.find((row) => (row.cardId || row.sessionId) === sessionId);
}

export type MinorCommand = "play" | "apply" | "single";

/** Preserve the strip order. The browser supplies keys only, never gameplay data. */
export function minorCommand(action: MinorCommand, keys: unknown): Record<string, unknown> {
  if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length) {
    throw new Error("Select one or more different Minor Project cards.");
  }
  const cards = keys.map((key: unknown) => {
    const row = typeof key === "string" ? cachedPendingBroadcast(key) : undefined;
    if (!row || row.broadcastType !== "Minor" || isNpcProjectBroadcast(row)) {
      throw new Error("The Minor Project list changed. Refresh the Dashboard and try again.");
    }
    const payload = buildProjectLaunchBroadcastLuaPayload(row);
    if (action === "apply") return payload;
    // Even a manual replay carries no sheet data or actionable Deck helpers.
    delete payload.sheetSync;
    if (Array.isArray(payload.queue)) {
      payload.queue = payload.queue.map(({ listDisplay, broadcastMsg, styles }) => ({ listDisplay, broadcastMsg, styles }));
    }
    return payload;
  });
  return { bundleAction: action, cards };
}
