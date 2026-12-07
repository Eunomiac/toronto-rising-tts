import gsap from "gsap";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Rest tip — mostly pitch toward the viewer, no static yaw skew. */
export function tableRestTip(): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 14, y: 0 };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return { x: 10, y: 0 };
  }
  if (window.matchMedia("(max-width: 900px), (max-height: 700px)").matches) {
    return { x: 12, y: 0 };
  }
  return { x: 14, y: 0 };
}

export function introTable(stage: Element | null) {
  if (!stage) return;
  const tip = tableRestTip();
  if (prefersReducedMotion()) {
    gsap.set(stage, { rotateX: tip.x, rotateY: 0, rotateZ: 0, y: 0, autoAlpha: 1 });
    return;
  }
  gsap.fromTo(
    stage,
    { rotateX: tip.x + 16, rotateY: 0, rotateZ: 0, y: 80, autoAlpha: 0.4 },
    {
      rotateX: tip.x,
      rotateY: 0,
      rotateZ: 0,
      y: 0,
      autoAlpha: 1,
      duration: 1.05,
      ease: "power3.out",
    },
  );
}

/** Gentle rock in 3D — pauses cleanly via returned tween. */
export function tableRock(table: Element | null): gsap.core.Timeline | null {
  if (!table || prefersReducedMotion()) return null;
  const tip = tableRestTip();
  gsap.set(table, { rotateX: tip.x, rotateY: 0, rotateZ: 0, transformOrigin: "50% 50%" });
  const tl = gsap.timeline({ repeat: -1, defaults: { ease: "sine.inOut" } });
  tl.to(table, { rotateX: tip.x + 1.2, rotateY: 1.5, rotateZ: 0.25, duration: 3.4 })
    .to(table, { rotateX: tip.x - 0.6, rotateY: -1.4, rotateZ: -0.2, duration: 3.8 })
    .to(table, { rotateX: tip.x + 0.5, rotateY: 0.8, rotateZ: 0.12, duration: 3.0 })
    .to(table, { rotateX: tip.x, rotateY: 0, rotateZ: 0, duration: 2.8 });
  return tl;
}

export function floatBob(els: Element[]): gsap.core.Timeline | null {
  if (!els.length || prefersReducedMotion()) return null;
  const tl = gsap.timeline({ repeat: -1 });
  els.forEach((el, i) => {
    tl.to(
      el,
      {
        y: i % 2 === 0 ? -7 : 6,
        rotate: i % 2 === 0 ? -1.2 : 1.4,
        duration: 2.8 + i * 0.35,
        yoyo: true,
        repeat: -1,
        ease: "sine.inOut",
      },
      0,
    );
  });
  return tl;
}

export function tableJolt(table: Element | null) {
  if (!table || prefersReducedMotion()) return;
  gsap.fromTo(
    table,
    { y: 0 },
    { y: 4, duration: 0.07, yoyo: true, repeat: 1, ease: "power2.out" },
  );
}

/** Resting deal pose — use after kill/revert so cards never stay mid-drop. */
const CARD_REST_Z = 2;

export function snapDealRest(slotEls: Element | Element[] | NodeListOf<Element>) {
  const list = Array.from(slotEls as ArrayLike<Element>);
  if (!list.length) return;
  gsap.killTweensOf(list);
  gsap.set(list, { autoAlpha: 1, y: 0, z: CARD_REST_Z, rotateX: 0, scale: 1, scaleY: 1 });
}

/**
 * Cards drop from above onto their slots.
 * Prefer fromTo; callers must snapDealRest if they kill/revert mid-deal (useGSAP cleanup).
 */
export function dealFromAbove(opts: {
  slotEls: Element[];
  tableEl?: Element | null;
  onCardLand?: (index: number) => void;
  onComplete?: () => void;
  onInterrupt?: () => void;
}): gsap.core.Timeline | undefined {
  const { slotEls, tableEl, onCardLand, onComplete, onInterrupt } = opts;
  if (!slotEls.length) {
    onComplete?.();
    return;
  }
  if (prefersReducedMotion()) {
    snapDealRest(slotEls);
    onComplete?.();
    return;
  }

  const tl = gsap.timeline({ onComplete, onInterrupt });
  slotEls.forEach((slot, i) => {
    gsap.killTweensOf(slot);
    tl.fromTo(
      slot,
      { autoAlpha: 0, y: -420 - (i % 5) * 30, z: CARD_REST_Z, rotateX: -28, scale: 0.92, scaleY: 1 },
      {
        autoAlpha: 1,
        y: 0,
        rotateX: 0,
        scale: 1,
        duration: 0.55,
        ease: "power3.in",
        overwrite: "auto",
        onComplete: () => {
          gsap.fromTo(
            slot,
            { scaleY: 0.9 },
            { scaleY: 1, duration: 0.2, ease: "back.out(2.4)", overwrite: "auto" },
          );
          if (i % 3 === 0) tableJolt(tableEl ?? null);
          onCardLand?.(i);
        },
      },
      i * 0.05,
    );
  });
  return tl;
}

/** Lift shared by a held card and a reveal on another client. */
const FLIP_RAISE = { y: -48, z: 60, scale: 1.06 } as const;

export function holdToFlip(slot: HTMLElement, onReady: () => void) {
  const duration = 0.45;
  return prefersReducedMotion()
    ? gsap.delayedCall(duration, onReady)
    : gsap.to(slot, { ...FLIP_RAISE, duration, ease: "power2.out", overwrite: "auto", onComplete: onReady });
}

/** Turn the back edge-on while the player waits for the authoritative face. */
export function startHeldTurn(slot: HTMLElement) {
  const flipper = slot.querySelector(".card-flipper");
  if (flipper && !prefersReducedMotion()) {
    gsap.to(flipper, { rotateY: 90, duration: 0.22, ease: "power1.inOut", overwrite: "auto" });
  }
}

export function releaseFlipHold(slot: HTMLElement, turning = false) {
  gsap.to(slot, { y: 0, z: CARD_REST_Z, scale: 1, duration: prefersReducedMotion() ? 0 : 0.2, overwrite: "auto" });
  const flipper = turning ? slot.querySelector(".card-flipper") : null;
  if (flipper) gsap.to(flipper, { rotateY: 0, duration: 0.2, overwrite: "auto", clearProps: "transform" });
}
/** Real face art is 630×879 (not the old 416×542 authoring note). */
export const CARD_ASPECT = 879 / 630;

/**
 * Face-up inspection: enlarge and flatten toward the player, anchored on the
 * slot's screen position (does not fly to viewport center).
 * The inspection opens from an explicit card activation.
 */
export function leapToRead(opts: {
  source: HTMLElement;
  dimRoot: HTMLElement | null;
  onDone?: () => void;
  onDismiss?: () => void;
  informational?: boolean;
  promptName?: string;
}): { clone: HTMLElement; dismiss: () => void } {
  const { source, dimRoot, informational } = opts;
  const rect = source.getBoundingClientRect();
  const images = source.querySelectorAll(".face-front > img");

  dimRoot?.classList.add("stage-dimmed");
  if (!informational) source.classList.add("leap-source");

  const clone = document.createElement("div");
  let backdrop: HTMLDivElement | undefined;
  clone.className = "leap-clone";
  for (const img of images) clone.appendChild(img.cloneNode());
  if (informational) {
    document.body.appendChild(clone);
    clone.classList.add("leap-clone--prompt");
  } else {
    clone.setAttribute("role", "dialog");
    clone.setAttribute("aria-label", source.getAttribute("aria-label") || "Card inspection");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "leap-clone__close";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close card inspection");
    backdrop = document.createElement("div");
    backdrop.className = "leap-backdrop";
    backdrop.setAttribute("aria-hidden", "true");
    if (opts.onDismiss) {
      backdrop.addEventListener("click", opts.onDismiss);
      close.addEventListener("click", opts.onDismiss);
    }
    clone.appendChild(close);
    document.body.append(backdrop, clone);
    close.focus({ preventScroll: true });
  }

  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  // True portrait from visual width (projected rect height is foreshortened).
  const startW = Math.max(rect.width, 1);
  const startH = startW * CARD_ASPECT;
  const startX = cx - startW / 2;
  const startY = cy - startH / 2;

  // Grow in place (~1.55×), then soft-clamp so edges stay near the cursor/slot.
  let targetW = startW * 1.55;
  let targetH = targetW * CARD_ASPECT;
  const pad = 12;
  const maxW = Math.min(window.innerWidth - pad * 2, startW * 1.75);
  const maxH = Math.min(window.innerHeight - pad * 2, startH * 1.75);
  if (targetW > maxW) {
    targetW = maxW;
    targetH = targetW * CARD_ASPECT;
  }
  if (targetH > maxH) {
    targetH = maxH;
    targetW = targetH / CARD_ASPECT;
  }
  let targetX = cx - targetW / 2;
  let targetY = cy - targetH / 2;
  targetX = Math.min(Math.max(pad, targetX), window.innerWidth - targetW - pad);
  targetY = Math.min(Math.max(pad, targetY), window.innerHeight - targetH - pad);

  gsap.set(clone, {
    position: "fixed",
    left: 0,
    top: 0,
    width: startW,
    height: startH,
    x: startX,
    y: startY,
    rotateX: 14,
    rotateY: 0,
    z: 0,
    zIndex: 80,
    opacity: informational || prefersReducedMotion() ? 1 : 0,
    borderRadius: 10,
    overflow: "visible",
    boxShadow: "0 28px 70px rgba(0,0,0,0.6)",
  });
  if (!informational) gsap.set(source, { opacity: 0 });

  const pose = {
    width: targetW,
    height: targetH,
    x: targetX,
    y: targetY,
    rotateX: 0,
    rotateY: 0,
  };

  let resize: (() => void) | undefined;
  let collapseTimer: number | undefined;
  if (informational) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "leap-clone__toggle";
    toggle.textContent = opts.promptName ?? "Card";
    toggle.setAttribute("aria-label", `Collapse ${toggle.textContent}`);
    toggle.setAttribute("aria-expanded", "true");
    clone.appendChild(toggle);
    let collapsed = false;
    const applyPose = (animate: boolean) => {
      const width = Math.min(window.innerWidth - 24, 300);
      const next = collapsed
        ? { ...pose, width, height: 32, x: (window.innerWidth - width) / 2, y: 0 }
        : pose;
      const duration = animate && !prefersReducedMotion() ? 0.28 : 0;
      toggle.style.pointerEvents = collapsed && duration ? "none" : "";
      gsap.to(clone, { ...next, duration, ease: "power2.inOut", overwrite: "auto",
        onComplete: () => { toggle.style.pointerEvents = ""; } });
    };
    const setCollapsed = (value: boolean) => {
      collapsed = value;
      clone.classList.toggle("is-collapsed", collapsed);
      toggle.setAttribute("aria-expanded", String(!collapsed));
      toggle.setAttribute("aria-label", `${collapsed ? "Expand" : "Collapse"} ${toggle.textContent}`);
      applyPose(true);
    };
    collapseTimer = window.setTimeout(() => setCollapsed(true), 2000);
    toggle.addEventListener("click", () => {
      window.clearTimeout(collapseTimer);
      setCollapsed(!collapsed);
    });
    resize = () => { if (collapsed) applyPose(false); };
    window.addEventListener("resize", resize);
  }

  if (prefersReducedMotion()) {
    gsap.set(clone, pose);
  } else {
    gsap.to(clone, {
      ...pose,
      opacity: 1,
      duration: 0.42,
      ease: "power3.out",
    });
  }
  const negate = clone.querySelector(".card-overlay.negated");
  if (negate) gsap.to(negate, { opacity: 0.5, duration: prefersReducedMotion() ? 0 : 0.42 });

  const dismiss = () => {
    gsap.killTweensOf(clone);
    if (informational) {
      window.clearTimeout(collapseTimer);
      if (resize) window.removeEventListener("resize", resize);
      clone.remove();
      return;
    }
    const home = source.getBoundingClientRect();
    const hcx = home.left + home.width / 2;
    const hcy = home.top + home.height / 2;
    const homeW = Math.max(home.width, 1);
    const homeH = homeW * CARD_ASPECT;
    const finish = () => {
      backdrop?.remove();
      clone.remove();
      gsap.set(source, { clearProps: "opacity" });
      source.classList.remove("leap-source");
      dimRoot?.classList.remove("stage-dimmed");
      if (source.isConnected && document.activeElement === document.body) source.focus({ preventScroll: true });
      opts.onDone?.();
    };
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    gsap.to(clone, {
      width: homeW,
      height: homeH,
      x: hcx - homeW / 2,
      y: hcy - homeH / 2,
      rotateX: 14,
      opacity: 0,
      duration: 0.34,
      ease: "power2.in",
      onComplete: finish,
    });
  };

  return { clone, dismiss };
}

/**
 * Physical flip: leap up, rotateY 180 with face preloaded on the reverse side.
 */
export function physicalFlip(
  slotEl: HTMLElement | null,
  faceSrc: string,
  onDone?: () => void,
  fromRaised = false,
) {
  if (!slotEl) {
    onDone?.();
    return;
  }
  const flipper = slotEl.querySelector(".card-flipper") as HTMLElement | null;
  const front = slotEl.querySelector(".face-front") as HTMLElement | null;
  // Only update the React-owned face image — never insert a second <img>
  // (a leftover base face was covering enhanced art after ST enhance).
  if (front && faceSrc) {
    const frontImg = front.querySelector("img.card-face") as HTMLImageElement | null;
    if (frontImg) frontImg.src = faceSrc;
    for (const orphan of Array.from(
      front.querySelectorAll("img:not(.card-face):not(.card-overlay)"),
    )) {
      orphan.remove();
    }
  }

  if (!flipper || prefersReducedMotion()) {
    slotEl.classList.add("is-flipped");
    slotEl.classList.remove("is-flipping");
    onDone?.();
    return;
  }

  gsap.killTweensOf(slotEl);
  gsap.killTweensOf(flipper);
  slotEl.classList.add("is-flipping");
  const tl = gsap.timeline({
    onComplete: () => {
      slotEl.classList.add("is-flipped");
      slotEl.classList.remove("is-flipping");
      gsap.set(flipper, { clearProps: "transform" });
      gsap.set(slotEl, { y: 0, z: CARD_REST_Z, scale: 1 });
      onDone?.();
    },
    onInterrupt: onDone,
  });
  // A held card may already be turning edge-on. Other clients still lift first.
  if (!fromRaised) tl.to(slotEl, { ...FLIP_RAISE, duration: 0.22, ease: "power2.out" });
  const turned = fromRaised ? Number(gsap.getProperty(flipper, "rotationY")) : 0;
  tl.to(flipper, {
    rotateY: 180,
    duration: 0.48 * (180 - turned) / 180,
    ease: fromRaised ? "power1.out" : "power2.inOut",
  });
  tl.to(slotEl, {
    y: 0,
    z: CARD_REST_Z,
    scale: 1,
    duration: 0.28,
    ease: "power2.in",
  });
}

/** Discard: slide down the board, then fall into the abyss. */
export function discardOffBoard(
  slotEl: Element | null,
  onComplete?: () => void,
) {
  if (!slotEl) {
    onComplete?.();
    return;
  }
  if (prefersReducedMotion()) {
    gsap.set(slotEl, { autoAlpha: 0 });
    onComplete?.();
    return;
  }
  const tl = gsap.timeline({
    onComplete: () => {
      gsap.set(slotEl, { autoAlpha: 0, y: 0, rotateZ: 0 });
      onComplete?.();
    },
    onInterrupt: onComplete,
  });
  tl.to(slotEl, {
    y: 180,
    rotateZ: 8,
    duration: 0.45,
    ease: "power1.in",
  });
  tl.to(slotEl, {
    y: 520,
    rotateZ: 22,
    autoAlpha: 0,
    duration: 0.4,
    ease: "power2.in",
  });
}

export function flashCard(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const finish = () => {
      el.style.removeProperty("filter");
      resolve();
    };
    gsap.fromTo(el, { filter: "brightness(1) drop-shadow(0 0 1px rgba(255, 233, 176, 0))" }, {
      filter: "brightness(2.45) drop-shadow(0 0 10px rgba(255, 233, 176, 0.65))",
      duration: 0.14,
      repeat: 5,
      yoyo: true,
      ease: "sine.inOut",
      overwrite: "auto",
      onComplete: finish,
      onInterrupt: finish,
    });
  });
}

export function negateFlash(el: Element | null) {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el.querySelector(".card-overlay.negated"),
    { autoAlpha: 0, scale: 1.12 },
    { autoAlpha: 1, scale: 1, duration: 0.32, ease: "power2.out" },
  );
}

/** Pick Random winner — gold outline pulse visible to ST and player. */
export function selectionPulse(el: Element | null) {
  if (!el || prefersReducedMotion()) {
    el?.classList.add("highlight-pick");
    window.setTimeout(() => el?.classList.remove("highlight-pick"), 900);
    return;
  }
  el.classList.add("highlight-pick");
  gsap.fromTo(
    el,
    { filter: "brightness(1)" },
    {
      filter: "brightness(1.25)",
      duration: 0.18,
      yoyo: true,
      repeat: 3,
      ease: "power1.inOut",
      onComplete: () => el.classList.remove("highlight-pick"),
    },
  );
}

export function totalsPunch(el: Element | null) {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { scale: 1 },
    { scale: 1.1, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.out" },
  );
}

export function waxSeal(el: Element | null) {
  if (!el) return;
  if (prefersReducedMotion()) {
    gsap.set(el, { autoAlpha: 1, scale: 1 });
    return;
  }
  gsap.fromTo(
    el,
    { autoAlpha: 0, scale: 1.4, rotate: -12 },
    { autoAlpha: 1, scale: 1, rotate: 0, duration: 0.55, ease: "back.out(1.6)" },
  );
}

export function bannerIn(el: Element | null) {
  if (!el) return;
  if (prefersReducedMotion()) {
    gsap.set(el, { autoAlpha: 1, y: 0 });
    return;
  }
  gsap.fromTo(
    el,
    { autoAlpha: 0, y: 10 },
    { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" },
  );
}

export function menuFan(el: Element | null) {
  if (!el) return;
  if (prefersReducedMotion()) {
    gsap.set(el, { autoAlpha: 1, scale: 1 });
    return;
  }
  gsap.fromTo(
    el,
    { autoAlpha: 0, scale: 0.7 },
    { autoAlpha: 1, scale: 1, duration: 0.28, ease: "back.out(1.7)" },
  );
}

/** @deprecated kept for any leftover imports */
export function dealFromDeck(opts: {
  deckEl: Element | null;
  slotEls: Element[];
  tableEl?: Element | null;
  onCardLand?: (index: number) => void;
  onComplete?: () => void;
}) {
  dealFromAbove(opts);
}

export function burnReveal(slotEl: Element | null, onDone?: () => void) {
  physicalFlip(slotEl as HTMLElement | null, "", onDone);
}

export function selectLift(_el: Element | null, _on: boolean) {
  /* Player side: no selection outline / lift chrome. */
}

export function dealSlots(container: Element | null) {
  if (!container) return;
  dealFromAbove({
    slotEls: Array.from(container.querySelectorAll(".card-slot:not(.empty)")),
  });
}
