import gsap from "gsap";
import { discardOffBoard, flashCard, leapToRead, prefersReducedMotion } from "./motion";

// #region CONSTANTS & CONFIGURATION
/** The primary grid has slots 1–10, followed by four spill-over slots. */
const BOARD = {
  slotCount: 14,
  /** Spotlight ellipse, as a fraction of each slot's width and height. */
  radiusPerCard: 0.72,
};

/** Steady open and close when the spotlight set changes. */
const SPOTLIGHT = {
  openDuration: 1.5,
  closeDuration: 1.5,
  openStagger: 0.4,
  unlit: { strength: 0, glow: 0, radius: 1 },
  lit: { strength: 1, glow: 1, radius: 1 },
};

/**
 * Losing cards sputter out, then the winner holds before the board lights restore.
 * closeStart is how long after a card's flicker begins before its opening starts to close.
 * closeEase is a GSAP ease: none, linear, power0–power4, quad, cubic, quart, quint, strong,
 * sine, circ, expo, back, bounce, elastic (optional .in / .out / .inOut), steps(n), or an ease function.
 * closeEaseIntensity: 0 = linear, 1 = the selected ease, above 1 = stronger.
 */
const FLICKER = {
  stagger: 0.85,
  duration: 1.75,
  count: 16,
  closeStart: 1.25,
  closeEase: "power2.in",
  closeEaseIntensity: 0.8,
  winnerHold: 2.5,
};

/** Time to read the instruction after the banner reaches its resting position. */
const RANDOM_GUIDANCE_MS = 700;

// #endregion

// #region HELPER FUNCTIONS
let activeBoard;
let manualLocks = 0;
let animationLocks = 0;
let locks = { endGame: false, flip: false };
let pendingChoice;
const lockListeners = new Set();
const actionBits = { EndGame: 1, FlipCard: 2 };

function updateLocks() {
  const bits = manualLocks | (animationLocks ? 3 : 0);
  const endGame = Boolean(bits & actionBits.EndGame);
  const flip = Boolean(bits & actionBits.FlipCard);
  if (endGame === locks.endGame && flip === locks.flip) return;
  locks = { endGame, flip };
  lockListeners.forEach((listener) => listener());
}

function holdActions() {
  animationLocks++;
  updateLocks();
  return () => {
    animationLocks--;
    updateLocks();
  };
}

function slotNumbers(cardSlots) {
  const requested = Array.isArray(cardSlots) ? cardSlots : [cardSlots];
  return [...new Set(requested.filter((slot) => Number.isInteger(slot) && slot >= 1 && slot <= BOARD.slotCount))];
}

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function flickerKeyframes() {
  const keyframes = [];
  const pulseWindow = FLICKER.duration * 0.93;
  let previousEnd = 0;

  for (let index = 0; index < FLICKER.count; index++) {
    const progress = (index + 1) / FLICKER.count;
    // Shorten the gaps as the light goes out, leaving a little time for the final fade.
    const end = pulseWindow * (1 - (1 - progress) ** 1.5);
    const duration = end - previousEnd;
    const peak = 1 - 0.6 * progress;
    keyframes.push(
      { glow: peak * 0.25, duration: duration * 0.45 },
      { glow: peak, duration: duration * 0.55 },
    );
    previousEnd = end;
  }

  keyframes.push({ glow: 0, duration: FLICKER.duration - previousEnd });
  return keyframes;
}

function createCloseEase() {
  const ease = gsap.parseEase(FLICKER.closeEase);
  if (typeof ease !== "function") throw new Error(`Invalid flicker close ease: ${FLICKER.closeEase}`);
  if (!Number.isFinite(FLICKER.closeEaseIntensity) || FLICKER.closeEaseIntensity < 0) {
    throw new RangeError("Flicker close-ease intensity must be a nonnegative number.");
  }

  return (progress) => {
    if (progress === 0 || progress === 1) return progress;
    // Scale the departure from linear against the room left before the endpoint.
    const difference = gsap.utils.clamp(0, 1, ease(progress)) - progress;
    const room = difference < 0 ? progress : 1 - progress;
    const fraction = Math.abs(difference) / room;
    const scaled = 1 - (1 - fraction) ** FLICKER.closeEaseIntensity;
    return progress + Math.sign(difference) * room * scaled;
  };
}

// #endregion

// #region CCLIB LIBRARY FUNCTIONS
const CCLib = {};
let runRoomHelper;
const boardMotion = new Set();
CCLib.TrackMotion = (animation) => {
  if (!animation) return;
  boardMotion.add(animation);
  void animation.then(() => boardMotion.delete(animation), () => boardMotion.delete(animation));
};
CCLib.WaitForMotion = async () => {
  // React's card effects register their animations after the view is committed.
  if (document.visibilityState === "visible") {
    await Promise.race([
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      new Promise((resolve) => window.setTimeout(resolve, 90)),
    ]);
  }
  await Promise.allSettled(boardMotion);
};
CCLib.BindRoomHelpers = (run) => {
  runRoomHelper = run;
  return () => {
    if (runRoomHelper === run) runRoomHelper = undefined;
  };
};

async function roomHelper(helper) {
  if (!runRoomHelper) throw new Error("Open a local player room to use this helper.");
  return runRoomHelper(helper);
}

async function animateRoomHelper(helper) {
  const result = await roomHelper(helper);
  await CCLib.WaitForMotion();
  return result;
}

CCLib.Defer = () => roomHelper({ name: "Defer" });
CCLib.Undefer = () => animateRoomHelper({ name: "Undefer" });
CCLib.RequireFlips = (count) => roomHelper({ name: "RequireFlips", count });
CCLib.ReconcileCardEffects = (cardId) => animateRoomHelper({ name: "ReconcileCardEffects", cardId });
CCLib.RefreshBoard = (reshuffle = false, minFaceDown) => animateRoomHelper({ name: "RefreshBoard", reshuffle, minFaceDown });
CCLib.CheckAutoEnd = (isForcing = false) => roomHelper({ name: "CheckAutoEnd", isForcing });
CCLib.CheckCategories = () => animateRoomHelper({ name: "CheckCategories" });
CCLib.PromptPlayerModal = (prompt, inputType, selectOptions, selectCount = 1) =>
  roomHelper({ name: "PromptPlayerModal", prompt, inputType, selectOptions, selectCount });
CCLib.CreateStorytellerNotice = (player, project, notice) =>
  roomHelper({ name: "CreateStorytellerNotice", player, project, notice });
CCLib.RevalueCard = (slot, value) => animateRoomHelper({ name: "RevalueCard", slot, value });
CCLib.EnhanceCard = (slot, isReversing = false) => animateRoomHelper({ name: "EnhanceCard", slot, isReversing });
CCLib.NegateCard = (slot, isReversing = false) => animateRoomHelper({ name: "NegateCard", slot, isReversing });
CCLib.DiscardCard = (slot) => animateRoomHelper({ name: "DiscardCard", slot });
CCLib.GetLocks = () => locks;
CCLib.SubscribeLocks = (listener) => {
  lockListeners.add(listener);
  return () => lockListeners.delete(listener);
};
CCLib.Lock = (action) => {
  manualLocks |= action === undefined ? 3 : actionBits[action];
  updateLocks();
};
CCLib.Unlock = (action) => {
  manualLocks &= ~(action === undefined ? 3 : actionBits[action]);
  updateLocks();
};

CCLib.CancelCardPrompt = () => {
  const choice = pendingChoice;
  if (!choice) return false;
  pendingChoice = undefined;
  void choice.board.animateBanner(false);
  choice.resolve(null);
  return true;
};

CCLib.ChooseSpotlitSlot = (slot) => {
  const choice = pendingChoice;
  if (!choice) return false;
  if (choice.accepting && choice.slots.has(slot)) {
    choice.accepting = false;
    choice.flash = CCLib.FlashCard(slot);
    choice.resolve(choice.board.card(slot));
  }
  return true;
};

/**
 * Attach the mounted card grid and its light layers. Call this when the board is prepared, not from a gameplay prompt.
 * @param {HTMLElement} grid - The grid element containing the card slots.
 * @param {HTMLElement} overlay - The overlay element containing the dark mask.
 * @param {HTMLElement} brightnessOverlay - The brightness overlay element containing the bright mask.
 */
CCLib.SetupSpotlights = function(grid, overlay, brightnessOverlay, banner, getCards, getLastCardId) {
  const lights = Array.from({ length: BOARD.slotCount }, () => ({ ...SPOTLIGHT.unlit }));
  const darkness = { opacity: 0 };
  let geometry = [];
  let darkOrigin;
  let brightOrigin;
  let transition;
  let transitionVersion = 0;
  let bannerAnimation;
  let bannerShowing = false;
  let bannerContentVersion = 0;
  const bannerText = banner?.querySelector(".playmat-banner__text");
  const bannerSubtext = banner?.querySelector(".playmat-banner__subtext");
  const cardElement = (slot) => grid.querySelector(`[data-card-slot="${slot}"]`);
  const latestCardSlot = () => getCards?.().find((card) => card?.up && card.id === getLastCardId?.())?.slot;

  function animateBanner(show, duration) {
    bannerAnimation?.kill();
    if (!banner) return Promise.resolve();
    if (show && bannerText?.hidden && bannerSubtext?.hidden) show = false;
    bannerShowing = show;
    if (show) banner.setAttribute("data-banner-active", "");
    const reducedMotion = prefersReducedMotion();
    const fade = reducedMotion ? 0 : 0.22;
    return new Promise((resolve) => {
      bannerAnimation = gsap.timeline({
        onComplete: () => {
          if (!bannerShowing) banner.removeAttribute("data-banner-active");
          resolve();
        },
        onInterrupt: resolve,
      });
      if (show && !reducedMotion) {
        const restingTop = (banner.offsetParent?.getBoundingClientRect().top ?? 0) + banner.offsetTop;
        const centerY = (window.innerHeight - banner.offsetHeight) / 2 - restingTop;
        bannerAnimation.fromTo(banner, { y: centerY, autoAlpha: 0 }, { autoAlpha: 1, duration: fade });
        bannerAnimation.to(banner, { y: 0, duration: 0.56, ease: "power2.inOut" }, "+=0.16");
      } else {
        bannerAnimation.to(banner, { ...(show ? { y: 0 } : {}), autoAlpha: Number(show), duration: fade });
      }
      if (show && Number.isFinite(duration) && duration >= 0) {
        bannerAnimation.to(banner, { autoAlpha: 0, duration: fade, onComplete: () => { bannerShowing = false; } }, `+=${duration}`);
      }
    });
  }

  function render() {
    const darkMask = [];
    const brightMask = [];
    lights.forEach(({ strength, glow, radius }, index) => {
      if ((!strength && !glow) || !geometry[index]) return;
      const { x, y, rx, ry } = geometry[index];
      const bloom = (0.65 + 0.35 * strength) * radius;
      const ellipse = `ellipse ${rx * bloom}px ${ry * bloom}px`;
      if (strength) {
        const center = `${x - darkOrigin.x}px ${y - darkOrigin.y}px`;
        darkMask.push(`radial-gradient(${ellipse} at ${center}, rgba(0, 0, 0, ${1 - strength}) 55%, black 100%)`);
      }
      if (glow) {
        const center = `${x - brightOrigin.x}px ${y - brightOrigin.y}px`;
        brightMask.push(`radial-gradient(${ellipse} at ${center}, rgba(0, 0, 0, ${glow}) 55%, transparent 100%)`);
      }
    });
    overlay.style.maskImage = darkMask.join(", ") || "none";
    overlay.style.opacity = String(darkness.opacity);
    // Pool edges combine in the same way as the openings when both layers are fully lit.
    brightnessOverlay.style.maskImage = brightMask.join(", ");
    brightnessOverlay.style.visibility = brightMask.length ? "visible" : "";
  }

  function measure() {
    // Measure in the playmat's layout coordinates, before tilt. Each mask has its own origin.
    darkOrigin = { x: overlay.offsetLeft, y: overlay.offsetTop };
    brightOrigin = { x: brightnessOverlay.offsetLeft, y: brightnessOverlay.offsetTop };
    const gridX = grid.offsetLeft;
    const gridY = grid.offsetTop;
    geometry = Array.from({ length: BOARD.slotCount }, (_, index) => {
      const slot = cardElement(index + 1);
      if (!slot) return null;
      return {
        x: gridX + slot.offsetLeft + slot.offsetWidth / 2,
        y: gridY + slot.offsetTop + slot.offsetHeight / 2,
        rx: slot.offsetWidth * BOARD.radiusPerCard,
        ry: slot.offsetHeight * BOARD.radiusPerCard,
      };
    });
    if (darkness.opacity) render();
  }

  function replaceTransition() {
    transitionVersion++;
    transition?.kill();
    transition = undefined;
  }

  function animate(build) {
    return new Promise((resolve) => {
      transition = gsap.timeline({ onUpdate: render, onComplete: resolve, onInterrupt: resolve });
      build(transition);
    });
  }

  function setSlots(slots, closeDuration = SPOTLIGHT.closeDuration) {
    replaceTransition();
    measure();
    const selected = new Set(slots);
    const opacity = selected.size ? 1 : 0;
    const opening = lights.filter((light, index) => selected.has(index + 1) && (light.strength < 1 || light.glow < 1));
    const closing = lights.filter((light, index) => !selected.has(index + 1) && (light.strength > 0 || light.glow > 0));

    if (prefersReducedMotion()) {
      lights.forEach((light, index) => {
        Object.assign(light, selected.has(index + 1) ? SPOTLIGHT.lit : SPOTLIGHT.unlit);
      });
      darkness.opacity = opacity;
      render();
      return Promise.resolve();
    }

    if (!opening.length && !closing.length && darkness.opacity === opacity) return Promise.resolve();

    return animate((timeline) => {
      if (darkness.opacity !== opacity) {
        timeline.to(darkness, { opacity, duration: opacity ? SPOTLIGHT.openDuration : closeDuration }, 0);
      }
      if (closing.length) {
        timeline.to(closing, { strength: 0, glow: 0, duration: closeDuration, ease: "sine.inOut" }, 0);
        timeline.set(closing, { radius: 1 }, ">");
      }
      shuffle(opening).forEach((light, index) => {
        timeline.to(light, { ...SPOTLIGHT.lit, duration: SPOTLIGHT.openDuration, ease: "sine.inOut" }, index * SPOTLIGHT.openStagger);
      });
    });
  }

  function flickerOutAndHold(slots, winner) {
    replaceTransition();
    const extinguishing = slots.map((slot) => lights[slot - 1]);
    const reducedMotion = prefersReducedMotion();
    if (reducedMotion) {
      extinguishing.forEach((light) => Object.assign(light, SPOTLIGHT.unlit));
      render();
    }

    return animate((timeline) => {
      if (!reducedMotion && extinguishing.length) {
        const closeStart = gsap.utils.clamp(0, FLICKER.duration, FLICKER.closeStart);
        const closeEase = createCloseEase();
        shuffle(extinguishing).forEach((light, index) => {
          const start = index * FLICKER.stagger;
          // Let the glow sputter independently while the opening closes continuously.
          timeline.to(light, { keyframes: flickerKeyframes(), ease: "none" }, start);
          timeline.to(light, {
            strength: 0,
            radius: 0,
            duration: FLICKER.duration - closeStart,
            ease: closeEase,
          }, start + closeStart);
          timeline.set(light, { radius: 1 }, ">");
        });
      }
      if (!reducedMotion && extinguishing.length) {
        timeline.to(lights[winner - 1], { glow: 0.55, duration: 0.18, repeat: 1, yoyo: true });
      }
      // Keep the last light visible before restoring the board.
      timeline.to({}, { duration: FLICKER.winnerHold });
    });
  }

  measure();
  const resize = new ResizeObserver(measure);
  resize.observe(grid);

  const board = {
    card(slot) { return getCards?.().find((card) => card?.slot === slot) ?? null; },
    cardElement,
    latestCardSlot,
    candidateSlots(cardSlots) {
      if (cardSlots === undefined) {
        return getCards?.().flatMap((card) => card?.up ? [card.slot] : []) ?? [];
      }
      return slotNumbers(cardSlots).filter((slot) => board.card(slot));
    },
    setSlots,
    flickerOutAndHold,
    replaceTransition,
    animateBanner,
    bannerShowing: () => bannerShowing,
    setBanner(text, subtext) {
      const version = ++bannerContentVersion;
      for (const [line, value] of [[bannerText, text], [bannerSubtext, subtext]]) {
        if (!line) continue;
        line.textContent = value ?? "";
        line.hidden = !value;
      }
      return () => version === bannerContentVersion ? animateBanner(false) : Promise.resolve();
    },
    async finishedCurrentTransition(animation) {
      const version = transitionVersion;
      await animation;
      return activeBoard === board && version === transitionVersion;
    },
    disconnect() {
      resize.disconnect();
      replaceTransition();
      if (pendingChoice?.board === board) CCLib.CancelCardPrompt();
      bannerAnimation?.kill();
      if (banner) {
        bannerShowing = false;
        board.setBanner();
        gsap.set(banner, { clearProps: "opacity,visibility,transform" });
        banner.removeAttribute("data-banner-active");
      }
      overlay.style.removeProperty("mask-image");
      overlay.style.removeProperty("opacity");
      brightnessOverlay.style.removeProperty("mask-image");
      brightnessOverlay.style.removeProperty("visibility");
      if (activeBoard === board) {
        activeBoard = undefined;
        CCLib.Unlock();
      }
    },
  };
  activeBoard = board;
  return board;
}

/**
 * Replace the current set of spotlights. The promise settles when the transition
 * finishes or a newer call takes over.
 * @param {number | number[]} [cardSlots] Primary or spill-over slot numbers.
 */
CCLib.SpotlightCards = async function(cardSlots) {
  CCLib.CancelCardPrompt();
  await activeBoard?.setSlots(slotNumbers(cardSlots));
}

CCLib.SetBanner = (text, subtext, sourceSlot) => {
  if (typeof subtext === "number") {
    sourceSlot = subtext;
    subtext = undefined;
  }
  activeBoard?.setBanner(text, subtext);
  if (activeBoard?.bannerShowing()) void CCLib.FlashCard(sourceSlot ?? activeBoard.latestCardSlot());
};
CCLib.ShowBanner = (duration, sourceSlot) => Promise.all([
  activeBoard?.animateBanner(true, duration),
  CCLib.FlashCard(sourceSlot ?? activeBoard?.latestCardSlot()),
]).then(() => undefined);
CCLib.HideBanner = () => activeBoard?.animateBanner(false) ?? Promise.resolve();

const flashing = new WeakMap();
CCLib.FlashCard = (slotNum) => {
  const element = activeBoard?.cardElement(slotNum)?.querySelector(".face-front");
  if (!element) return Promise.resolve();
  const current = flashing.get(element);
  if (current) return current;
  const animation = flashCard(element).finally(() => flashing.delete(element));
  flashing.set(element, animation);
  return animation;
};

CCLib.AnimateDiscard = (slotNum) => new Promise((resolve) => {
  discardOffBoard(activeBoard?.cardElement(slotNum) ?? null, resolve);
});

CCLib.ShowPromptSource = (slot) => {
  const card = activeBoard?.card(slot);
  if (!card?.up) return;
  const source = activeBoard.cardElement(slot);
  if (source) return leapToRead({
    source, dimRoot: null, informational: true, promptName: card.name,
  }).dismiss;
};

CCLib.PromptSelectCard = async function(cardSlots, sourceSlot, subtext) {
  const board = activeBoard;
  const slots = board?.candidateSlots(cardSlots).filter((slot) => board.card(slot)?.up);
  if (!slots?.length) return null;
  CCLib.CancelCardPrompt();
  const release = holdActions();
  const dismissSource = CCLib.ShowPromptSource(sourceSlot ?? board.latestCardSlot());
  let choice;
  const picked = new Promise((resolve) => {
    choice = { board, slots: new Set(slots), resolve, accepting: false };
    pendingChoice = choice;
  });
  try {
    CCLib.SetBanner("Select one of the spotlit cards.", subtext, sourceSlot ?? board.latestCardSlot());
    if (!(await board.finishedCurrentTransition(board.setSlots(slots))) || pendingChoice !== choice) return null;
    choice.accepting = true;
    void CCLib.ShowBanner(undefined, sourceSlot ?? board.latestCardSlot());
    return await picked;
  } finally {
    dismissSource?.();
    if (pendingChoice === choice) {
      pendingChoice = undefined;
      await Promise.all([board.animateBanner(false), board.setSlots([], 0.28), choice.flash]);
    }
    release();
  }
};

/**
 * Animate the selection of a random card from a provided subset of card slots.
 * @param {number | number[]} [cardSlots] Defaults to all face-up cards.
 */
CCLib.SelectRandomCard = (cardSlots) => animateSelection(cardSlots);
CCLib.AnimateRandomCard = (cardSlots, winner, subtext) => animateSelection(cardSlots, winner, subtext);

async function animateSelection(cardSlots, selectedSlot, subtext) {
  const board = activeBoard;
  const slots = board?.candidateSlots(cardSlots).filter((slot) => board.card(slot)?.up);
  if (!slots?.length) return null;
  if (selectedSlot !== undefined && !slots.includes(selectedSlot)) return null;
  const cards = new Map(slots.map((slot) => [slot, board.card(slot)]));

  CCLib.CancelCardPrompt();
  board.replaceTransition();
  const release = holdActions();
  const hideBanner = board.setBanner("Choosing a random card", subtext);
  try {
    if (!(await board.finishedCurrentTransition(board.animateBanner(true)))) return null;
    const readingTime = new Promise((resolve) => window.setTimeout(resolve, RANDOM_GUIDANCE_MS));
    if (!(await board.finishedCurrentTransition(readingTime))) return null;
    if (!(await board.finishedCurrentTransition(CCLib.SpotlightCards(slots)))) return null;
    const winner = selectedSlot ?? slots[Math.floor(Math.random() * slots.length)];
    const losers = slots.filter((slot) => slot !== winner);
    if (!(await board.finishedCurrentTransition(board.flickerOutAndHold(losers, winner)))) return null;
    if (!(await board.finishedCurrentTransition(CCLib.SpotlightCards()))) return null;
    const selected = cards.get(winner);
    return selected?.id === board.card(winner)?.id ? selected ?? null : null;
  } finally {
    await hideBanner();
    release();
  }
}

export {CCLib};

if (typeof window !== "undefined") window.CCLib = CCLib;

// #endregion
