/**
 * Companion Lock & Begin → Dashboard wait-queue → TTS create/begin.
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
  readonly startDate: ProjectCollectDate | "";
  readonly launchRollSkill: string;
  readonly launchRollAdvantage: string;
  readonly launchRollDifficulty: number | "";
  readonly numContributors: number;
  readonly projectDieMod: number;
  readonly launchRollResult: string;
  readonly launchRollMargin: number | "";
};

export type CompanionCollectPayload = {
  readonly sessionId: string;
  readonly charKey: string;
  readonly label: string;
  readonly fields: CompanionCollectFields;
  readonly stakeRows: readonly ProjectCollectStakeRow[];
  readonly warnings: readonly string[];
};

export type ProjectCollectQueueEntry = CompanionCollectPayload & {
  readonly id: string;
  readonly collectedAt: string;
  /** Companion row already removed after durable enqueue. */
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

export function normalizeProjectCollectQueue(raw: unknown): ProjectCollectQueueFile {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return emptyProjectCollectQueue();
  }
  const row = raw as Record<string, unknown>;
  const entries = Array.isArray(row.entries)
    ? row.entries.flatMap((entry): ProjectCollectQueueEntry[] => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const item = entry as Record<string, unknown>;
      if (typeof item.sessionId !== "string" || !item.sessionId) return [];
      const fields = item.fields && typeof item.fields === "object" && !Array.isArray(item.fields)
        ? item.fields as CompanionCollectFields
        : null;
      if (!fields) return [];
      return [{
        id: typeof item.id === "string" && item.id ? item.id : item.sessionId,
        sessionId: item.sessionId,
        charKey: typeof item.charKey === "string" ? item.charKey : "",
        label: typeof item.label === "string" ? item.label : "Project",
        fields,
        stakeRows: Array.isArray(item.stakeRows) ? item.stakeRows as ProjectCollectStakeRow[] : [],
        warnings: Array.isArray(item.warnings)
          ? item.warnings.filter((value): value is string => typeof value === "string")
          : [],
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
