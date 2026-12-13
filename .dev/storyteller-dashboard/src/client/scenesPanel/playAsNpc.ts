import type { NpcTier, NpcStats } from "../../shared/npcStats";
import type { ScenesCommand } from "./commands";

export type PlayAsNpcAsk = {
  readonly color: string;
  readonly pcName: string;
  readonly npcKey: string;
  readonly npcLabel: string;
  readonly isGeneric: boolean;
  /** Tiers that have a stat block for this generic figure (empty → name-only generic). */
  readonly availableTiers: readonly NpcTier[];
  readonly statsKey: string;
  readonly stats: NpcStats;
  readonly keptId?: string;
  readonly seedDisplayName?: string;
  readonly seedTier?: NpcTier;
};

export type PlayAsNpcConfirm = {
  readonly color: string;
  readonly npcKey: string;
  readonly roleplayNotesTemp: string;
  readonly displayName?: string;
  readonly tier?: NpcTier;
};

export type PlayAsSheetRequest = {
  readonly color: string;
  readonly key: string;
  readonly roleplayNotesTemp?: string;
  readonly tier?: NpcTier;
  readonly keptId?: string;
};

/** Seats in a scene body that are already portraying an NPC. */
export const playAsSheetRequests = (
  sessionScene: Readonly<Record<string, unknown>> | undefined,
  generics: readonly { characterKey: string; tier?: NpcTier; keptId?: string }[] = []
): PlayAsSheetRequest[] => {
  const slots = sessionScene?.seatSlots;
  if (slots == null || typeof slots !== "object") {
    return [];
  }
  const requests: PlayAsSheetRequest[] = [];
  for (const [color, value] of Object.entries(slots as Record<string, unknown>)) {
    if (value == null || typeof value !== "object") {
      continue;
    }
    const row = value as { isPlayingNPC?: boolean; npcCharacterKey?: string; playAsRoleplayNotesTemp?: string; playAsRoleplayNotes?: string };
    if (row.isPlayingNPC === true && typeof row.npcCharacterKey === "string" && row.npcCharacterKey !== "") {
      const generic = generics.find((entry) => entry.characterKey === row.npcCharacterKey);
      const temp = row.playAsRoleplayNotesTemp ?? row.playAsRoleplayNotes;
      requests.push({
        color,
        key: row.npcCharacterKey,
        ...(typeof temp === "string" ? { roleplayNotesTemp: temp } : {}),
        ...(generic?.tier ? { tier: generic.tier } : {}),
        ...(generic?.keptId ? { keptId: generic.keptId } : {}),
      });
    }
  }
  return requests;
};

/** Ask the dashboard server to run the fill engine for these NPCs. Keyed by character key. */
export const fetchPlayAsSheets = async (
  requests: readonly PlayAsSheetRequest[]
): Promise<Record<string, Record<string, unknown>>> => {
  if (requests.length === 0) {
    return {};
  }
  const response = await fetch("/api/pc-as-npc/sheets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requests }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      const failure = (await response.json()) as { error?: string };
      if (typeof failure.error === "string" && failure.error.trim() !== "") {
        detail = ` ${failure.error.trim()}`;
      }
    } catch {
      detail = "";
    }
    throw new Error(`The NPC sheet could not be filled.${detail}`);
  }
  const body = (await response.json()) as { sheets?: Record<string, Record<string, unknown>> };
  return body.sheets ?? {};
};

/** Build the live/draft command that marks a PC seat as playing an NPC. */
export const playAsNpcCommand = (
  confirm: PlayAsNpcConfirm,
  sheetElements?: Readonly<Record<string, unknown>>
): ScenesCommand => ({
  op: "playAsNpc",
  color: confirm.color,
  npcCharacterKey: confirm.npcKey,
  // The live Lua seat field keeps its existing wire name. The filled sheet has both notes.
  roleplayNotes: confirm.roleplayNotesTemp,
  ...(confirm.displayName !== undefined && confirm.displayName.trim() !== ""
    ? { displayName: confirm.displayName.trim() }
    : {}),
  ...(confirm.tier !== undefined ? { tier: confirm.tier } : {}),
  ...(sheetElements !== undefined ? { sheetElements } : {}),
});

export const clearPlayAsNpcCommand = (color: string): ScenesCommand => ({
  op: "clearPlayAsNpc",
  color,
});

/** Which PC color currently portrays this NPC key (live seats push). */
export const colorPlayingNpc = (
  seats: readonly { readonly kind?: string; readonly color?: string; readonly playingNpcKey?: string }[],
  npcKey: string
): string | undefined => {
  for (const seat of seats) {
    if (seat.kind === "pc" && seat.playingNpcKey === npcKey && typeof seat.color === "string") {
      return seat.color;
    }
  }
  return undefined;
};
