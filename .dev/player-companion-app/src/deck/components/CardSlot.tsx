import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import type { PublicGameView } from "../engine/game";
import {
  clearMagneticLift,
  enhancePulse,
  magneticLift,
  negateFlash,
  physicalFlip,
  pressFeedback,
} from "../motion";

type Slot = NonNullable<PublicGameView["slots"][number]>;

function faceSrcFor(slot: Slot): string {
  return `/assets/cards/${slot.imageStem}${slot.enhanced ? "_enhanced" : ""}.webp`;
}

function overlaySrc(value: number): string {
  if (value < 0) return `/assets/overlays/overlay-revalue-neg${Math.abs(value)}.webp`;
  return `/assets/overlays/overlay-revalue-${value}.webp`;
}

export function CardSlot({
  slot,
  selected,
  highlighted,
  spotlighted,
  canFlip,
  storyteller,
  playerChrome,
  onFlip,
  onSelect,
  onContextMenu,
  onFaceUpEnter,
  onFaceUpLeave,
}: {
  slot: Slot | null;
  selected: boolean;
  highlighted?: boolean;
  spotlighted?: boolean;
  canFlip: boolean;
  storyteller: boolean;
  playerChrome: boolean;
  onFlip: () => void;
  onSelect: () => void;
  onContextMenu: (e: ReactMouseEvent | { clientX: number; clientY: number; preventDefault(): void }) => void;
  onFaceUpEnter: (el: HTMLButtonElement) => void;
  onFaceUpLeave: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const wasUp = useRef(slot?.up ?? false);
  const wasEnhanced = useRef(!!slot?.enhanced);
  const wasNegated = useRef(!!slot?.negated);
  const trackedId = useRef(slot?.id ?? null);
  const longPress = useRef<number | null>(null);
  const flipping = useRef(false);
  const onFaceUpEnterRef = useRef(onFaceUpEnter);
  onFaceUpEnterRef.current = onFaceUpEnter;

  // State (not a ref) so hover handlers switch to leap-to-read as soon as the flip finishes.
  const [faceUpChrome, setFaceUpChrome] = useState(() => slot?.up ?? false);

  // Reset transition trackers when this button hosts a different card id.
  useEffect(() => {
    if (!slot) return;
    if (trackedId.current !== slot.id) {
      trackedId.current = slot.id;
      wasUp.current = slot.up;
      wasEnhanced.current = slot.enhanced;
      wasNegated.current = slot.negated;
      setFaceUpChrome(slot.up);
      flipping.current = false;
    }
  }, [slot]);

  useEffect(() => {
    if (!slot) return;
    // Face art arrives only after the server marks the card up — animate then.
    if (slot.up && !wasUp.current && slot.imageStem) {
      wasUp.current = true;
      flipping.current = true;
      setFaceUpChrome(false);
      clearMagneticLift(ref.current);
      physicalFlip(ref.current, faceSrcFor(slot), () => {
        flipping.current = false;
        setFaceUpChrome(true);
        // Pointer often never leaves during the flip — open the read hover if still over.
        const el = ref.current;
        if (el?.matches(":hover")) {
          onFaceUpEnterRef.current(el);
        }
      });
      return;
    }
    if (slot.up && wasUp.current) {
      ref.current?.classList.add("is-flipped");
      setFaceUpChrome(true);
    }
    if (!slot.up) {
      flipping.current = false;
      setFaceUpChrome(false);
    }
  }, [slot]);

  useEffect(() => {
    if (!slot) return;
    if (slot.enhanced && !wasEnhanced.current) {
      enhancePulse(ref.current);
    }
    wasEnhanced.current = slot.enhanced;
  }, [slot?.id, slot?.enhanced]);

  useEffect(() => {
    if (!slot) return;
    if (slot.negated && !wasNegated.current) {
      negateFlash(ref.current);
    }
    wasNegated.current = slot.negated;
  }, [slot?.id, slot?.negated]);

  if (!slot) {
    return <div className="card-slot empty" aria-hidden />;
  }

  // Art is allowed in the DOM only after the public view includes imageStem (face-up).
  const faceSrc = slot.imageStem ? faceSrcFor(slot) : "";
  const showRevalue =
    faceUpChrome &&
    slot.revalued &&
    Number.isInteger(slot.value) &&
    slot.value >= -5 &&
    slot.value <= 10;

  return (
    <button
      ref={ref}
      type="button"
      className={[
        "card-slot",
        faceUpChrome ? "face-up" : "face-down",
        faceUpChrome ? "is-flipped" : "",
        selected && storyteller ? "selected" : "",
        highlighted ? "highlight-pick" : "",
        spotlighted ? "is-spotlight" : "",
        canFlip ? "flippable" : "",
        playerChrome ? "player-chrome" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={() => {
        if (flipping.current || ref.current?.classList.contains("is-flipping")) return;
        pressFeedback(ref.current);
        if (!slot.up && canFlip) {
          // Do not paint the face locally — wait for the revealed public view.
          clearMagneticLift(ref.current);
          flipping.current = true;
          onFlip();
          return;
        }
        if (slot.up) onSelect();
      }}
      onContextMenu={(e) => {
        if (!storyteller || !slot.up) return;
        e.preventDefault();
        onContextMenu(e);
      }}
      onPointerDown={(e) => {
        if (!storyteller || !slot.up || e.pointerType === "mouse") return;
        longPress.current = window.setTimeout(() => {
          onContextMenu({
            preventDefault() {},
            clientX: e.clientX,
            clientY: e.clientY,
          });
        }, 480);
      }}
      onPointerUp={() => {
        if (longPress.current) window.clearTimeout(longPress.current);
      }}
      onPointerEnter={() => {
        if (!ref.current) return;
        if (flipping.current || ref.current.classList.contains("is-flipping")) return;
        if (!faceUpChrome) {
          magneticLift(ref.current, true);
          return;
        }
        onFaceUpEnter(ref.current);
      }}
      onPointerLeave={() => {
        if (longPress.current) window.clearTimeout(longPress.current);
        if (flipping.current || ref.current?.classList.contains("is-flipping")) return;
        if (!faceUpChrome) {
          magneticLift(ref.current, false);
          return;
        }
        onFaceUpLeave();
      }}
      disabled={faceUpChrome ? false : !canFlip}
      aria-label={
        faceUpChrome && slot.name
          ? `${slot.name}${slot.enhanced ? " (enhanced)" : ""}${slot.negated ? " (negated)" : ""}`
          : `Face-down complication in slot ${slot.slot}`
      }
    >
      <span className="card-shadow" aria-hidden />
      <div className="card-flipper">
        <div className="face-back">
          <img src="/assets/card-back.webp" alt="" draggable={false} />
        </div>
        <div className="face-front">
          {/* No src while face-down — inspector HTML must not name the card. */}
          <img
            className="card-face"
            {...(faceSrc ? { src: faceSrc } : {})}
            alt=""
            draggable={false}
          />
          {faceUpChrome && slot.negated && (
            <img
              className="card-overlay negated"
              src="/assets/overlays/overlay-negated.webp"
              alt=""
            />
          )}
          {showRevalue && (
            <img
              className="card-overlay revalue"
              src={overlaySrc(slot.value)}
              alt=""
            />
          )}
        </div>
      </div>
    </button>
  );
}
