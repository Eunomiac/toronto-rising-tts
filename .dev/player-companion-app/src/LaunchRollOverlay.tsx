import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef, useState } from "react";
import {
  STANDARD_DIE_BODY_SRC,
  STANDARD_DIE_GLYPH_SRC,
  performLaunchRoll,
  type LaunchDieFace,
  type LaunchPoolInput,
  type LaunchRollOutcome,
} from "./launchRoll";

gsap.registerPlugin(useGSAP);

export type LaunchRollOverlayProps = LaunchPoolInput & {
  title: string;
  difficulty: number;
  onClose: () => void;
};

export function LaunchRollOverlay({
  title,
  skillDots,
  specialty,
  advantageDots,
  launchModifier,
  difficulty,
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

  const [revealed, setRevealed] = useState(false);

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
        setRevealed(true);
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

      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onComplete: () => setRevealed(true),
      });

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
          <p className="launch-roll__meta">
            Pool {outcome.poolSize} · vs Difficulty {outcome.difficulty}
          </p>

          <div
            ref={trayRef}
            className="launch-roll__tray"
            aria-label={`${outcome.poolSize} dice`}
          >
            {outcome.dice.length === 0 ? (
              <p className="launch-roll__empty">No dice in the pool.</p>
            ) : (
              outcome.dice.map((die, index) => (
                <LaunchDieToken key={index} face={die.face} value={die.value} />
              ))
            )}
          </div>

          <aside
            ref={summaryRef}
            className={`launch-roll__summary launch-roll__summary--${labelClass(outcome)}`}
            aria-live="polite"
          >
            <p className="launch-roll__label">{outcome.label}</p>
            <p className="launch-roll__stats">
              <span>{outcome.successes} success{outcome.successes === 1 ? "" : "es"}</span>
              <span aria-hidden="true"> · </span>
              <span>
                Margin {outcome.margin >= 0 ? "+" : ""}
                {outcome.margin}
              </span>
            </p>
            {outcome.hasCriticalPair ? (
              <p className="launch-roll__note">Critical pair of 10s</p>
            ) : null}
            {!revealed ? (
              <p className="launch-roll__note launch-roll__note--quiet">Rolling…</p>
            ) : null}
          </aside>
        </div>

        <footer className="launch-roll__actions">
          <button
            type="button"
            className="project-modal__btn project-modal__btn--gold"
            onClick={onClose}
          >
            Continue
          </button>
        </footer>
      </div>
    </div>
  );
}

function LaunchDieToken({
  face,
  value,
}: {
  face: LaunchDieFace;
  value: number;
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
          className={`launch-roll__die-glyph launch-roll__die-glyph--${face}`}
          src={glyphSrc}
          alt=""
          draggable={false}
        />
      ) : null}
    </span>
  );
}

function labelClass(outcome: LaunchRollOutcome): string {
  if (outcome.label === "Critical Win") return "crit";
  if (outcome.label === "Win") return "win";
  return "fail";
}
