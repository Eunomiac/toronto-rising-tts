import type { ApplyCommand, SeatSnapshot } from "../pcSheet/types.js";
import type { ProjectCommand } from "../pcSheet/projects.js";
import type { ScenesCommand } from "../scenesPanel/commands.js";
import type { GameStateOverlay } from "../../shared/ttsOffline.js";
import { deepMergeOverlay } from "../../shared/ttsOffline.js";

const playerPatch = (playerId: string, patch: Record<string, unknown>): GameStateOverlay => ({
  playerData: { [playerId]: patch }
});

/** Absolute tracker write from the optimistic seat view into `playerData.<pid>.stats`. */
const trackerPatch = (seat: SeatSnapshot, which: "health" | "willpower" | "humanity"): Record<string, unknown> => {
  const row = seat[which];
  return {
    stats: {
      [which]: {
        base: row.base,
        temp: row.temp,
        disabled: row.disabled,
        superficial: row.superficial,
        aggravated: row.aggravated,
        ...(which === "humanity" ? { stains: row.stains } : {})
      }
    }
  };
};

/**
 * Map a PC DATA command + post-local seat into a gameState overlay fragment.
 * Live Send still replays the original Apply payload for full Sync fidelity.
 */
export const pcCommandOverlay = (command: ApplyCommand, seat: SeatSnapshot | undefined): GameStateOverlay => {
  if (command.op === "chronicleTenetsSet") {
    return { chronicleTenets: command.chronicleTenets };
  }
  if (command.op === "coterieDomainControlSet") {
    return { coterieData: { domainControl: command.domainControl } };
  }
  const pid = seat?.playerId;
  if (!pid) {
    return {};
  }
  switch (command.op) {
    case "mergePlayerData":
      return playerPatch(pid, command.patch as Record<string, unknown>);
    case "hunger":
      return playerPatch(pid, { stats: { hunger: seat.hunger } });
    case "desire":
      return playerPatch(pid, { desire: command.text });
    case "damage":
      return playerPatch(pid, trackerPatch(seat, command.which));
    case "humanity":
      return playerPatch(pid, trackerPatch(seat, "humanity"));
    case "dotDelta": {
      if (command.family === "disciplines") {
        return playerPatch(pid, seat.playerData);
      }
      if (command.family === "bloodPotency") {
        return playerPatch(pid, { stats: { bloodPotency: seat.bloodPotency } });
      }
      const bag = command.family === "attributes" ? seat.attributes : seat.skills;
      return playerPatch(pid, { stats: { [command.family]: { [command.key]: bag[command.key] } } });
    }
    case "badgeDelta":
      return playerPatch(pid, { stats: { badges: { ...seat.badges } } });
    case "torporClear":
      return playerPatch(pid, { conditions: { torpor: null } });
    case "toggleFrenzy":
      return playerPatch(pid, { conditions: { hudFrenzy: seat.hudFrenzy ? true : null } });
    case "toggleBlindfold":
      return playerPatch(pid, { conditions: { hudBlindfold: seat.hudBlindfold ? true : null } });
    case "deferAutoSeat":
      return { connectionControls: { [pid]: { deferAutoSeat: command.value } } };
    case "deferConnect":
      return { connectionControls: { [pid]: { deferConnect: command.value } } };
    case "advantageDotDelta":
    case "advantageUpsert":
    case "advantageDelete":
    case "disciplineAdd":
    case "disciplineRemove":
    case "disciplinePowerUpsert":
    case "disciplinePowerRemove":
    case "ritualUpsert":
    case "ritualRemove":
    case "courtAdvantageUpsert":
    case "courtAdvantageDelete":
      return playerPatch(pid, seat.playerData);
    case "personalResonance":
    case "personalDyscrasia":
    case "personalCardAdd":
    case "personalCardRemove":
    case "personalDueConfirm":
    case "personalDueSkip":
    case "personalDueEdit":
    case "complicationConditionDismiss":
      return playerPatch(pid, { personalConditions: seat.playerData.personalConditions ?? null });
    case "xpAppend":
    case "xpAppendAll":
    case "xpUndo":
    case "xpUndoAll":
      return playerPatch(pid, { xp: seat.playerData.xp ?? null });
    case "relationshipUpsert":
    case "relationshipDelete":
      // Relationships are top-level gameState; live flush applies the op. Overlay skip is OK for FULL if Send ran.
      return {};
    case "domainControlSet":
      return playerPatch(pid, { domainControl: command.domainControl });
    default:
      return {};
  }
};

export const scenesCommandOverlay = (command: ScenesCommand): GameStateOverlay => {
  switch (command.op) {
    case "sessionNum":
      return { sessionNum: command.num };
    case "sessionName":
      return { sessionName: command.name };
    case "presentDay":
      return { presentDayClock: command.datetime };
    case "realTime":
      return {};
    case "location":
      return { sessionScene: { districtKey: command.districtKey, siteKey: command.siteKey } };
    case "skybox":
      return { sessionScene: { skyboxOverride: command.key } };
    case "topFog":
      return { sessionScene: { topFog: command.on } };
    case "lighting":
      return { sessionScene: { lightingPresetKey: command.presetKey } };
    case "table":
      return { sessionScene: { tableKey: command.key } };
    case "conditions":
      return { sessionScene: { conditions: [...command.ids] } };
    case "weatherOverride":
      if ("release" in command && command.release) {
        return { weatherOverride: null };
      }
      if ("rain" in command) {
        return {
          weatherOverride: {
            rain: command.rain,
            wind: command.wind,
            thunder: command.thunder,
            cold: command.cold
          }
        };
      }
      return {};
    case "npcCondition":
      // Presence flags; live Send applies the real condition table shape.
      return {};
    case "npcTracker":
    case "npcConditionStats":
    case "npcConditionResolved":
    case "genericRename":
    case "genericTier":
    case "genericKeep":
    case "scatterSummary":
      // Needs live Apply (or a fuller reducer). Ops stay queued for Send; FULL skips junk keys.
      return {};
    default:
      // Library ack / upsert: dashboard disk is master — no gameState injection.
      return {};
  }
};

export const projectsCommandOverlay = (command: ProjectCommand): GameStateOverlay => {
  switch (command.op) {
    case "create":
      // New ids are assigned by TTS; keep the op for live Send / rely on FULL only after Send when possible.
      return {};
    case "patch":
      return { projects: { [command.id]: { ...command.fields } } };
    case "setStakeRows":
      return { projects: { [command.id]: { stakeRows: command.rows } } };
    case "begin":
      return { projects: { [command.id]: { phase: "inProgress" } } };
    case "complete":
      return { projects: { [command.id]: { phase: "complete" } } };
    case "delete":
      return { projects: { [command.id]: null } };
    default:
      return {};
  }
};

export const mergeOverlayPatches = (...patches: readonly GameStateOverlay[]): GameStateOverlay =>
  patches.reduce<GameStateOverlay>((acc, patch) => deepMergeOverlay(acc, patch), {});
