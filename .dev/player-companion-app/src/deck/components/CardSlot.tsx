import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { PublicGameView } from "../engine/game";
import { CCLib } from "../CCLib";
import {
  animateDiscard,
  flashCard,
  holdToFlip,
  negateFlash,
  physicalFlip,
  releaseFlipHold,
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
  position,
  highlighted,
  spotlighted,
  canFlip,
  playerChrome,
  onFlip,
  onSelect,
  flipError,
  isRemoved,
}: {
  slot: Slot | null;
  position: CSSProperties;
  highlighted?: boolean;
  spotlighted?: boolean;
  canFlip: boolean;
  playerChrome: boolean;
  onFlip: () => void;
  onSelect: (element: HTMLButtonElement) => void;
  flipError?: string | null;
  isRemoved?: (cardId: string) => boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const wasUp = useRef(slot?.up ?? false);
  const previousSlot = useRef(slot);
  const currentSlot = useRef(slot);
  currentSlot.current = slot;
  const hold = useRef<ReturnType<typeof holdToFlip> | null>(null);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const awaitingReveal = useRef(false);
  const revealTimeout = useRef<number>(0);
  const flipping = useRef(false);
  const [faceUpChrome, setFaceUpChrome] = useState(() => slot?.up ?? false);

  function cancelHold(cancelRequest = false) {
    pointer.current = null;
    if (awaitingReveal.current && !cancelRequest) return;
    if (!hold.current && !awaitingReveal.current) return;
    hold.current?.kill();
    hold.current = null;
    awaitingReveal.current = false;
    window.clearTimeout(revealTimeout.current);
    if (ref.current) releaseFlipHold(ref.current);
  }

  function startHold() {
    if (!ref.current || !canFlip || ref.current.closest(".is-dealing") || hold.current || awaitingReveal.current || flipping.current) return;
    hold.current = holdToFlip(ref.current, () => {
      hold.current = null;
      awaitingReveal.current = true;
      revealTimeout.current = window.setTimeout(() => cancelHold(true), 5000);
      onFlip();
    });
  }

  useEffect(() => () => {
    hold.current?.kill();
    window.clearTimeout(revealTimeout.current);
  }, []);

  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      const card = currentSlot.current;
      if (element && card?.up && isRemoved?.(card.id)) CCLib.TrackMotion(animateDiscard(element));
    };
  }, [isRemoved]);

  useEffect(() => {
    if (!slot?.up && (!canFlip || flipError)) cancelHold(true);
  }, [canFlip, flipError, slot?.up]);

  useEffect(() => {
    if (!slot) return;
    // Face art arrives only after the server marks the card up — animate then.
    if (slot.up && !wasUp.current && slot.imageStem) {
      wasUp.current = true;
      flipping.current = true;
      setFaceUpChrome(false);
      const raised = awaitingReveal.current;
      awaitingReveal.current = false;
      hold.current?.kill();
      hold.current = null;
      window.clearTimeout(revealTimeout.current);
      physicalFlip(ref.current, faceSrcFor(slot), () => {
        flipping.current = false;
        setFaceUpChrome(true);
      }, raised);
      return;
    }
    if (slot.up && wasUp.current && !flipping.current) {
      ref.current?.classList.add("is-flipped");
      setFaceUpChrome(true);
    }
    if (!slot.up) {
      flipping.current = false;
      setFaceUpChrome(false);
    }
  }, [slot]);

  useEffect(() => {
    const before = previousSlot.current;
    previousSlot.current = slot;
    if (!before?.up || !slot?.up) return;
    if (slot.enhanced !== before.enhanced || slot.negated !== before.negated ||
        slot.value !== before.value || slot.revalued !== before.revalued) {
      CCLib.TrackMotion(flashCard(ref.current?.querySelector(".card-flipper") ?? null));
    }
    if (slot.negated && !before.negated) negateFlash(ref.current);
  }, [slot]);

  if (!slot) {
    return <div className="card-slot empty" style={position} aria-hidden />;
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
      data-card-slot={slot.slot}
      style={position}
      className={[
        "card-slot",
        faceUpChrome ? "face-up" : "face-down",
        faceUpChrome ? "is-flipped" : "",
        highlighted ? "highlight-pick" : "",
        spotlighted ? "is-spotlight" : "",
        canFlip ? "flippable" : "",
        playerChrome ? "player-chrome" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={(event) => {
        if (flipping.current) return;
        if (faceUpChrome) onSelect(event.currentTarget);
        else if (event.detail === 0) startHold();
      }}
      onPointerDown={(event) => {
        if (!canFlip || !event.isPrimary || event.button !== 0 || event.currentTarget.closest(".is-dealing")) return;
        pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        startHold();
      }}
      onPointerMove={(event) => {
        const start = pointer.current;
        if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 20) cancelHold();
      }}
      onPointerUp={() => cancelHold()}
      onPointerCancel={() => cancelHold()}
      onLostPointerCapture={() => cancelHold()}
      onBlur={() => cancelHold()}
      onContextMenu={(event) => { if (canFlip) event.preventDefault(); }}
      onKeyDown={(event) => {
        if (!canFlip || (event.key !== " " && event.key !== "Enter")) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat && !event.currentTarget.closest(".is-dealing")) startHold();
      }}
      onKeyUp={(event) => {
        if (!canFlip || (event.key !== " " && event.key !== "Enter")) return;
        event.preventDefault();
        cancelHold();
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
