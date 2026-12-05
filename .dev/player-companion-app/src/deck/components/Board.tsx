import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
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

export function isCardSelection(view: PublicGameView) {
  const prompt = view.prompt;
  return !view.ended && (prompt?.purpose === "board" || prompt?.purpose === "watch") &&
    prompt.input === "select" && !prompt.error && prompt.options.length > 0;
}
import { CardSlot } from "./CardSlot";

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
  const hasTemporarySpotlight = (view.tempSlots || []).some((slot) => slot && spotlight.has(slot.id));
  const choiceKey = choiceIds?.join(",");
  const [chosen, setChosen] = useState<{ key: string; ids: string[] } | null>(null);
  const previousChoices = chosen?.key === choiceKey ? chosen?.ids ?? [] : [];
  const [readyChoice, setReadyChoice] = useState<string>();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const spotlightOverlayRef = useRef<HTMLDivElement>(null);
  const spotlightBrightnessRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const isRemoved = useCallback((id: string) => !cardsRef.current.some((card) => card?.id === id), []);
  const localLocks = useSyncExternalStore(CCLib.SubscribeLocks, CCLib.GetLocks);
  const cardSpotlights = useRef<ReturnType<typeof CCLib.SetupSpotlights> | null>(null);
  const dealtFor = useRef<string | null>(null);
  const rockRef = useRef<gsap.core.Timeline | null>(null);
  const prevSlots = useRef<(string | null)[]>([]);
  const leapDismiss = useRef<(() => void) | null>(null);
  const lastHighlight = useRef<string | null>(null);
  const playedSelections = useRef<{ gameId: string; sequence: number } | null>(null);
  const dealTlRef = useRef<gsap.core.Timeline | null>(null);
  const settleTimerRef = useRef<number>(0);

  useEffect(() => {
    if (!gridRef.current || !spotlightOverlayRef.current || !spotlightBrightnessRef.current) return;
    const board = CCLib.SetupSpotlights(gridRef.current, spotlightOverlayRef.current, spotlightBrightnessRef.current, bannerRef.current, () => cardsRef.current);
    cardSpotlights.current = board;
    return () => {
      board.disconnect();
      cardSpotlights.current = null;
    };
  }, [view.id]);

  useEffect(() => {
    const slots = !view.ended && spotlightSlots ? spotlightSlots.split(",").map(Number) : [];
    const remaining = slots.filter((slot) => !previousChoices.includes(cardsRef.current.find((card) => card?.slot === slot)?.id ?? ""));
    CCLib.CancelCardPrompt();
    setReadyChoice(undefined);
    const lighting = cardSpotlights.current?.setSlots(remaining, !view.ended && hasTemporarySpotlight);
    if (!choiceKey || !lighting) return;
    let cancelled = false;
    void lighting.then(() => {
      if (cancelled) return;
      const count = (view.prompt?.selectCount ?? 1) - previousChoices.length;
      CCLib.SetBanner(count > 1 ? `Select ${count} of the spotlit cards.` : "Select one of the spotlit cards.");
      void CCLib.ShowBanner();
      setReadyChoice(choiceKey);
    });
    return () => { cancelled = true; void CCLib.HideBanner(); };
  }, [view.id, view.ended, spotlightSlots, hasTemporarySpotlight, choiceKey, chosen, view.prompt?.selectCount]);

  useEffect(() => {
    setChosen(null);
  }, [view.id, choiceKey]);

  useEffect(() => {
    const events = view.randomSelections ?? [];
    const latest = events.at(-1)?.sequence ?? 0;
    const previous = playedSelections.current;
    playedSelections.current = { gameId: view.id, sequence: latest };
    if (previous?.gameId !== view.id || view.prompt || view.ended) return;
    const pending = events.filter((event) => event.sequence > previous.sequence);
    if (!pending.length) return;
    let cancelled = false;
    void (async () => {
      for (const event of pending) {
        if (cancelled) return;
        const winner = cardsRef.current.find((card) => card?.up && card.id === event.chosen);
        if (!winner) continue;
        const slots = cardsRef.current.flatMap((card) => card?.up && event.candidates.includes(card.id) ? [card.slot] : []);
        await CCLib.AnimateRandomCard(slots, winner.slot);
      }
    })();
    return () => { cancelled = true; };
  }, [view.id, view.randomSelections, view.prompt, view.ended]);

  useEffect(() => {
    if (!view.requiredFlips || view.prompt || view.ended) return;
    CCLib.SetBanner(view.requiredFlips === 1 ? "Flip one card." : `Flip ${view.requiredFlips} cards.`);
    void CCLib.ShowBanner();
    return () => { void CCLib.HideBanner(); };
  }, [view.id, view.requiredFlips, view.prompt, view.ended]);

  const pauseRock = useCallback(() => {
    rockRef.current?.pause();
  }, []);

  const resumeRock = useCallback(() => {
    rockRef.current?.resume();
  }, []);

  const closeInspection = useCallback(() => {
    const dismiss = leapDismiss.current;
    leapDismiss.current = null;
    dismiss?.();
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (leapDismiss.current) closeInspection();
      else if (CCLib.CancelCardPrompt()) void CCLib.SpotlightCards();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [closeInspection]);

  const choosing = Boolean(choiceIds);
  useEffect(() => {
    if (choosing) closeInspection();
  }, [choosing, closeInspection]);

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
          const el = gridRef.current?.parentElement?.querySelector(`[data-card-slot="${i + 1}"]`);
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
      leapDismiss.current?.();
      leapDismiss.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!view.highlightId || view.highlightId === lastHighlight.current) return;
    lastHighlight.current = view.highlightId;
    const idx = view.slots.findIndex((s) => s?.id === view.highlightId);
    if (idx < 0) return;
    const el = gridRef.current?.querySelectorAll(".card-slot")[idx];
    if (el) selectionPulse(el);
  }, [view.highlightId, view.slots]);

  const canFlip =
    !view.ended &&
    connected && !view.prompt && !view.locks?.flip && !localLocks.flip &&
    view.mode === "stop" &&
    role === "player";

  const playerChrome = role === "player";
  const activateCard = (slot: NonNullable<PublicGameView["slots"][number]>, element: HTMLButtonElement) => {
    if (choiceIds) {
      if (!choiceKey || readyChoice !== choiceKey || !choiceIds.includes(slot.id) || previousChoices.includes(slot.id)) return;
      const ids = [...previousChoices, slot.id];
      if (ids.length === view.prompt?.selectCount) onChoose?.(ids.join("\n"));
      else setChosen({ key: choiceKey, ids });
      return;
    }
    if (CCLib.ChooseSpotlitSlot(slot.slot) || leapDismiss.current) return;
    pauseRock();
    leapDismiss.current = leapToRead({ source: element, dimRoot: stageRef.current, onDismiss: closeInspection, onDone: resumeRock }).dismiss;
  };

  return (
    <div className="playmat-wrap" ref={rootRef}>
      <div
        className={`table-stage${(view.tempSlots || []).some(Boolean) ? " stage-wide" : ""}`}
        ref={stageRef}
      >
        <div className="board-stack" ref={tableRef}>
          <div className="board-thickness" aria-hidden />
          <div className="playmat" aria-label="Complications board">
            <div className="slot-grid" ref={gridRef}>
              {view.slots.map((slot, index) => (
                <CardSlot
                  key={slot?.id ?? `empty-${index}`}
                  slot={slot}
                  highlighted={!!slot && slot.id === view.highlightId}
                  canFlip={!!slot && !slot.up && canFlip}
                  playerChrome={playerChrome}
                  flipError={flipError}
                  isRemoved={isRemoved}
                  onFlip={() => slot && !CCLib.GetLocks().flip && onFlip(slot.id)}
                  onSelect={(element) => slot && activateCard(slot, element)}
                />
              ))}
            </div>
            <div className="card-spotlight-brightness" ref={spotlightBrightnessRef} aria-hidden />
            <div className="card-spotlight-overlay" ref={spotlightOverlayRef} aria-hidden />
            {(view.tempSlots || []).some(Boolean) && (
              <div className={`temp-slots${spotlight.size ? " has-spotlight" : ""}`}>
                {(view.tempSlots || []).map((slot, index) => (
                  <CardSlot
                    key={slot?.id ?? `temp-${index}`}
                    slot={slot}
                    highlighted={!!slot && slot.id === view.highlightId}
                    spotlighted={!!slot && spotlight.has(slot.id)}
                    canFlip={!!slot && !slot.up && canFlip}
                    playerChrome={playerChrome}
                    flipError={flipError}
                    isRemoved={isRemoved}
                    onFlip={() => slot && !CCLib.GetLocks().flip && onFlip(slot.id)}
                    onSelect={(element) => slot && activateCard(slot, element)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <div id="playmat-banner" className="playmat-banner" ref={bannerRef} role="status" />
    </div>
  );
}
