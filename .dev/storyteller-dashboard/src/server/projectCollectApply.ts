import type { CompanionCollectPayload } from "../shared/projectCollect.js";
import { dashboardTtsBridge } from "./ttsExecuteLua.js";

type ApplyJson = {
  readonly ok?: boolean;
  readonly error?: string | null;
  readonly createdId?: string;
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
  | { readonly ok: true; readonly createdId: string }
  | { readonly ok: false; readonly error: string };

/**
 * Write one collected companion project onto the TTS sheet: create (with stakes) then begin.
 */
export async function applyCollectedProjectToTts(
  payload: CompanionCollectPayload,
): Promise<CollectApplyResult> {
  if (!payload.fields.launchRollResult) {
    return { ok: false, error: "Collected project is missing a Win or Critical Win result." };
  }
  const createCmd = {
    op: "create",
    fields: payload.fields,
    stakeRows: payload.stakeRows,
  };
  const createResult = await dashboardTtsBridge.executeLua(
    `return GlobalDashboardProjectsApply(${luaJsonArg(createCmd)})`,
  );
  if (createResult.error || createResult.timedOut) {
    return {
      ok: false,
      error: createResult.error
        || (createResult.timedOut ? "Tabletop Simulator did not answer in time." : "Create failed."),
    };
  }
  const created = parseApplyJson(createResult.returnValue);
  if (created?.ok === false) {
    return { ok: false, error: created.error || "Create failed." };
  }
  const createdId = created?.createdId;
  if (!createdId) {
    return { ok: false, error: "Tabletop Simulator did not return a new project id." };
  }

  const beginResult = await dashboardTtsBridge.executeLua(
    `return GlobalDashboardProjectsApply(${luaJsonArg({ op: "begin", id: createdId })})`,
  );
  if (beginResult.error || beginResult.timedOut) {
    return {
      ok: false,
      error: beginResult.error
        || (beginResult.timedOut
          ? "Project was created, but Begin timed out. Fix it on Page 5."
          : "Begin failed after create."),
    };
  }
  const begun = parseApplyJson(beginResult.returnValue);
  if (begun?.ok === false) {
    return {
      ok: false,
      error: begun.error || "Project was created, but Begin failed. Fix it on Page 5.",
    };
  }
  return { ok: true, createdId };
}
