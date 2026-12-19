import { createHash } from "node:crypto";
import type { CompanionCollectPayload } from "../shared/projectCollect.js";

/** Short fingerprint of a Companion sheet revision, stored on the TTS row (`companionMirrorRevision`). */
export function mirrorRevisionKey(revision: string | undefined): string {
  if (!revision) return "";
  return createHash("sha256").update(revision).digest("hex").slice(0, 16);
}

/** Companion session id → fingerprint on the TTS row ("" for rows written before fingerprints). */
export type TtsMirrorIndex = ReadonlyMap<string, string>;

/** Parse `GlobalDashboardProjectMirrorIndex` output. Throws on a refusal or malformed reply. */
export function parseMirrorIndex(returnValue: unknown): TtsMirrorIndex {
  const parsed = typeof returnValue === "string" ? JSON.parse(returnValue) as unknown : returnValue;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Project mirror index returned nothing.");
  }
  const body = parsed as { ok?: boolean; error?: string; rows?: unknown };
  if (body.ok !== true) {
    throw new Error(body.error || "Project mirror index was refused.");
  }
  const index = new Map<string, string>();
  // TTS encodes an empty Lua table as `{}`, not `[]`.
  const rows = Array.isArray(body.rows) ? body.rows : [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as { companionSessionId?: unknown; mirrorRevision?: unknown };
    if (typeof item.companionSessionId !== "string" || !item.companionSessionId) continue;
    index.set(item.companionSessionId, typeof item.mirrorRevision === "string" ? item.mirrorRevision : "");
  }
  return index;
}

/**
 * Companion mirrors the TTS rows do not match: a different fingerprint, a remove whose row is
 * still there, or a missing row for a Project the save already Broadcast. A missing row with no
 * Broadcast record waits for Broadcast (an older save loaded before the reveal).
 */
export function mirrorsNeedingWrite(
  intents: readonly CompanionCollectPayload[],
  index: TtsMirrorIndex,
  broadcastSessionIds: ReadonlySet<string>,
): CompanionCollectPayload[] {
  return intents.filter((payload) => {
    if (payload.action === "remove") return index.has(payload.sessionId);
    const held = index.get(payload.sessionId);
    if (held === undefined) return broadcastSessionIds.has(payload.sessionId);
    return held !== mirrorRevisionKey(payload.revision);
  });
}
