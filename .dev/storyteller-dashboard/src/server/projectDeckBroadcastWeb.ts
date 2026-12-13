/**
 * Companion Launch settlements waiting for Storyteller Broadcast on the Rolls strip.
 * First click shows the TTS overlay and applies any Deck queue; second click dismisses
 * and acknowledges the companion.
 *
 * When TTS is live, `gameState.projectLaunchBroadcasts` (JSON save) is the authority for
 * whether a Broadcast already completed. Companion `deckBroadcastAcked` is the offline fallback.
 */

import { dashboardTtsBridge } from "./ttsExecuteLua.js";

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
  readonly companionAcked: boolean;
  readonly queue: readonly Record<string, unknown>[];
  readonly showing: boolean;
};

/** @deprecated Prefer ProjectLaunchBroadcastPending. */
export type ProjectDeckBroadcastPending = ProjectLaunchBroadcastPending;

export type ProjectLaunchBroadcastSaveRecord = {
  readonly roomId?: string;
  readonly effectsApplied?: boolean;
  readonly dismissed?: boolean;
};

const showingSessionIds = new Set<string>();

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
    queue,
    showing: showingSessionIds.has(value.sessionId),
  };
}

export function markProjectLaunchBroadcastShowing(sessionId: string): void {
  showingSessionIds.add(sessionId);
}

export function clearProjectLaunchBroadcastShowing(sessionId: string): void {
  showingSessionIds.delete(sessionId);
}

export async function fetchPendingProjectDeckBroadcasts(): Promise<
  readonly ProjectLaunchBroadcastPending[]
> {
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

  const saveMap = await fetchProjectLaunchBroadcastSaveMap();
  if (saveMap) {
    return all.flatMap((row) => {
      const saved = saveMap[row.sessionId];
      if (saved?.dismissed === true) return [];
      if (saved?.effectsApplied === true) {
        // Save already broadcast effects; keep the strip lit until Dismiss is recorded in that save.
        showingSessionIds.add(row.sessionId);
        return [{ ...row, showing: true }];
      }
      return [row];
    });
  }

  // TTS offline: Companion ack is the only filter.
  return all.filter((row) => !row.companionAcked || showingSessionIds.has(row.sessionId));
}

/** Read save-backed Broadcast records from TTS. Null when the bridge is not usable. */
export async function fetchProjectLaunchBroadcastSaveMap(): Promise<
  Readonly<Record<string, ProjectLaunchBroadcastSaveRecord>> | null
> {
  const status = await dashboardTtsBridge.getBridgeStatus();
  if (!status.usable) return null;
  const script = "return GlobalDashboardProjectLaunchBroadcast([===[{\"statusOnly\":true}]===])";
  try {
    const result = await dashboardTtsBridge.executeLua(script);
    let parsed: { ok?: boolean; broadcasts?: Record<string, ProjectLaunchBroadcastSaveRecord> } | undefined;
    if (typeof result.returnValue === "string") {
      try {
        parsed = JSON.parse(result.returnValue) as typeof parsed;
      } catch {
        parsed = undefined;
      }
    } else if (result.returnValue && typeof result.returnValue === "object") {
      parsed = result.returnValue as typeof parsed;
    }
    if (!parsed || parsed.ok === false || !parsed.broadcasts || typeof parsed.broadcasts !== "object") {
      return {};
    }
    return parsed.broadcasts;
  } catch {
    return null;
  }
}

export async function acknowledgeProjectDeckBroadcast(sessionId: string): Promise<void> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(
    `${apiBase}/api/projects/${encodeURIComponent(sessionId)}/ack-broadcast`,
    {
      method: "POST",
      headers: {
        "x-host-secret": hostSecret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    },
  );
  const body = (await response.json()) as { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not acknowledge Launch broadcast (${response.status})`);
  }
}

export function buildProjectLaunchBroadcastLuaPayload(
  pending: ProjectLaunchBroadcastPending,
): Record<string, unknown> {
  return {
    sessionId: pending.sessionId,
    color: pending.color,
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
