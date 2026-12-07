"use strict";

/**
 * A save copied from an unfinished session-start slot still has the onboarding
 * flags, and the objects Load Bundles will spawn are listed in the backup.
 * Those objects are absent from the save on purpose until that step runs.
 */

function hasIncompleteOnboarding(state) {
  const controls = state.connectionControls ?? {};
  return Boolean(controls.sessionStartJoin || controls.joinXmlArmed || controls.joinColdPoolsActive ||
    controls.joinColdPoolsBackup || controls.joinXmlCustomAssetsBackup);
}

/**
 * GUIDs the onboarding script will spawn. Empty once onboarding has finished,
 * or when the backup does not name any objects.
 * @param {object} state parsed LuaScriptState
 * @returns {Set<string>} lowercase GUIDs
 */
function onboardingSpawnGuids(state) {
  if (!state || typeof state !== "object" || !hasIncompleteOnboarding(state)) return new Set();
  const entries = state.connectionControls?.joinColdPoolsBackup?.entries;
  if (!Array.isArray(entries)) return new Set();
  const guids = new Set();
  for (const entry of entries) {
    if (entry && typeof entry.guid === "string" && entry.guid !== "") guids.add(entry.guid.toLowerCase());
  }
  return guids;
}

/**
 * @param {{ LuaScriptState?: string } | null | undefined} saveRoot
 * @returns {Set<string>}
 */
function onboardingSpawnGuidsFromSave(saveRoot) {
  if (!saveRoot || typeof saveRoot.LuaScriptState !== "string" || saveRoot.LuaScriptState === "") return new Set();
  try {
    return onboardingSpawnGuids(JSON.parse(saveRoot.LuaScriptState));
  } catch {
    return new Set();
  }
}

module.exports = { hasIncompleteOnboarding, onboardingSpawnGuids, onboardingSpawnGuidsFromSave };
