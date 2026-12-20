import type { CharacterKey } from "./identity";
import { isProjectContributor, type LibrarySession } from "./sessions";
import { isNpcLibrarySession } from "./storytellerAdminTypes";

/**
 * Whether a project-launch row belongs on a character's Project Dashboard.
 * Mirrors player library membership (`publicSessions` for a PC), so the
 * Storyteller's per-character strip tabs show the same set for administration.
 */
export function projectBelongsOnCharacterBoard(
  row: LibrarySession,
  boardChar: CharacterKey,
): boolean {
  if (row.kind !== "project-launch") return false;

  if (row.charKey === boardChar) return true;
  const attempt = row.draft?.rushAttempt;
  if (attempt?.collapsed && !attempt.confirmed && attempt.rusherKey === boardChar) return true;

  if (isNpcLibrarySession(row) || row.charKey === "npc") {
    if (row.status === "abandoned") return false;
    if (row.status !== "open" && row.status !== "finished") return false;
    const visibility = row.visibilityByPc?.[boardChar] ?? "HIDDEN";
    return visibility === "PARTIAL" || visibility === "VISIBLE"
      || Boolean(row.draft?.rushUnlocks?.some((unlock) => unlock.player === boardChar));
  }

  // Other PCs' projects: stake / ongoing only when this character is a contributor.
  if (row.status !== "open") return false;
  const stage = row.stage;
  if (stage !== "stake" && stage !== "ongoing" && stage !== "storyteller-finish") {
    return false;
  }
  return isProjectContributor(row.draft, boardChar)
    || Boolean(row.draft?.rushUnlocks?.some((unlock) => unlock.player === boardChar));
}
