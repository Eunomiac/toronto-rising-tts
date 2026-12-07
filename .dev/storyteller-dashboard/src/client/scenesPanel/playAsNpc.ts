import type { NpcTier } from "../../shared/npcStats";
import type { ScenesCommand } from "./commands";

export type PlayAsNpcAsk = {
  readonly color: string;
  readonly pcName: string;
  readonly npcKey: string;
  readonly npcLabel: string;
  readonly isGeneric: boolean;
  /** Tiers that have a stat block for this generic figure (empty → name-only generic). */
  readonly availableTiers: readonly NpcTier[];
  readonly seedRoleplayNotes: string;
  readonly seedDisplayName?: string;
  readonly seedTier?: NpcTier;
};

export type PlayAsNpcConfirm = {
  readonly color: string;
  readonly npcKey: string;
  readonly roleplayNotes: string;
  readonly displayName?: string;
  readonly tier?: NpcTier;
};

export type PlayAsSheetRequest = {
  readonly color: string;
  readonly key: string;
  readonly roleplayNotes?: string;
};

/** Seats in a scene body that are already portraying an NPC. */
export const playAsSheetRequests = (
  sessionScene: Readonly<Record<string, unknown>> | undefined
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
    const row = value as { isPlayingNPC?: boolean; npcCharacterKey?: string; playAsRoleplayNotes?: string };
    if (row.isPlayingNPC === true && typeof row.npcCharacterKey === "string" && row.npcCharacterKey !== "") {
      requests.push({
        color,
        key: row.npcCharacterKey,
        ...(typeof row.playAsRoleplayNotes === "string" ? { roleplayNotes: row.playAsRoleplayNotes } : {}),
      });
    }
  }
  return requests;
};

/** Ask the dashboard server to run the fill engine for these NPCs. Keyed by character key. */
export const fetchPlayAsSheets = async (
  requests: readonly { readonly key: string; readonly roleplayNotes?: string }[]
): Promise<Record<string, Record<string, unknown>>> => {
  if (requests.length === 0) {
    return {};
  }
  const response = await fetch("/api/pc-as-npc/sheets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: requests.map((request) => ({
        key: request.key,
        ...(request.roleplayNotes !== undefined ? { roleplayNotes: request.roleplayNotes } : {}),
      })),
    }),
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
  roleplayNotes: confirm.roleplayNotes,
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
