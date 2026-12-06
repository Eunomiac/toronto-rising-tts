import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import type { ClientRole } from "../engine/types";
import type { PublicGameView } from "../engine/game";
import type { GameIntent } from "../protocol";
import {
  dealFromAbove,
  introTable,
  leapToRead,
  selectionPulse,
  snapDealRest,
  tableRock,
} from "../motion";
import { playSfx } from "../audio/sfx";
import { CCLib } from "../CCLib";
import { CardSlot } from "./CardSlot";
import { promptKey } from "./PromptModal";

export function isCardSelection(view: PublicGameView) {
  const prompt = view.prompt;
  return !view.ended && (prompt?.purpose === "board" || prompt?.purpose === "watch") &&
    prompt.input === "select" && !prompt.error && prompt.options.length > 0;
}
gsap.registerPlugin(useGSAP);

/** Extra quiet time after the last card lands before rock / hover / redeals may touch slots. */
const DEAL_SETTLE_MS = 500;

export function Board({
  view,
  role,
  onFlip,
  connected = true,
  flipError,
  choiceIds,
  onChoose,
}: {
  view: PublicGameView;
  role: ClientRole;
  onFlip: (cardId: string) => void;
  connected?: boolean;
  flipError?: string | null;
  choiceIds?: readonly string[];
  onChoose?: (cardId: string) => void;
  /** @deprecated Storyteller select/radial removed — kept optional for call-site compatibility. */
  onToggleSelect?: (cardId: string) => void;
  onIntent?: (intent: GameIntent) => void;
}) {
  const spotlight = new Set(view.spotlight || []);
  const cards = [...view.slots, ...(view.tempSlots ?? [])];
  const spotlightSlots = cards
    .flatMap((slot) => slot && spotlight.has(slot.id) ? [slot.slot] : [])
    .join(",");
  const wide = (view.tempSlots ?? []).some(Boolean);
  const choiceKey = choiceIds && view.prompt ? promptKey(view.prompt) : undefined;
  const choiceCount = view.prompt?.selectCount ?? 1;
  const choiceSubtext = choiceKey ? view.prompt?.subtext : undefined;
  const choicePunctuation = choiceSubtext ? "" : ".";
  const choiceSourceSlot = choiceKey ? cards.find((card) => card?.up && card.id === view.prompt?.cardId)?.slot : undefined;
  const [chosen, setChosen] = useState<{ key: string; ids: string[] } | null>(null);
  const previousChoices = chosen?.key === choiceKey ? chosen?.ids ?? [] : [];
  const completedChoice = useRef<{ key: string } | null>(null);
  const dismissPromptSource = useRef<(() => void) | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const spotlightOverlayRef = useRef<HTMLDivElement>(null);
  const spotlightBrightnessRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const lastCardId = useRef(view.last);
  lastCardId.current = view.last;
  const localLocks = useSyncExternalStore(CCLib.SubscribeLocks, CCLib.GetLocks);
  const cardSpotlights = useRef<ReturnType<typeof CCLib.SetupSpotlights> | null>(null);
  const dealtFor = useRef<string | null>(null);
  const rockRef = useRef<gsap.core.Timeline | null>(null);
  const prevSlots = useRef<(string | null)[]>([]);
  const leapDismiss = useRef<(() => void) | null>(null);
  const pendingInspection = useRef<HTMLButtonElement | null>(null);
  const lastHighlight = useRef<string | null>(null);
  const dealTlRef = useRef<gsap.core.Timeline | null>(null);
  const settleTimerRef = useRef<number>(0);

  useEffect(() => {
    if (!gridRef.current || !spotlightOverlayRef.current || !spotlightBrightnessRef.current) return;
    const board = CCLib.SetupSpotlights(gridRef.current, spotlightOverlayRef.current, spotlightBrightnessRef.current, bannerRef.current, () => cardsRef.current, () => lastCardId.current);
    cardSpotlights.current = board;
    return () => {
      board.disconnect();
      cardSpotlights.current = null;
    };
  }, [view.id]);

  useEffect(() => {
    completedChoice.current = null;
    setChosen(null);
    return () => { completedChoice.current = null; };
  }, [view.id, choiceKey, connected]);

  useEffect(() => {
    if (flipError) {
      completedChoice.current = null;
      setChosen(null);
    }
  }, [flipError]);

  useEffect(() => {
    if (choiceKey && completedChoice.current?.key === choiceKey) return;
    const slots = !view.ended && spotlightSlots ? spotlightSlots.split(",").map(Number) : [];
    CCLib.CancelCardPrompt();
    void cardSpotlights.current?.setSlots(slots);
    if (!choiceKey || !connected) return;
    const count = choiceCount > 1 ? choiceCount : "one";
    CCLib.SetBanner(`Select ${count} of the spotlit cards${choicePunctuation}`, choiceSubtext, choiceSourceSlot);
    void CCLib.ShowBanner(undefined, choiceSourceSlot);
    return () => { void CCLib.HideBanner(); };
  }, [view.id, view.ended, spotlightSlots, choiceKey, choiceSourceSlot, choiceCount, choiceSubtext, choicePunctuation, connected, flipError]);

  const flipSourceSlot = cards.find((card) => card?.up && card.id === view.flipSource)?.slot;
  useEffect(() => {
    if (!view.requiredFlips || view.prompt || view.ended) return;
    CCLib.SetBanner(view.requiredFlips === 1 ? "Flip one card." : `Flip ${view.requiredFlips} cards.`, flipSourceSlot);
    void CCLib.ShowBanner(undefined, flipSourceSlot);
    return () => { void CCLib.HideBanner(); };
  }, [view.id, view.requiredFlips, Boolean(view.prompt), view.ended, flipSourceSlot]);

  const pauseRock = useCallback(() => {
    rockRef.current?.pause();
  }, []);

  const resumeRock = useCallback(() => {
    rockRef.current?.resume();
  }, []);

  const closeInspection = useCallback(() => {
    pendingInspection.current = null;
    const dismiss = leapDismiss.current;
    leapDismiss.current = null;
    dismiss?.();
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (leapDismiss.current || pendingInspection.current) closeInspection();
      else if (CCLib.CancelCardPrompt()) void CCLib.SpotlightCards();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [closeInspection]);

  const choosing = Boolean(choiceIds);
  useEffect(() => {
    if (choosing || view.prompt) closeInspection();
  }, [choosing, view.prompt, closeInspection]);

  useEffect(() => {
    if (!choiceSourceSlot || !connected || completedChoice.current?.key === choiceKey) return;
    const dismiss = CCLib.ShowPromptSource(choiceSourceSlot);
    dismissPromptSource.current = dismiss;
    return () => {
      if (dismissPromptSource.current === dismiss) {
        dismiss?.();
        dismissPromptSource.current = undefined;
      }
    };
  }, [view.id, choiceKey, choiceSourceSlot, connected, flipError]);

  const clearDealLock = useCallback(() => {
    gridRef.current?.classList.remove("is-dealing");
  }, []);

  const beginDealLock = useCallback(() => {
    gridRef.current?.classList.add("is-dealing");
  }, []);

  // Table intro only — deal must NOT live in this context. useGSAP revert/kill was
  // aborting mid-drop and leaving rotateX/opacity stuck.
  useGSAP(
    () => {
      if (!tableRef.current) return;
      introTable(tableRef.current);
      return () => {
        rockRef.current?.kill();
        rockRef.current = null;
      };
    },
    { scope: rootRef, dependencies: [view.id] },
  );

  // Initial deal runs in a normal effect so useGSAP context.revert cannot abort it.
  // Strict Mode remounts once: cleanup must clear dealtFor and snap any in-flight
  // drop so the second mount can deal on the live nodes (skipping left cards stuck
  // visible with no animation, and could leave is-dealing / pointer-events none).
  useEffect(() => {
    if (dealtFor.current === view.id) return;
    dealtFor.current = view.id;
    prevSlots.current = cards.map((s) => s?.id ?? null);

    let cancelled = false;
    let finished = false;
    let raf = 0;
    beginDealLock();
    window.clearTimeout(settleTimerRef.current);
    rockRef.current?.kill();
    rockRef.current = null;

    raf = requestAnimationFrame(() => {
      if (cancelled) return;
      const slots = gridRef.current
        ? Array.from(gridRef.current.querySelectorAll(".card-slot:not(.empty)"))
        : [];
      dealTlRef.current =
        dealFromAbove({
          slotEls: slots,
          tableEl: tableRef.current,
          onCardLand: () => playSfx("deal"),
          onComplete: () => {
            // Half-second settle before rock / pointer / replacement path may run.
            settleTimerRef.current = window.setTimeout(() => {
              if (cancelled) return;
              finished = true;
              clearDealLock();
              rockRef.current?.kill();
              rockRef.current = tableRock(tableRef.current);
            }, DEAL_SETTLE_MS);
          },
        }) ?? null;
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settleTimerRef.current);
      const tl = dealTlRef.current;
      dealTlRef.current = null;
      if (tl) tl.kill();
      const grid = gridRef.current;
      if (grid) {
        snapDealRest(Array.from(grid.querySelectorAll(".card-slot:not(.empty)")));
        grid.classList.remove("is-dealing");
      }
      // Incomplete deal (Strict Mode first pass, or aborted id change): allow a fresh run.
      if (!finished) dealtFor.current = null;
    };
  }, [view.id, beginDealLock, clearDealLock]);

  useEffect(() => {
    const prev = prevSlots.current;
    const next = [...view.slots, ...(view.tempSlots ?? [])].map((s) => s?.id ?? null);

    const applyReplacements = () => {
      if (!prev.length) {
        prevSlots.current = next;
        return;
      }
      for (let i = 0; i < next.length; i++) {
        // React remounts the slot on id change before this effect runs, so the
        // DOM node is already the replacement — deal it in; do not discardOffBoard
        // the new card (that left replacements stuck at autoAlpha: 0).
        if (prev[i] !== next[i] && next[i]) {
          const el = gridRef.current?.querySelector(`[data-card-slot="${i + 1}"]`);
          if (el && !el.classList.contains("empty")) {
            snapDealRest([el]);
            CCLib.TrackMotion(new Promise<void>((resolve) => dealFromAbove({
              slotEls: [el],
              tableEl: tableRef.current,
              onCardLand: () => playSfx("deal"),
              onComplete: resolve,
              onInterrupt: resolve,
            })));
          }
        }
      }
      prevSlots.current = next;
    };

    // Do not killTweensOf / redeal while the opening deal is still settling.
    if (gridRef.current?.classList.contains("is-dealing")) {
      const timer = window.setInterval(() => {
        if (!gridRef.current?.classList.contains("is-dealing")) {
          window.clearInterval(timer);
          applyReplacements();
        }
      }, DEAL_SETTLE_MS);
      return () => window.clearInterval(timer);
    }
    applyReplacements();
  }, [view.slots, view.tempSlots, view.discardCount]);

  useEffect(
    () => () => {
      closeInspection();
    },
    [closeInspection],
  );

  useEffect(() => {
    if (!view.highlightId || view.highlightId === lastHighlight.current) return;
    lastHighlight.current = view.highlightId;
    const slot = cardsRef.current.find((card) => card?.id === view.highlightId);
    if (!slot) return;
    const element = gridRef.current?.querySelector(`[data-card-slot="${slot.slot}"]`);
    if (element) selectionPulse(element);
  }, [view.highlightId]);

  const canFlip =
    !view.ended &&
    connected && !view.prompt && !view.locks?.flip && !localLocks.flip &&
    view.mode === "stop" &&
    role === "player";

  const playerChrome = role === "player";
  const activateCard = (slot: NonNullable<PublicGameView["slots"][number]>, element: HTMLButtonElement) => {
    if (choiceIds) {
      if (!connected || !choiceKey || completedChoice.current ||
          !choiceIds.includes(slot.id) || previousChoices.includes(slot.id)) return;
      const ids = [...previousChoices, slot.id];
      setChosen({ key: choiceKey, ids });
      const flash = CCLib.FlashCard(slot.slot);
      const remaining = choiceCount - ids.length;
      if (remaining > 0) {
        CCLib.SetBanner(`Select ${remaining} more ${remaining === 1 ? "card" : "cards"}${choicePunctuation}`, choiceSubtext, choiceSourceSlot);
      } else {
        const completion = { key: choiceKey };
        completedChoice.current = completion;
        dismissPromptSource.current?.();
        dismissPromptSource.current = undefined;
        void Promise.all([flash, CCLib.HideBanner(), cardSpotlights.current?.setSlots([], 0.28)]).then(() => {
          if (completedChoice.current === completion) onChoose?.(ids.join("\n"));
        });
      }
      return;
    }
    if (CCLib.ChooseSpotlitSlot(slot.slot) || leapDismiss.current || pendingInspection.current) return;
    pendingInspection.current = element;
    void CCLib.FlashCard(slot.slot).then(() => {
      if (pendingInspection.current !== element) return;
      pendingInspection.current = null;
      if (!element.isConnected) return;
      pauseRock();
      leapDismiss.current = leapToRead({ source: element, dimRoot: stageRef.current, onDismiss: closeInspection, onDone: resumeRock }).dismiss;
    });
  };

  return (
    <div className="playmat-wrap" ref={rootRef}>
      <div
        className={`table-stage${wide ? " stage-wide" : ""}`}
        ref={stageRef}
      >
        <div className="board-stack" ref={tableRef}>
          <div className="board-thickness" aria-hidden />
          <div className="playmat" aria-label="Complications board">
            <div className="slot-grid" ref={gridRef}>
              {cards.map((slot, index) => {
                const number = index + 1;
                if (number > 10 && !slot) return null;
                const row = number <= 10 ? Math.floor(index / 5) + 1 : number <= 12 ? 1 : 2;
                const column = number <= 10 ? index % 5 + (wide ? 2 : 1) : number % 2 ? 1 : 7;
                return (
                  <CardSlot
                    key={slot?.id ?? `empty-${number}`}
                    slot={slot}
                    position={{ "--slot-row": row, "--slot-column": column } as CSSProperties}
                    highlighted={!!slot && slot.id === view.highlightId}
                    spotlighted={!!slot && spotlight.has(slot.id)}
                    chosen={slot && choiceIds?.includes(slot.id) ? previousChoices.includes(slot.id) : undefined}
                    canFlip={!!slot && !slot.up && canFlip}
                    playerChrome={playerChrome}
                    flipError={flipError}
                    onFlip={() => slot && !CCLib.GetLocks().flip && onFlip(slot.id)}
                    onSelect={(element) => slot && activateCard(slot, element)}
                  />
                );
              })}
            </div>
            <div className="card-spotlight-brightness" ref={spotlightBrightnessRef} aria-hidden />
            <div className="card-spotlight-overlay" ref={spotlightOverlayRef} aria-hidden />
          </div>
        </div>
      </div>
      <div id="playmat-banner" className="deck-banner playmat-banner" ref={bannerRef} role="status">
        <span className="playmat-banner__text" hidden />
        <span className="playmat-banner__subtext" hidden />
      </div>
    </div>
  );
}
