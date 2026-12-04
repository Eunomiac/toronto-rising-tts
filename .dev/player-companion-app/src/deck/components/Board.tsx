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

  const pauseRock = useCallback(() => {
    rockRef.current?.pause();
  }, []);

  const resumeRock = useCallback(() => {
    rockRef.current?.resume();
  }, []);

  useGSAP(
    () => {
      if (!tableRef.current) return;
      introTable(tableRef.current);
      rockRef.current?.kill();
      const startRock = window.setTimeout(() => {
        rockRef.current = tableRock(tableRef.current);
      }, 1100);

      if (dealtFor.current === view.id) {
        return () => window.clearTimeout(startRock);
      }
      dealtFor.current = view.id;
      prevSlots.current = view.slots.map((s) => s?.id ?? null);

      let raf = 0;
      let dealTl: gsap.core.Timeline | undefined;
      const slotNodes = () =>
        gridRef.current
          ? Array.from(gridRef.current.querySelectorAll(".card-slot:not(.empty)"))
          : [];

      raf = requestAnimationFrame(() => {
        dealTl = dealFromAbove({
          slotEls: slotNodes(),
          tableEl: tableRef.current,
          onCardLand: () => playSfx("deal"),
        });
      });
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(startRock);
        rockRef.current?.kill();
        // useGSAP context.revert() also kills in-flight deal tweens; snap so
        // cards never stay at the drop "from" pose (opacity 0 / rotateX -28).
        dealTl?.kill();
        snapDealRest(slotNodes());
        // Strict Mode remount must deal again — do not keep the first pass's flag.
        dealtFor.current = null;
      };
    },
    { scope: rootRef, dependencies: [view.id] },
  );

  useEffect(() => {
    const prev = prevSlots.current;
    const next = view.slots.map((s) => s?.id ?? null);
    if (prev.length === 10) {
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
    }
    prevSlots.current = next;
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
