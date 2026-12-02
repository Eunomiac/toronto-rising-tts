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
  const summaryRef = useRef<HTMLElement>(null);

  const [outcome] = useState(() =>
    performLaunchRoll({
      skillDots,
      specialty,
      advantageDots,
      launchModifier,
      difficulty,
    }),
  );

  const poolLine = formatLaunchPoolSummary({
    skillName,
    skillDots,
    specialty,
    advLabel,
    advDots: advantageDots,
    launchModifier,
    difficulty,
  });

  useGSAP(
    () => {
      const root = rootRef.current;
      const tray = trayRef.current;
      const summary = summaryRef.current;
      if (!root || !tray || !summary) return;

      const dice = tray.querySelectorAll<HTMLElement>(".launch-roll__die");
      const reduced =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        import.meta.env.MODE === "test";

      if (dice.length === 0 || reduced) {
        gsap.set(dice, { clearProps: "all" });
        gsap.set(summary, { autoAlpha: 1, y: 0 });
        return;
      }

      gsap.set(summary, { autoAlpha: 0, y: 12 });
      gsap.set(dice, {
        autoAlpha: 0,
        y: -80,
        rotation: () => gsap.utils.random(-40, 40),
        scale: 0.55,
        filter: "blur(4px)",
      });

      const tl = gsap.timeline({ defaults: { ease: "power2.out" } });

      tl.to(dice, {
        autoAlpha: 1,
        y: 0,
        rotation: 0,
        scale: 1,
        filter: "blur(0px)",
        duration: 0.55,
        stagger: { each: 0.06, from: "random" },
        ease: "back.out(1.4)",
      });

      tl.to(
        summary,
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.35,
        },
        "-=0.1",
      );

      return () => {
        tl.kill();
      };
    },
    { dependencies: [outcome.poolSize], scope: rootRef },
  );

  const headline = formatLaunchResultHeadline(outcome);
  const tone = resultTone(outcome);

  return (
    <div className="launch-roll-backdrop" role="presentation">
      <div
        ref={rootRef}
        className="launch-roll"
        role="dialog"
        aria-modal="true"
        aria-labelledby="launch-roll-title"
      >
        <header className="launch-roll__header">
          <h2 id="launch-roll-title">{title || "Launch Roll"}</h2>
          <button
            type="button"
            className="project-modal__close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="launch-roll__body">
          <p className="launch-roll__meta">{poolLine}</p>

          <div
            ref={trayRef}
            className="launch-roll__tray"
            aria-label={`${outcome.poolSize} dice`}
          >
            {outcome.dice.length === 0 ? (
              <p className="launch-roll__empty">No dice in the pool.</p>
            ) : (
              outcome.dice.map((die, index) => (
                <LaunchDieToken
                  key={index}
                  face={die.face}
                  value={die.value}
                  paired={outcome.pairedCrit[index] === true}
                />
              ))
            )}
          </div>

          <aside
            ref={summaryRef}
            className={`launch-roll__summary launch-roll__summary--${tone}`}
            aria-live="polite"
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
          </aside>
        </div>

        <footer className="launch-roll__actions">
          <LaunchResultActions
            outcome={outcome}
            busy={busy}
            onConfirm={() => onConfirm(outcome)}
            onRetry={() => onRetry(outcome)}
            onAbandon={() => onAbandon(outcome)}
            onComplicate={() => onComplicate(outcome)}
          />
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
