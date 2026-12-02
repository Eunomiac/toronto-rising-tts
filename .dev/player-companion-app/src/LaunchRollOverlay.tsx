import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import {
  STANDARD_DIE_BODY_SRC,
  STANDARD_DIE_GLYPH_SRC,
  formatLaunchPoolSummary,
  formatLaunchResultHeadline,
  performLaunchRoll,
  type LaunchDieFace,
  type LaunchPoolInput,
  type LaunchRollOutcome,
} from "./launchRoll";

gsap.registerPlugin(useGSAP);

export type LaunchRollOverlayProps = LaunchPoolInput & {
  title: string;
  skillName: string;
  advLabel: string;
  difficulty: number;
  busy?: boolean;
  onConfirm: (outcome: LaunchRollOutcome) => void;
  onRetry: (outcome: LaunchRollOutcome) => void;
  onAbandon: (outcome: LaunchRollOutcome) => void;
  onComplicate: (outcome: LaunchRollOutcome) => void;
  onClose: () => void;
};

type LaunchPhase = "idle" | "rolling" | "done";

export function LaunchRollOverlay({
  title,
  skillName,
  skillDots,
  specialty,
  advLabel,
  advantageDots,
  launchModifier,
  difficulty,
  busy = false,
  onConfirm,
  onRetry,
  onAbandon,
  onComplicate,
  onClose,
}: LaunchRollOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const trayVeilRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const summaryInnerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const rollBtnRef = useRef<HTMLButtonElement>(null);
  const resultActionsRef = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<LaunchPhase>("idle");
  const [outcome, setOutcome] = useState<LaunchRollOutcome | null>(null);

  const poolLine = formatLaunchPoolSummary({
    skillName,
    skillDots,
    specialty,
    advLabel,
    advDots: advantageDots,
    launchModifier,
    difficulty,
  });

  const prefersReducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    import.meta.env.MODE === "test";

  const startRoll = () => {
    if (phase !== "idle" || busy) return;
    const next = performLaunchRoll({
      skillDots,
      specialty,
      advantageDots,
      launchModifier,
      difficulty,
    });
    setOutcome(next);
    setPhase("rolling");
  };

  useGSAP(
    () => {
      if (phase !== "rolling" || !outcome) return;

      const tray = trayRef.current;
      const trayVeil = trayVeilRef.current;
      const summary = summaryRef.current;
      const summaryInner = summaryInnerRef.current;
      const closeBtn = closeBtnRef.current;
      const rollBtn = rollBtnRef.current;
      const resultActions = resultActionsRef.current;
      if (!tray) return;

      const dice = tray.querySelectorAll<HTMLElement>(".launch-roll__die");
      const blanks = tray.querySelectorAll<HTMLElement>(".launch-roll__die--blank");
      const dieShadow = "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.65))";
      const blankDim = `brightness(0.48) ${dieShadow}`;
      const exitChrome = [closeBtn, rollBtn].filter(Boolean);
      const summaryBorder = summaryBorderColor(outcome);
      const trayBorderLit = "rgba(219, 199, 114, 0.45)";
      const reduced = prefersReducedMotion();

      if (reduced) {
        gsap.set([rollBtn, closeBtn, resultActions, summaryInner, trayVeil].filter(Boolean), {
          clearProps: "all",
        });
        gsap.set(dice, { clearProps: "all" });
        if (blanks.length > 0) gsap.set(blanks, { filter: blankDim });
        if (closeBtn) gsap.set(closeBtn, { autoAlpha: 0, display: "none" });
        if (rollBtn) gsap.set(rollBtn, { autoAlpha: 0, display: "none" });
        if (trayVeil) gsap.set(trayVeil, { autoAlpha: 0 });
        if (tray) gsap.set(tray, { borderColor: trayBorderLit });
        if (summary) gsap.set(summary, { borderColor: summaryBorder });
        if (summaryInner) gsap.set(summaryInner, { autoAlpha: 1, y: 0 });
        if (resultActions) gsap.set(resultActions, { autoAlpha: 1, y: 0 });
        setPhase("done");
        return;
      }

      if (summaryInner) gsap.set(summaryInner, { autoAlpha: 0, y: 12 });
      if (resultActions) gsap.set(resultActions, { autoAlpha: 0, y: 10 });
      if (trayVeil) gsap.set(trayVeil, { autoAlpha: 1 });
      gsap.set(tray, { borderColor: "#000000" });
      if (summary) gsap.set(summary, { borderColor: "#000000" });
      gsap.set(dice, {
        autoAlpha: 0,
        y: -80,
        rotation: () => gsap.utils.random(-40, 40),
        scale: 0.55,
        filter: `blur(4px) ${dieShadow}`,
      });

      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onComplete: () => setPhase("done"),
      });

      if (exitChrome.length > 0) {
        tl.to(exitChrome, {
          autoAlpha: 0,
          y: 8,
          scale: 0.92,
          duration: 0.28,
          ease: "power2.in",
          stagger: 0.04,
        });
      }

      const diceStart = exitChrome.length > 0 ? "-=0.12" : 0;

      if (trayVeil) {
        tl.to(
          trayVeil,
          {
            autoAlpha: 0,
            duration: 0.65,
            ease: "power1.inOut",
          },
          diceStart,
        );
      }

      tl.to(
        tray,
        {
          borderColor: trayBorderLit,
          duration: 0.55,
        },
        diceStart,
      );

      if (dice.length > 0) {
        tl.to(
          dice,
          {
            autoAlpha: 1,
            y: 0,
            rotation: 0,
            scale: 1,
            filter: `blur(0px) ${dieShadow}`,
            duration: 0.55,
            stagger: { each: 0.06, from: "random" },
            ease: "back.out(1.4)",
          },
          diceStart,
        );
      }

      if (blanks.length > 0) {
        tl.to(
          blanks,
          {
            filter: blankDim,
            duration: 0.45,
            ease: "power1.inOut",
          },
          "-=0.05",
        );
      }

      if (summaryInner) {
        tl.to(
          summaryInner,
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.35,
          },
          dice.length > 0 ? "-=0.2" : "+=0.05",
        );
      }

      if (summary) {
        tl.to(
          summary,
          {
            borderColor: summaryBorder,
            duration: 0.35,
          },
          "<",
        );
      }

      if (resultActions) {
        tl.to(
          resultActions,
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.35,
            ease: "power2.out",
          },
          "-=0.05",
        );
      }

      return () => {
        tl.kill();
      };
    },
    { dependencies: [phase, outcome], scope: rootRef },
  );

  // Keep black borders until the roll finishes — tone classes only lock the final color.
  const tone = phase === "done" && outcome ? resultTone(outcome) : "idle";
  const headline = outcome ? formatLaunchResultHeadline(outcome) : "";
  const showDice = phase !== "idle" && outcome != null;
  const showResultCopy = phase !== "idle" && outcome != null;
  const showResultActions = phase !== "idle" && outcome != null;
  const showRollButton = phase === "idle" || phase === "rolling";
  // Close stays mounted through the roll exit tween, then unmounts once settled.
  const showCloseButton = phase === "idle" || phase === "rolling";
  const trayLit = phase === "done";

  return (
    <div className="launch-roll-backdrop" role="presentation">
      <div
        ref={rootRef}
        className={`launch-roll launch-roll--${phase}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="launch-roll-title"
      >
        <header className="launch-roll__header">
          <h2 id="launch-roll-title">{title || "Launch Roll"}</h2>
          {showCloseButton ? (
            <button
              ref={closeBtnRef}
              type="button"
              className="project-modal__close"
              aria-label="Close"
              disabled={phase !== "idle"}
              onClick={onClose}
            >
              ×
            </button>
          ) : null}
        </header>

        <div className="launch-roll__body">
          <p className="launch-roll__meta">{poolLine}</p>

          <div
            ref={trayRef}
            className={`launch-roll__tray${trayLit ? " launch-roll__tray--lit" : ""}`}
            aria-label={
              showDice ? `${outcome.poolSize} dice` : "Dice tray — waiting to roll"
            }
          >
            <img
              className="launch-roll__tray-particles"
              src="/assets/red-particle-loop.webp"
              alt=""
              aria-hidden
              draggable={false}
            />
            <div ref={trayVeilRef} className="launch-roll__tray-veil" aria-hidden />
            {showDice && outcome.dice.length === 0 ? (
              <p className="launch-roll__empty">No dice in the pool.</p>
            ) : null}
            {showDice
              ? outcome.dice.map((die, index) => (
                  <LaunchDieToken
                    key={index}
                    face={die.face}
                    value={die.value}
                    paired={outcome.pairedCrit[index] === true}
                  />
                ))
              : null}
          </div>

          <aside
            ref={summaryRef}
            className={`launch-roll__summary launch-roll__summary--${tone}`}
            aria-live="polite"
            aria-hidden={!showResultCopy}
          >
            {showResultCopy ? (
              <div
                ref={summaryInnerRef}
                className={`launch-roll__summary-inner${
                  phase === "rolling" ? " launch-roll__summary-inner--pending" : ""
                }`}
              >
                {outcome.label === "Total Failure" ? (
                  <p className="launch-roll__headline launch-roll__headline--fill">{headline}</p>
                ) : (
                  <>
                    <p className="launch-roll__successes">
                      {outcome.successes} success{outcome.successes === 1 ? "" : "es"}
                    </p>
                    <p
                      className={`launch-roll__headline${
                        outcome.label === "Critical Win" ? " launch-roll__headline--neon" : ""
                      }`}
                    >
                      {headline}
                    </p>
                  </>
                )}
              </div>
            ) : null}
          </aside>
        </div>

        <footer className="launch-roll__actions">
          {showRollButton ? (
            <button
              ref={rollBtnRef}
              type="button"
              className="project-modal__btn project-modal__btn--gold launch-roll__roll-btn"
              disabled={busy || phase !== "idle"}
              onClick={startRoll}
            >
              Roll
            </button>
          ) : null}
          {showResultActions ? (
            <div
              ref={resultActionsRef}
              className={`launch-roll__result-actions${
                phase === "rolling" ? " launch-roll__result-actions--pending" : ""
              }`}
            >
              <LaunchResultActions
                outcome={outcome}
                busy={busy || phase !== "done"}
                onConfirm={() => onConfirm(outcome)}
                onRetry={() => onRetry(outcome)}
                onAbandon={() => onAbandon(outcome)}
                onComplicate={() => onComplicate(outcome)}
              />
            </div>
          ) : null}
        </footer>
      </div>
    </div>
  );
}

function LaunchResultActions({
  outcome,
  busy,
  onConfirm,
  onRetry,
  onAbandon,
  onComplicate,
}: {
  outcome: LaunchRollOutcome;
  busy: boolean;
  onConfirm: () => void;
  onRetry: () => void;
  onAbandon: () => void;
  onComplicate: () => void;
}) {
  if (outcome.label === "Win" || outcome.label === "Critical Win") {
    return (
      <button
        type="button"
        className="project-modal__btn project-modal__btn--gold"
        disabled={busy}
        onClick={onConfirm}
      >
        Confirm
      </button>
    );
  }

  if (outcome.label === "Total Failure") {
    return <LaunchHoldAbandon disabled={busy} onComplete={onAbandon} />;
  }

  return (
    <>
      <button
        type="button"
        className="project-modal__btn project-modal__btn--retry"
        disabled={busy}
        onClick={onRetry}
      >
        Retry <span className="project-modal__btn-plus">+1</span>
      </button>
      <LaunchHoldAbandon disabled={busy} onComplete={onAbandon} />
      <button
        type="button"
        className="project-modal__btn project-modal__btn--complicate"
        disabled={busy}
        onClick={onComplicate}
      >
        Complicate
      </button>
    </>
  );
}

function LaunchHoldAbandon({
  onComplete,
  disabled,
}: {
  onComplete: () => void;
  disabled?: boolean;
}) {
  const [holding, setHolding] = useState(false);
  const [nudge, setNudge] = useState(false);
  const completedRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!holding) return;
    completedRef.current = false;
    const timer = window.setTimeout(() => {
      completedRef.current = true;
      setHolding(false);
      setNudge(false);
      onComplete();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [holding, onComplete]);

  const releaseEarly = () => {
    if (!holding || completedRef.current) {
      setHolding(false);
      return;
    }
    setHolding(false);
    setNudge(false);
    window.requestAnimationFrame(() => setNudge(true));
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={[
        "project-modal__btn project-modal__btn--danger hold-btn",
        holding ? "holding" : "",
        nudge ? "nudge" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled) return;
        const width = buttonRef.current?.offsetWidth;
        if (width) {
          buttonRef.current?.style.setProperty("--hold-btn-width", `${width}px`);
        }
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setNudge(false);
        setHolding(true);
      }}
      onPointerUp={releaseEarly}
      onPointerCancel={releaseEarly}
      onPointerLeave={releaseEarly}
    >
      <span className="hold-btn__label">Abandon</span>
      <span
        className="hold-btn__fill"
        aria-hidden="true"
        onAnimationEnd={(event) => {
          if (event.animationName.includes("hold-nudge")) setNudge(false);
        }}
      >
        <span className="hold-btn__fill-text">Abandon</span>
      </span>
    </button>
  );
}

function LaunchDieToken({
  face,
  value,
  paired,
}: {
  face: LaunchDieFace;
  value: number;
  paired: boolean;
}) {
  const glyphSrc = face === "blank" ? null : STANDARD_DIE_GLYPH_SRC[face];
  return (
    <span className={`launch-roll__die launch-roll__die--${face}`} title={`${value}`}>
      <img
        className="launch-roll__die-body"
        src={STANDARD_DIE_BODY_SRC}
        alt=""
        draggable={false}
      />
      {glyphSrc ? (
        <img
          className={[
            "launch-roll__die-glyph",
            `launch-roll__die-glyph--${face}`,
            paired ? "launch-roll__die-glyph--paired" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          src={glyphSrc}
          alt=""
          draggable={false}
        />
      ) : null}
    </span>
  );
}

function resultTone(outcome: LaunchRollOutcome): string {
  if (outcome.label === "Total Failure") return "total-fail";
  if (outcome.label === "Critical Win") return "crit";
  if (outcome.label === "Win") return "win";
  return "fail";
}

function summaryBorderColor(outcome: LaunchRollOutcome): string {
  if (outcome.label === "Win" || outcome.label === "Critical Win") return "#ffffff";
  return "#c43c30";
}
