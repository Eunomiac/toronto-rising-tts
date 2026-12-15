/**
 * Companion lasting Projects SoT → Dashboard wait-queue → TTS upsert/remove mirror.
 * Entries are durable on the Storyteller's computer until Send to TTS (or live apply) writes them.
 */

export type ProjectCollectDate = { readonly year: number; readonly month: number; readonly day: number };

export type ProjectCollectStakeRow = {
  readonly source: string;
  readonly name: string;
  readonly focus: string;
  readonly qty: number;
};

export type CompanionCollectFields = {
  readonly owner: string;
  readonly goal: string;
  readonly scope: number | "";
  readonly increment: string;
  /** Blocks of `increment` per Project Die step. Omitted on older queue rows → TTS treats as 1. */
  readonly incrementNum?: number;
  readonly startDate: ProjectCollectDate | "";
  readonly launchRollSkill: string;
  readonly launchRollAdvantage: string;
  readonly launchRollDifficulty: number | "";
  readonly numContributors: number;
  readonly projectDieMod: number;
  readonly launchRollResult: string;
  readonly launchRollMargin: number | "";
};

export type CompanionCollectUpsertPayload = {
  readonly action: "upsert";
  readonly sessionId: string;
  readonly charKey: string;
  readonly label: string;
  readonly revision: string;
  readonly displaySources: readonly string[];
  readonly fields: CompanionCollectFields;
  readonly stakeRows: readonly ProjectCollectStakeRow[];
  readonly warnings: readonly string[];
};

export type CompanionCollectRemovePayload = {
  readonly action: "remove";
  readonly sessionId: string;
  readonly revision: string;
  readonly label?: string;
};

export type CompanionCollectPayload = CompanionCollectUpsertPayload | CompanionCollectRemovePayload;

export type ProjectCollectQueueEntry = CompanionCollectPayload & {
  readonly id: string;
  readonly collectedAt: string;
  /** Companion mirror revision was acknowledged (row is kept on Companion). */
  readonly companionAcked: boolean;
};

export type ProjectCollectQueueFile = {
  readonly version: 1;
  readonly updatedAt: string;
  readonly entries: readonly ProjectCollectQueueEntry[];
};

export const emptyProjectCollectQueue = (): ProjectCollectQueueFile => ({
  version: 1,
  updatedAt: new Date(0).toISOString(),
  entries: [],
});

const asStringArray = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((value): value is string => typeof value === "string") : [];

export function normalizeCompanionCollectPayload(raw: unknown): CompanionCollectPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.sessionId !== "string" || !item.sessionId) return null;
  const action = item.action === "remove" ? "remove" : "upsert";
  if (action === "remove") {
    return {
      action: "remove",
      sessionId: item.sessionId,
      revision: typeof item.revision === "string" && item.revision
        ? item.revision
        : `remove:${item.sessionId}`,
      ...(typeof item.label === "string" ? { label: item.label } : {}),
    };
  }
  const fields = item.fields && typeof item.fields === "object" && !Array.isArray(item.fields)
    ? item.fields as CompanionCollectFields
    : null;
  if (!fields) return null;
  return {
    action: "upsert",
    sessionId: item.sessionId,
    charKey: typeof item.charKey === "string" ? item.charKey : "",
    label: typeof item.label === "string" ? item.label : "Project",
    revision: typeof item.revision === "string" ? item.revision : "",
    displaySources: asStringArray(item.displaySources),
    fields,
    stakeRows: Array.isArray(item.stakeRows) ? item.stakeRows as ProjectCollectStakeRow[] : [],
    warnings: asStringArray(item.warnings),
  };
}

export function normalizeProjectCollectQueue(raw: unknown): ProjectCollectQueueFile {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return emptyProjectCollectQueue();
  }
  const row = raw as Record<string, unknown>;
  const entries = Array.isArray(row.entries)
    ? row.entries.flatMap((entry): ProjectCollectQueueEntry[] => {
      const payload = normalizeCompanionCollectPayload(entry);
      if (!payload) return [];
      const item = entry as Record<string, unknown>;
      return [{
        ...payload,
        id: typeof item.id === "string" && item.id ? item.id : payload.sessionId,
        collectedAt: typeof item.collectedAt === "string" ? item.collectedAt : new Date(0).toISOString(),
        companionAcked: item.companionAcked === true,
      }];
    })
    : [];
  return {
    version: 1,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : new Date(0).toISOString(),
    entries,
  };
}

export function collectEntryLabel(entry: Pick<CompanionCollectPayload, "action" | "sessionId"> & {
  readonly label?: string;
}): string {
  if (entry.action === "remove") return entry.label || `Remove ${entry.sessionId}`;
  return entry.label || entry.sessionId;
}
