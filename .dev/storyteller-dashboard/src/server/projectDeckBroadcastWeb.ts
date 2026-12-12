/**
 * Companion ongoing projects whose Deck of Complications queue still needs a
 * manual Storyteller Broadcast click on the Dashboard Rolls strip.
 */

export type ProjectDeckBroadcastPending = {
  readonly sessionId: string;
  readonly charKey: string;
  readonly label: string;
  readonly roomId: string;
  readonly color: string;
  readonly rollId: string;
  readonly rollType: string;
  readonly playerLabel: string;
  readonly margin: number;
  readonly finalTotal: number | null;
  readonly queue: readonly Record<string, unknown>[];
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .dev/storyteller-dashboard/.env to broadcast Deck results.`,
    );
  }
  return value;
}

function normalizePending(row: unknown): ProjectDeckBroadcastPending | null {
  if (!row || typeof row !== "object") return null;
  const value = row as Record<string, unknown>;
  if (typeof value.sessionId !== "string" || !value.sessionId) return null;
  if (typeof value.roomId !== "string" || !value.roomId) return null;
  if (typeof value.color !== "string" || !value.color) return null;
  if (typeof value.rollId !== "string" || !value.rollId) return null;
  if (!Array.isArray(value.queue) || value.queue.length === 0) return null;
  return {
    sessionId: value.sessionId,
    charKey: typeof value.charKey === "string" ? value.charKey : "",
    label: typeof value.label === "string" ? value.label : "Project",
    roomId: value.roomId,
    color: value.color,
    rollId: value.rollId,
    rollType: typeof value.rollType === "string" && value.rollType ? value.rollType : "project-launch",
    playerLabel: typeof value.playerLabel === "string" ? value.playerLabel : "",
    margin: typeof value.margin === "number" && Number.isFinite(value.margin) ? value.margin : 0,
    finalTotal: typeof value.finalTotal === "number" && Number.isFinite(value.finalTotal)
      ? value.finalTotal
      : null,
    queue: value.queue as readonly Record<string, unknown>[],
  };
}

export async function fetchPendingProjectDeckBroadcasts(): Promise<
  readonly ProjectDeckBroadcastPending[]
> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/projects/pending-broadcast`, {
    headers: { "x-host-secret": hostSecret },
  });
  const body = (await response.json()) as { sessions?: unknown[]; error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not list pending Deck broadcasts (${response.status})`);
  }
  return (body.sessions ?? []).flatMap((row) => {
    const pending = normalizePending(row);
    return pending ? [pending] : [];
  });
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
    throw new Error(body.error || `Could not acknowledge Deck broadcast (${response.status})`);
  }
}
