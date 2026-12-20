/** Keep Launch Broadcast cards in first-seen order; new rows append, removals shift the rest up. */
export const stableLaunchBroadcastOrder = (
  previous: readonly string[],
  incoming: readonly string[],
): string[] => {
  const incomingSet = new Set(incoming);
  const kept = previous.filter((id) => incomingSet.has(id));
  const keptSet = new Set(kept);
  return [...kept, ...incoming.filter((id) => !keptSet.has(id))];
};

export type LaunchBroadcastResultClass = "failure" | "win" | "critical";

/** Deck-adjusted outcome wins when the Complications deck was played. */
export const launchBroadcastOutcome = (row: {
  readonly deckPlayed?: boolean;
  readonly initialOutcome?: string;
  readonly adjustedOutcome?: string | null;
}): string => (
  row.deckPlayed
    ? (row.adjustedOutcome || row.initialOutcome || "")
    : (row.initialOutcome || "")
);

export const launchBroadcastResultClass = (outcome: string): LaunchBroadcastResultClass => {
  const text = outcome.trim().toUpperCase();
  if (text.includes("CRITICAL")) return "critical";
  if (text.includes("FAIL")) return "failure";
  return "win";
};

export const launchBroadcastProjectResult = (row: {
  readonly settlement: "launched" | "collapsed";
  readonly completedAlready?: boolean;
}): "COLLAPSED" | "COMPLETED" | "LAUNCHED" => {
  if (row.settlement === "collapsed") return "COLLAPSED";
  if (row.completedAlready) return "COMPLETED";
  return "LAUNCHED";
};

export const lifecycleBroadcastOutcome = (row: {
  readonly kind?: string;
  readonly completedOnLabel?: string | null;
  readonly delta?: number;
  readonly originalDie?: number;
  readonly newDie?: number;
}): string => {
  if (row.kind === "rushFailure") return `FAILURE ${row.delta ?? ""}`.trim();
  if (row.kind === "rushAdvance") return `PROJECT DIE ${row.originalDie ?? 0} → ${row.newDie ?? 0}`;
  if (row.kind === "rushCompleted" || row.kind === "completed") return row.completedOnLabel || "COMPLETED";
  return "";
};

export const lifecycleBroadcastResult = (row: { readonly kind?: string }): string => {
  if (row.kind === "rushFailure") return "RUSH FAILED";
  if (row.kind === "rushAdvance") return "ADVANCED";
  if (row.kind === "rushCompleted") return "RUSHED";
  if (row.kind === "completed") return "COMPLETED";
  return "LAUNCHED";
};

export const launchBroadcastEffectsLabel = (count: number): string | null => {
  if (count <= 0) return null;
  return count === 1 ? "1 effect" : `${count} effects`;
};

const LAUNCH_BROADCAST_SEAT_LETTERS: Readonly<Record<string, string>> = {
  lordLucien: "L",
  rashid: "R",
  aishe: "A",
  fomorach: "F",
  blackCaesar: "C",
};

/** One upright letter for the Launch Broadcast card's left rail. */
export const launchBroadcastSeatLetter = (charKey: string, playerLabel?: string): string => {
  const fromKey = LAUNCH_BROADCAST_SEAT_LETTERS[charKey];
  if (fromKey) return fromKey;
  const label = (playerLabel || charKey).trim();
  return label ? label[0]!.toUpperCase() : "?";
};

export const LAUNCH_BROADCAST_AWAITING_CLEAR_KEY = "tr.dashboard.launchBroadcastAwaitingClear";

export const readAwaitingClearLaunchBroadcasts = (): Set<string> => {
  try {
    const raw = window.localStorage.getItem(LAUNCH_BROADCAST_AWAITING_CLEAR_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && id !== "") : []);
  } catch {
    return new Set();
  }
};

export const writeAwaitingClearLaunchBroadcasts = (ids: ReadonlySet<string>): void => {
  window.localStorage.setItem(LAUNCH_BROADCAST_AWAITING_CLEAR_KEY, JSON.stringify([...ids]));
};
