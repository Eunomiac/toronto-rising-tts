import { executeLua, luaJsonArg } from "../ttsBridge.js";
import { ACTION_OFFLINE_MESSAGE, projectsOpKind } from "../ttsOffline/opKind.js";
import { persistProjectsSnapshot, fetchTtsSnapshots } from "../ttsOffline/api.js";
import { projectsCommandOverlay } from "../ttsOffline/overlayReduce.js";
import { queueDataOp, shouldQueueDataEdits } from "../ttsOffline/store.js";
import { extractSnapshotJson } from "./bridge.js";
import { parseProjectsSnapshot, type ProjectCommand, type ProjectsSnapshot } from "./projects.js";

const TIMEOUT_MESSAGE = "TTS did not answer. Keep External Editor on; with Cursor open the Dashboard uses the TTS Tools gateway.";

const run = async (script: string): Promise<ProjectsSnapshot> => {
  const result = await executeLua(script);
  if (result.timedOut) {
    throw new Error(TIMEOUT_MESSAGE);
  }
  return parseProjectsSnapshot(JSON.parse(extractSnapshotJson(result)));
};

export const fetchProjectsSnapshot = async (): Promise<ProjectsSnapshot> => {
  try {
    const snapshot = await run(["local json = GlobalDashboardProjectsSnapshot()", "return json"].join("\n"));
    if (snapshot.ok) {
      void persistProjectsSnapshot(snapshot).catch(() => undefined);
    }
    return snapshot;
  } catch (error: unknown) {
    const bundle = await fetchTtsSnapshots();
    if (bundle.projects) {
      return parseProjectsSnapshot(bundle.projects);
    }
    throw error;
  }
};

/** Use the Projects snapshot already on a `projects` push; fetch only when the push has no payload. */
export const projectsSnapshotFromPush = (data: unknown): ProjectsSnapshot | null => {
  if (!data || typeof data !== "object" || (data as { ok?: unknown }).ok !== true) return null;
  try {
    const snapshot = parseProjectsSnapshot(data);
    return snapshot.ok ? snapshot : null;
  } catch {
    return null;
  }
};

export const readProjectsSnapshotFromPush = async (data: unknown): Promise<ProjectsSnapshot> => {
  const pushed = projectsSnapshotFromPush(data);
  if (pushed) {
    void persistProjectsSnapshot(pushed).catch(() => undefined);
    return pushed;
  }
  return fetchProjectsSnapshot();
};

/** Resolves with the fresh snapshot; throws the host error so the editor can show it. */
export const applyProjectCommand = async (command: ProjectCommand): Promise<ProjectsSnapshot> => {
  const kind = projectsOpKind(command.op);
  if (kind === "action" && shouldQueueDataEdits()) {
    throw new Error(ACTION_OFFLINE_MESSAGE);
  }
  if (kind === "data" && shouldQueueDataEdits()) {
    await queueDataOp({
      domain: "projects",
      op: command.op,
      payload: command,
      overlayPatch: projectsCommandOverlay(command)
    });
    const bundle = await fetchTtsSnapshots();
    if (bundle.projects) {
      const parsed = parseProjectsSnapshot(bundle.projects);
      return { ...parsed, ok: true, createdId: command.op === "create" ? "queued" : parsed.createdId };
    }
    return {
      ok: true,
      presentDayText: "",
      presentDay: null,
      sources: [],
      advantages: {},
      order: {},
      projects: [],
      increments: [],
      ...(command.op === "create" ? { createdId: "queued" } : {})
    };
  }
  const snapshot = await run([
    `local json = GlobalDashboardProjectsApply(${luaJsonArg(command)})`,
    "return json"
  ].join("\n"));
  if (!snapshot.ok) {
    throw new Error(snapshot.error ?? "Projects apply failed");
  }
  void persistProjectsSnapshot(snapshot).catch(() => undefined);
  return snapshot;
};
