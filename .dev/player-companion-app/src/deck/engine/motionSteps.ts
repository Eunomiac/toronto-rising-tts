import { publicCard } from "./game";
import type { GameState, PublicCard } from "./types";

export type DeckMotionStep =
  | { kind: "reveal"; card: PublicCard }
  | { kind: "change"; card: PublicCard; source?: number }
  | { kind: "discard" | "flash"; slot: number; source?: number }
  | { kind: "deal"; cards: PublicCard[] }
  | { kind: "random"; slots: number[]; winner: number; subtext?: string };

// A move records only public card data. The Worker still commits the full move
// at once, and a newly joined or reconnected client gets the settled board.
const recordings = new WeakMap<GameState, DeckMotionStep[]>();

export function recordDeckMove<T>(g: GameState, move: () => T): { result: T; steps: DeckMotionStep[] } {
  const steps: DeckMotionStep[] = [];
  recordings.set(g, steps);
  try {
    return { result: move(), steps };
  } finally {
    recordings.delete(g);
  }
}

function visibleSlot(g: GameState, cardId?: string) {
  if (!cardId || !g.cards[cardId]?.up || g.cards[cardId].zone !== "slot") return;
  for (let slot = 1; slot <= 14; slot++) {
    if (g.slots[slot] === cardId) return slot;
  }
}

export function recordCardMotion(
  g: GameState, kind: "reveal" | "change" | "discard" | "flash", cardId: string, sourceId?: string,
) {
  const steps = recordings.get(g);
  if (!steps) return;
  const slot = visibleSlot(g, cardId);
  if (!slot) return;
  const source = visibleSlot(g, sourceId);
  if (kind === "discard" || kind === "flash") steps.push({ kind, slot, source });
  else {
    const card = publicCard(g, slot);
    if (card) steps.push(kind === "reveal" ? { kind, card } : { kind, card, source });
  }
}

export function recordDeal(g: GameState, slot: number) {
  const steps = recordings.get(g);
  if (!steps) return;
  const card = publicCard(g, slot);
  if (!card) return;
  const previous = steps.at(-1);
  if (previous?.kind === "deal") previous.cards.push(card);
  else steps.push({ kind: "deal", cards: [card] });
}

export function recordRandomSelection(g: GameState, candidates: string[], chosen: string, subtext: string) {
  const steps = recordings.get(g);
  if (!steps) return;
  const winner = visibleSlot(g, chosen);
  const slots = candidates.flatMap((id) => visibleSlot(g, id) ?? []);
  if (winner) steps.push({ kind: "random", slots, winner, subtext });
}
