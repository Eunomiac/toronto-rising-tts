import type { CompanionCollectPayload } from "../shared/projectCollect.js";
import { mirrorRevisionKey } from "./projectMirrorRevision.js";
import { dashboardTtsBridge } from "./ttsExecuteLua.js";

type ApplyJson = {
  readonly ok?: boolean;
  readonly error?: string | null;
  readonly createdId?: string;
  readonly removed?: boolean;
};

const luaJsonArg = (value: unknown): string => {
  const payloadJson = JSON.stringify(value);
  let delimiter = "===";
  while (payloadJson.includes(`]${delimiter}]`)) delimiter += "=";
  return `[${delimiter}[${payloadJson}]${delimiter}]`;
};

const parseApplyJson = (returnValue: unknown): ApplyJson | undefined => {
  if (typeof returnValue === "string") {
    try {
      return JSON.parse(returnValue) as ApplyJson;
    } catch {
      return undefined;
    }
  }
  if (returnValue && typeof returnValue === "object") {
    return returnValue as ApplyJson;
  }
  return undefined;
};

export type CollectApplyResult =
  | { readonly ok: true; readonly createdId?: string; readonly removed?: boolean }
  | { readonly ok: false; readonly error: string };

/**
 * Mirror one Companion sheet-sync notice onto TTS: upsert (inProgress + stakes) or remove.
 */
export async function applyCollectedProjectToTts(
  payload: CompanionCollectPayload,
): Promise<CollectApplyResult> {
  if (payload.action === "remove") {
    const removeResult = await dashboardTtsBridge.executeLua(
      `return GlobalDashboardProjectsApply(${luaJsonArg({
        op: "removeFromCompanion",
        companionSessionId: payload.sessionId,
        sessionId: payload.sessionId,
      })})`,
    );
    if (removeResult.error || removeResult.timedOut) {
      return {
        ok: false,
        error: removeResult.error
          || (removeResult.timedOut ? "Tabletop Simulator did not answer in time." : "Remove failed."),
      };
    }
    const removed = parseApplyJson(removeResult.returnValue);
    if (removed?.ok === false) {
      return { ok: false, error: removed.error || "Remove failed." };
    }
    return { ok: true, removed: removed?.removed !== false };
  }

  if (!payload.fields.launchRollResult) {
    return { ok: false, error: "Sheet sync project is missing a Win or Critical Win result." };
  }
  const upsertCmd = {
    op: "upsertFromCompanion",
    companionSessionId: payload.sessionId,
    sessionId: payload.sessionId,
    fields: payload.fields,
    stakeRows: payload.stakeRows,
    displaySources: payload.displaySources,
    mirrorRevision: mirrorRevisionKey(payload.revision),
  };
  const upsertResult = await dashboardTtsBridge.executeLua(
    `return GlobalDashboardProjectsApply(${luaJsonArg(upsertCmd)})`,
  );
  if (upsertResult.error || upsertResult.timedOut) {
    return {
      ok: false,
      error: upsertResult.error
        || (upsertResult.timedOut ? "Tabletop Simulator did not answer in time." : "Upsert failed."),
    };
  }
  const upserted = parseApplyJson(upsertResult.returnValue);
  if (upserted?.ok === false) {
    return { ok: false, error: upserted.error || "Upsert failed." };
  }
  if (upserted?.ok !== true) {
    return { ok: false, error: "Tabletop Simulator did not confirm the sheet mirror write." };
  }
  const createdId = typeof upserted.createdId === "string" ? upserted.createdId : undefined;
  return { ok: true, ...(createdId ? { createdId } : {}) };
}
