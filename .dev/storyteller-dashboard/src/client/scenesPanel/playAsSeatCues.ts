import type { NpcConditionView } from "../../shared/npcConditions";
import type { NpcTrackerRecord } from "../worldState";
import type { SeatColor, SeatSnapshot } from "../pcSheet/types";
type CueSeat = {
  readonly kind: "pc" | "npc" | "empty" | "nochair";
  readonly playedBy?: string;
  readonly characterKey?: string;
  readonly color?: SeatColor;
  readonly name?: string;
};

export type SeatHungerCueSource = {
  readonly hunger: number;
  readonly hungerSensitivity: boolean;
  readonly charKey: string | undefined;
};

const npcHasHungerSensitivity = (view: NpcConditionView | undefined): boolean =>
  (view?.conditions ?? []).some((row) => row.id === "HungerSensitivity");

/** Hunger cues for a seated PC, or for the NPC that player is portraying. */
export const hungerCueSourceForSeat = (
  seat: CueSeat,
  pcSheet: Pick<SeatSnapshot, "hunger" | "hungerSensitivity" | "charKey"> | undefined,
  trackers: Readonly<Record<string, NpcTrackerRecord>> | undefined,
  conditions: Readonly<Record<string, NpcConditionView>> | undefined
): SeatHungerCueSource | null => {
  if (seat.kind === "pc" && seat.playedBy && seat.characterKey) {
    return {
      hunger: trackers?.[seat.characterKey]?.hunger ?? 0,
      hungerSensitivity: npcHasHungerSensitivity(conditions?.[seat.characterKey]),
      charKey: seat.characterKey
    };
  }
  if (!pcSheet) {
    return null;
  }
  return {
    hunger: pcSheet.hunger,
    hungerSensitivity: pcSheet.hungerSensitivity === true,
    charKey: pcSheet.charKey
  };
};

export type StainedSeat = { readonly color: SeatColor; readonly name: string };

/** Remorse reminders follow the character currently on that seat, including Play as NPC. */
export const stainedSeatsForReminders = (
  seats: readonly CueSeat[],
  pcSeats: readonly Pick<SeatSnapshot, "color" | "charName" | "humanity">[],
  trackers: Readonly<Record<string, NpcTrackerRecord>> | undefined
): readonly StainedSeat[] => {
  const pcByColor = new Map(pcSeats.map((seat) => [seat.color, seat]));
  const out: StainedSeat[] = [];
  for (const seat of seats) {
    if (seat.kind !== "pc" || !seat.color) {
      continue;
    }
    if (seat.playedBy && seat.characterKey) {
      if ((trackers?.[seat.characterKey]?.stains ?? 0) > 0) {
        out.push({ color: seat.color, name: seat.name?.trim() || seat.characterKey });
      }
      continue;
    }
    const pc = pcByColor.get(seat.color);
    if (pc && pc.humanity.stains > 0) {
      out.push({ color: pc.color, name: pc.charName.trim() !== "" ? pc.charName : pc.color });
    }
  }
  return out;
};
