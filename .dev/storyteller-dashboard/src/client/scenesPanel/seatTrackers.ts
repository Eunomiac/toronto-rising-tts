import type { SeatSketch } from "./sketch";

export type SeatTrackerOpen =
  | { readonly kind: "pc" }
  | { readonly kind: "npc"; readonly characterKey: string; readonly name: string };

/**
 * What a left-click on this seat opens for Health / Willpower / Hunger damage.
 * A PC portraying an NPC uses that NPC's trackers (not the PC's sheet stats).
 */
export const seatTrackerOpen = (seat: SeatSketch): SeatTrackerOpen | null => {
  if (seat.kind === "npc" && typeof seat.characterKey === "string" && seat.characterKey !== "") {
    return { kind: "npc", characterKey: seat.characterKey, name: seat.name ?? seat.characterKey };
  }
  if (seat.kind === "pc" && seat.playedBy && typeof seat.characterKey === "string" && seat.characterKey !== "") {
    return { kind: "npc", characterKey: seat.characterKey, name: seat.name ?? seat.characterKey };
  }
  if (seat.kind === "pc") {
    return { kind: "pc" };
  }
  return null;
};
