import type { CharacterKey } from "./identity";
import type { LibrarySession, ProjectDraft } from "./sessions";

export type NpcOwnerOption = { key: string; fullName: string };

export type AdminModalMode = "pc" | "npc" | "npc-create";

export type AdminOpenSnapshot = {
  session: LibrarySession;
  draft: ProjectDraft;
};

export const RESULT_LABELS = ["Critical Win", "Win", "Failure", "Total Failure"] as const;

export type VisibilityMode = "HIDDEN" | "PARTIAL" | "VISIBLE";

export function defaultVisibility(): Record<CharacterKey, VisibilityMode> {
  return {
    aishe: "HIDDEN",
    blackCaesar: "HIDDEN",
    fomorach: "HIDDEN",
    lordLucien: "HIDDEN",
    rashid: "HIDDEN",
  };
}

export function isNpcLibrarySession(row: LibrarySession): boolean {
  return row.ownerKind === "npc" || row.charKey === "npc";
}
