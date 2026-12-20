/**
 * Top-right TTS badge copy. "Queued" is either a Companion Project waiting to
 * write onto the table, or a Dashboard data edit waiting to Send.
 */

import { collectEntryLabel, type ProjectCollectQueueEntry } from "../../shared/projectCollect";
import type { OfflineOp } from "../../shared/ttsOffline";

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

export const collectQueueSummary = (count: number): string =>
  `${plural(count, "Companion project", "Companion projects")} waiting to write`;

export const offlineQueueSummary = (count: number): string =>
  `${plural(count, "Dashboard edit", "Dashboard edits")} waiting to send`;

export const liveBadgeText = (
  bridgeConnected: boolean,
  collectCount: number,
  pendingCount: number
): string => {
  const live = bridgeConnected ? "Live from Tabletop Simulator" : "Tabletop Simulator offline";
  const parts = [
    collectCount > 0 ? collectQueueSummary(collectCount) : "",
    pendingCount > 0 ? offlineQueueSummary(pendingCount) : ""
  ].filter(Boolean);
  return parts.length > 0 ? `${live} · ${parts.join(" · ")}` : live;
};

export const collectQueueDetail = (entry: ProjectCollectQueueEntry): string => {
  const name = collectEntryLabel(entry);
  return entry.action === "remove"
    ? `${name} — remove this Project from the table`
    : `${name} — write this Project onto the table`;
};

export const offlineQueueDetail = (op: OfflineOp): string =>
  `${op.domain} ${op.op}`;
