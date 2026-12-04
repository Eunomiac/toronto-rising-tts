import { useCallback, useEffect, useRef } from "react";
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
import { CardSlot } from "./CardSlot";

gsap.registerPlugin(useGSAP);

/** Extra quiet time after the last card lands before rock / hover / redeals may touch slots. */
const DEAL_SETTLE_MS = 500;

export function Board({
  view,
  role,
  onFlip,
}: {
  view: PublicGameView;
  role: ClientRole;
  onFlip: (cardId: string) => void;
  /** @deprecated Storyteller select/radial removed — kept optional for call-site compatibility. */
  onToggleSelect?: (cardId: string) => void;
  onIntent?: (intent: GameIntent) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const dealtFor = useRef<string | null>(null);
  const rockRef = useRef<gsap.core.Timeline | null>(null);
  const prevSlots = useRef<(string | null)[]>([]);
  const leapDismiss = useRef<(() => void) | null>(null);
  const lastHighlight = useRef<string | null>(null);
  const dealTlRef = useRef<gsap.core.Timeline | null>(null);
  const settleTimerRef = useRef<number>(0);

  const pauseRock = useCallback(() => {
    rockRef.current?.pause();
  }, []);

  const resumeRock = useCallback(() => {
    rockRef.current?.resume();
  }, []);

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

  // Initial deal runs in a normal effect so GSAP context cleanup cannot interrupt it.
  useEffect(() => {
    if (dealtFor.current === view.id) return;
    dealtFor.current = view.id;
    prevSlots.current = view.slots.map((s) => s?.id ?? null);

    let cancelled = false;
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
      // Leave in-flight deal tweens alone — killing them was the interrupt.
      // Strict Mode remount keeps dealtFor so the second mount skips a second deal;
      // fresh nodes render at rest (visible), which is preferable to mid-drop kills.
      dealTlRef.current = null;
    };
  }, [view.id, beginDealLock, clearDealLock]);

  useEffect(() => {
    const prev = prevSlots.current;
    const next = view.slots.map((s) => s?.id ?? null);

    const applyReplacements = () => {
      if (prev.length !== 10) {
        prevSlots.current = next;
        return;
      }
      for (let i = 0; i < 10; i++) {
        // React remounts the slot on id change before this effect runs, so the
        // DOM node is already the replacement — deal it in; do not discardOffBoard
        // the new card (that left replacements stuck at autoAlpha: 0).
        if (prev[i] !== next[i] && next[i]) {
          const el = gridRef.current?.querySelectorAll(".card-slot")[i];
          if (el && !el.classList.contains("empty")) {
            snapDealRest([el]);
            dealFromAbove({
              slotEls: [el],
              tableEl: tableRef.current,
              onCardLand: () => playSfx("deal"),
            });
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
  }, [view.slots, view.discardCount]);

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
    view.mode === "stop" &&
    !view.exhausted &&
    role === "player";

  const playerChrome = role === "player";

  return (
    <div className="playmat-wrap" ref={rootRef}>
      <div className="table-stage" ref={stageRef}>
        <div className="board-stack" ref={tableRef}>
          <div className="board-thickness" aria-hidden />
          <div className="playmat" aria-label="Complications board">
            <div className="slot-grid" ref={gridRef}>
              {view.slots.map((slot, index) => (
                <CardSlot
                  key={slot?.id ?? `empty-${index}`}
                  slot={slot}
                  selected={false}
                  highlighted={!!slot && slot.id === view.highlightId}
                  canFlip={!!slot && !slot.up && canFlip}
                  storyteller={false}
                  playerChrome={playerChrome}
                  onFlip={() => slot && onFlip(slot.id)}
                  onSelect={() => {}}
                  onContextMenu={() => {}}
                  onFaceUpEnter={(el) => {
                    if (leapDismiss.current) return;
                    pauseRock();
                    const { dismiss } = leapToRead({
                      source: el,
                      dimRoot: stageRef.current,
                    });
                    leapDismiss.current = dismiss;
                  }}
                  onFaceUpLeave={() => {
                    if (!leapDismiss.current) return;
                    const dismiss = leapDismiss.current;
                    leapDismiss.current = null;
                    dismiss();
                    resumeRock();
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
