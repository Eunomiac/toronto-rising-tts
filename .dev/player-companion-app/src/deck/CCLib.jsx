import gsap from "gsap";
import { prefersReducedMotion } from "./motion";

const SLOT_COUNT = 10;
const RADIUS_PER_CARD = 0.72;
const OPEN_DURATION = 0.4;
const CLOSE_DURATION = 0.25;
const OPEN_STAGGER = 0.04;

let activeBoard;

/**
 * Replace the current set of spotlights. The promise settles when the transition
 * finishes or a newer call takes over.
 * @param {number | number[]} [cardSlots] Slots 1–10, numbered across each row.
 */
async function SpotlightCards(cardSlots) {
  const requested = Array.isArray(cardSlots) ? cardSlots : [cardSlots];
  const slots = requested.filter((slot) => Number.isInteger(slot) && slot >= 1 && slot <= SLOT_COUNT);
  await activeBoard?.setSlots(slots);
}

export const CCLib = { SpotlightCards };

if (typeof window !== "undefined") window.CCLib = CCLib;

/** Connect the mounted board to CCLib and to spotlights requested by game prompts. */
export function connectCardSpotlights(grid, overlay, brightnessOverlay) {
  const lights = Array.from({ length: SLOT_COUNT }, () => ({ strength: 0 }));
  const darkness = { opacity: 0 };
  let geometry = [];
  let darkOrigin;
  let brightOrigin;
  let transition;

  function render() {
    const darkMask = [];
    const brightMask = [];
    lights.forEach(({ strength }, index) => {
      if (!strength || !geometry[index]) return;
      const { x, y, rx, ry } = geometry[index];
      const bloom = 0.65 + 0.35 * strength;
      const ellipse = `ellipse ${rx * bloom}px ${ry * bloom}px`;
      const darkCenter = `${x - darkOrigin.x}px ${y - darkOrigin.y}px`;
      const brightCenter = `${x - brightOrigin.x}px ${y - brightOrigin.y}px`;
      darkMask.push(`radial-gradient(${ellipse} at ${darkCenter}, rgba(0, 0, 0, ${1 - strength}) 55%, black 100%)`);
      brightMask.push(`radial-gradient(${ellipse} at ${brightCenter}, rgba(0, 0, 0, ${strength}) 55%, transparent 100%)`);
    });
    overlay.style.maskImage = darkMask.join(", ") || "none";
    overlay.style.opacity = String(darkness.opacity);
    // Adding the inverted gradients gives the complement of the intersected dark mask.
    brightnessOverlay.style.maskImage = brightMask.join(", ");
    brightnessOverlay.style.visibility = brightMask.length ? "visible" : "";
  }

  function measure() {
    // Measure in the playmat's layout coordinates, before tilt. Each mask has its own origin.
    darkOrigin = { x: overlay.offsetLeft, y: overlay.offsetTop };
    brightOrigin = { x: brightnessOverlay.offsetLeft, y: brightnessOverlay.offsetTop };
    const gridX = grid.offsetLeft;
    const gridY = grid.offsetTop;
    geometry = Array.from(grid.children, (slot) => ({
      x: gridX + slot.offsetLeft + slot.offsetWidth / 2,
      y: gridY + slot.offsetTop + slot.offsetHeight / 2,
      rx: slot.offsetWidth * RADIUS_PER_CARD,
      ry: slot.offsetHeight * RADIUS_PER_CARD,
    }));
    if (darkness.opacity) render();
  }

  function setSlots(slots, hasTemporarySpotlight = false) {
    transition?.kill();
    const selected = new Set(slots);
    const opacity = selected.size || hasTemporarySpotlight ? 1 : 0;
    const opening = lights.filter((light, index) => selected.has(index + 1) && light.strength < 1);
    const closing = lights.filter((light, index) => !selected.has(index + 1) && light.strength > 0);

    if (prefersReducedMotion()) {
      lights.forEach((light, index) => {
        light.strength = Number(selected.has(index + 1));
      });
      darkness.opacity = opacity;
      render();
      return Promise.resolve();
    }

    if (!opening.length && !closing.length && darkness.opacity === opacity) return Promise.resolve();

    return new Promise((resolve) => {
      transition = gsap.timeline({ onUpdate: render, onComplete: resolve, onInterrupt: resolve });
      if (darkness.opacity !== opacity) {
        transition.to(darkness, { opacity, duration: opacity ? OPEN_DURATION : CLOSE_DURATION }, 0);
      }
      if (closing.length) {
        transition.to(closing, { strength: 0, duration: CLOSE_DURATION, ease: "sine.inOut" }, 0);
      }
      gsap.utils.shuffle(opening).forEach((light, index) => {
        transition.to(light, { strength: 1, duration: OPEN_DURATION, ease: "sine.inOut" }, index * OPEN_STAGGER);
      });
    });
  }

  measure();
  const resize = new ResizeObserver(measure);
  resize.observe(grid);

  const board = {
    setSlots,
    disconnect() {
      resize.disconnect();
      transition?.kill();
      overlay.style.removeProperty("mask-image");
      overlay.style.removeProperty("opacity");
      brightnessOverlay.style.removeProperty("mask-image");
      brightnessOverlay.style.removeProperty("visibility");
      if (activeBoard === board) activeBoard = undefined;
    },
  };
  activeBoard = board;
  return board;
}
