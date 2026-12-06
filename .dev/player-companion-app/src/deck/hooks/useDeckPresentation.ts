import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CCLib } from "../CCLib";
import type { PublicGameView } from "../engine/game";
import type { DeckMotionStep } from "../engine/motionSteps";
import type { PublicCard } from "../engine/types";
import { prefersReducedMotion } from "../motion";

const ACTION_STAGGER_MS = 500;

export function useDeckPresentation() {
  const [view, setView] = useState<PublicGameView | null>(null);
  const playback = useRef({
    current: null as PublicGameView | null,
    tail: Promise.resolve(),
    generation: 0,
    pending: 0,
  });

  const reset = useCallback(() => {
    const state = playback.current;
    state.generation++;
    state.current = null;
    state.tail = Promise.resolve();
    state.pending = 0;
  }, []);

  const present = useCallback((next: PublicGameView, steps: DeckMotionStep[] = []) => {
    const state = playback.current;
    if (state.current?.id !== next.id) {
      reset();
      state.current = next;
      setView(next);
      return state.tail;
    }
    if (!steps.length && !state.pending) {
      state.current = next;
      setView(next);
      return state.tail;
    }
    const generation = state.generation;
    state.pending++;
    state.tail = state.tail.then(async () => {
      const active = () => state.generation === generation;
      if (!active() || !state.current) return;
      let frame = {
        ...state.current,
        prompt: null,
        spotlight: [],
        requiredFlips: 0,
        locks: { flip: true, endGame: true },
        slots: [...state.current.slots],
        tempSlots: [...state.current.tempSlots],
      } satisfies PublicGameView;
      const showFrame = () => {
        if (active()) flushSync(() => setView(frame));
      };
      const put = (slot: number, card: PublicCard | null) => {
        const slots = slot <= 10 ? [...frame.slots] : [...frame.tempSlots];
        slots[slot <= 10 ? slot - 1 : slot - 11] = card;
        frame = slot <= 10 ? { ...frame, slots } : { ...frame, tempSlots: slots };
      };
      let previousAction: number | undefined;
      try {
        if (steps.length && steps[0]?.kind !== "reveal") showFrame();
        for (const step of steps) {
          if (!active()) return;
          if (step.kind === "reveal" || step.kind === "deal") {
            const cards = step.kind === "reveal" ? [step.card] : step.cards;
            for (const card of cards) put(card.slot, card);
            showFrame();
            await CCLib.WaitForMotion();
            continue;
          }
          if (previousAction !== undefined && !prefersReducedMotion()) {
            const remaining = ACTION_STAGGER_MS - (performance.now() - previousAction);
            if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
          }
          if (!active()) return;
          previousAction = performance.now();
          if (step.kind === "random") {
            await CCLib.AnimateRandomCard(step.slots, step.winner, step.subtext);
            continue;
          }
          const target = step.kind === "change" ? step.card.slot : step.slot;
          const flashes = [...new Set([step.source, target])].filter((slot) => slot !== undefined);
          await Promise.all(flashes.map((slot) => CCLib.FlashCard(slot)));
          if (!active()) return;
          if (step.kind === "change") {
            put(target, step.card);
            showFrame();
          } else if (step.kind === "discard") {
            await CCLib.AnimateDiscard(target);
            put(target, null);
            showFrame();
          }
        }
      } catch (error) {
        console.error("Could not play the deck's card animations.", error);
      } finally {
        if (active()) {
          state.current = next;
          state.pending--;
          flushSync(() => setView(next));
        }
      }
    });
    return state.tail;
  }, [reset]);

  const isPlaying = useCallback(() => playback.current.pending > 0, []);
  const wait = useCallback(() => playback.current.tail, []);
  return { view, present, reset, isPlaying, wait };
}
