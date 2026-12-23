/**
 * DATA updates may run offline (queued). ACTION triggers need live TTS and never enqueue.
 */

export type OpKind = "data" | "action";

const PC_ACTION = new Set([
  "autoSeat",
  "connect",
  "initiateRoll"
]);

const SCENES_ACTION = new Set([
  "phaseAdvance",
  "leaveMemoriam",
  "memoriam",
  "spotlightRotate",
  "spotlightFront",
  "clockTo",
  "musicMood",
  "musicSilent",
  "locationMusic",
  "laneVolume",
  "featuredPlay",
  "featuredStop",
  "ambience",
  "stopAll",
  "seatPresence",
  "seatMove",
  "seatNpc",
  "unseatNpc",
  "playAsNpc",
  "clearPlayAsNpc",
  "signalOff",
  "stMessageDismiss",
  "playScene",
  "preloadScene",
  "endScene",
  "forkScene",
  "unlinkScene",
  "stage",
  "scatterPlace",
  "genericAdd",
  "npcOverrideScale"
]);

/** Durable session / tracker / library-ack intent. Live Sync still runs when flushed. */
const SCENES_DATA = new Set([
  "sessionNum",
  "sessionName",
  "presentDay",
  "realTime",
  "location",
  "skybox",
  "topFog",
  "lighting",
  "table",
  "mechanics",
  "weatherOverride",
  "upsertScene",
  "setSceneStatus",
  "deleteScene",
  "ackSceneLibraryImport",
  "ackSceneWriteBack",
  "scatterSummary",
  "genericRename",
  "genericTier",
  "genericKeep",
  "npcTracker",
  "npcConditionStats",
  "npcCondition",
  "npcConditionResolved"
]);

const PROJECTS_ACTION = new Set(["launchRoll"]);

export const pcOpKind = (op: string): OpKind => (PC_ACTION.has(op) ? "action" : "data");

export const scenesOpKind = (op: string): OpKind => {
  if (SCENES_ACTION.has(op)) {
    return "action";
  }
  if (SCENES_DATA.has(op)) {
    return "data";
  }
  // Unknown scenes ops: treat as action so we never silently queue something that moves the table.
  return "action";
};

export const projectsOpKind = (op: string): OpKind => (PROJECTS_ACTION.has(op) ? "action" : "data");

/** Rolls are live play — never offline-queue. */
export const rollsOpKind = (_op: string): OpKind => "action";

export const ACTION_OFFLINE_MESSAGE = "That needs Tabletop Simulator connected. It is a live game action, not a saved data edit.";
