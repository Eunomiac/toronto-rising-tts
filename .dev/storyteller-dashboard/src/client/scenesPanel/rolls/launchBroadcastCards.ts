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
