import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import {
  STANDARD_DIE_BODY_SRC,
  STANDARD_DIE_GLYPH_SRC,
  faceForValue,
  formatLaunchPoolSummary,
  formatLaunchResultHeadline,
  performLaunchRoll,
  rollD10,
  scoreLaunchRoll,
  type LaunchDieFace,
  type LaunchDieResult,
  type LaunchPoolInput,
  type LaunchRollOutcome,
} from "./launchRoll";

gsap.registerPlugin(useGSAP);

export type LaunchRollOverlayProps = LaunchPoolInput & {
  title: string;
  /** e.g. "(Project Owner: Aishe Tache)" when the viewer does not own the project. */
  ownerSubheader?: string | null;
  skillName: string;
  advLabel: string;
  difficulty: number;
  busy?: boolean;
  /**
   * Owner/player may roll and choose Confirm/Retry/Abandon/Complicate.
   * Storyteller / watchers must not see those actions (they 400 on the API).
   */
  allowPlayerActions?: boolean;
  /**
   * Storyteller may adjust a settled launch outcome (+/− die, +/− difficulty, reset).
   * Only when player actions are off and an outcome already exists.
   */
  storytellerControls?: boolean;
  /** Draft base difficulty (excludes retry bonus). Used for ST DIFF ledger math. */
  draftDifficulty?: number;
  /** Draft retry difficulty bonus. Used for ST DIFF ledger math. */
  retryDifficultyBonus?: number;
  /** When set, skip idle Roll and show the settled decision UI (reload recovery). */
  initialOutcome?: LaunchRollOutcome | null;
  /** Persist the roll as soon as dice are generated (before / during theater). */
  onRecordRoll?: (outcome: LaunchRollOutcome) => Promise<void>;
  onConfirm: (outcome: LaunchRollOutcome) => void;
  onRetry: (outcome: LaunchRollOutcome) => void;
  onAbandon: (outcome: LaunchRollOutcome) => void;
  onComplicate: (outcome: LaunchRollOutcome) => void;
  onClose: () => void;
  /** Storyteller: clear outcome and return to Ready (keeps prior retry bonus). */
  onStReset?: () => void | Promise<void>;
  /** Storyteller: persist an adjusted outcome + difficulty fields. */
  onStSetOutcome?: (payload: {
    outcome: LaunchRollOutcome;
    difficulty: number;
    retryDifficultyBonus: number;
  }) => void | Promise<void>;
};

type LaunchPhase = "idle" | "rolling" | "done";

export function LaunchRollOverlay({
  title,
  ownerSubheader = null,
  skillName,
  skillDots,
  specialty,
  advLabel,
  advantageDots,
  launchModifier,
  difficulty,
  busy = false,
  allowPlayerActions = true,
  storytellerControls = false,
  draftDifficulty,
  retryDifficultyBonus = 0,
  initialOutcome = null,
  onRecordRoll,
  onConfirm,
  onRetry,
  onAbandon,
  onComplicate,
  onClose,
  onStReset,
  onStSetOutcome,
}: LaunchRollOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const trayVeilRef = useRef<HTMLDivElement>(null);
  const trayRollRef = useRef<HTMLSpanElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const summaryInnerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const rollBtnRef = useRef<HTMLButtonElement>(null);
  const resultActionsRef = useRef<HTMLDivElement>(null);
  const stActionsRef = useRef<HTMLDivElement>(null);

  const recovered = initialOutcome != null;
  const [phase, setPhase] = useState<LaunchPhase>(recovered ? "done" : "idle");
  const [outcome, setOutcome] = useState<LaunchRollOutcome | null>(initialOutcome);
  const [recording, setRecording] = useState(false);
  const [stBusy, setStBusy] = useState(false);
  const unsavedStOutcome = useRef<{ outcome: LaunchRollOutcome; difficulty: number; retryDifficultyBonus: number } | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const initialBaseDifficulty =
    typeof draftDifficulty === "number" && Number.isFinite(draftDifficulty)
      ? Math.max(0, Math.floor(draftDifficulty))
      : Math.max(0, Math.floor(difficulty));
  const initialRetryBonus = Math.max(0, Math.floor(retryDifficultyBonus || 0));

  const [baseDifficulty, setBaseDifficulty] = useState(initialBaseDifficulty);
  const [retryBonus, setRetryBonus] = useState(initialRetryBonus);
  /** DIFF− units taken from retry bonus that DIFF+ should restore first. */
  const [bonusRemoved, setBonusRemoved] = useState(0);

  // Sync settled outcomes from the server (ST tweaks / reload). Skip while theater is running.
  useEffect(() => {
    if (initialOutcome == null) return;
    if (phaseRef.current === "rolling") return;
    setOutcome(initialOutcome);
    if (phaseRef.current === "idle") setPhase("done");
  }, [initialOutcome]);

  useEffect(() => {
    if (typeof draftDifficulty !== "number" || !Number.isFinite(draftDifficulty)) return;
    setBaseDifficulty(Math.max(0, Math.floor(draftDifficulty)));
  }, [draftDifficulty]);

  useEffect(() => {
    setRetryBonus(Math.max(0, Math.floor(retryDifficultyBonus || 0)));
  }, [retryDifficultyBonus]);

  const effectiveDifficulty = storytellerControls
    ? baseDifficulty + retryBonus
    : difficulty;

  const poolLine = formatLaunchPoolSummary({
    skillName,
    skillDots,
    specialty,
    advLabel,
    advDots: advantageDots,
    launchModifier,
    difficulty: effectiveDifficulty,
  });

  const prefersReducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    import.meta.env.MODE === "test";

  const startRoll = async () => {
    if (phase !== "idle" || busy || recording || !allowPlayerActions) return;
    const next = performLaunchRoll({
      skillDots,
      specialty,
      advantageDots,
      launchModifier,
      difficulty,
    });
    if (onRecordRoll) {
      setRecording(true);
      try {
        await onRecordRoll(next);
      } catch {
        setRecording(false);
        return;
      }
      setRecording(false);
    }
    setOutcome(next);
    setPhase("rolling");
  };

  const persistStOutcome = async (
    nextOutcome: LaunchRollOutcome,
    nextBase: number,
    nextRetry: number,
  ) => {
    if (!onStSetOutcome) return true;
    const payload = { outcome: nextOutcome, difficulty: nextBase, retryDifficultyBonus: nextRetry };
    unsavedStOutcome.current = payload;
    setStBusy(true);
    try {
      await onStSetOutcome(payload);
      unsavedStOutcome.current = null;
      return true;
    } catch {
      return false;
    } finally {
      setStBusy(false);
    }
  };

  const applyStDice = async (nextDice: LaunchDieResult[]) => {
    if (!outcome || stBusy || busy) return;
    const nextOutcome = scoreLaunchRoll(nextDice, baseDifficulty + retryBonus);
    setOutcome(nextOutcome);
    await persistStOutcome(nextOutcome, baseDifficulty, retryBonus);
  };

  const onStAddDie = () => {
    if (!outcome || stBusy || busy) return;
    const value = rollD10();
    void applyStDice([...outcome.dice, { value, face: faceForValue(value) }]);
  };

  const onStRemoveDie = () => {
    if (!outcome || stBusy || busy || outcome.dice.length === 0) return;
    const index = Math.floor(Math.random() * outcome.dice.length);
    const nextDice = outcome.dice.filter((_, i) => i !== index);
    void applyStDice(nextDice);
  };

  const onStDiffPlus = () => {
    if (!outcome || stBusy || busy) return;
    let nextBase = baseDifficulty;
    let nextRetry = retryBonus;
    let nextRemoved = bonusRemoved;
    if (nextRemoved > 0) {
      nextRemoved -= 1;
      nextRetry += 1;
    } else {
      nextBase += 1;
    }
    const nextOutcome = scoreLaunchRoll(outcome.dice, nextBase + nextRetry);
    setBaseDifficulty(nextBase);
    setRetryBonus(nextRetry);
    setBonusRemoved(nextRemoved);
    setOutcome(nextOutcome);
    void persistStOutcome(nextOutcome, nextBase, nextRetry);
  };

  const onStDiffMinus = () => {
    if (!outcome || stBusy || busy) return;
    let nextBase = baseDifficulty;
    let nextRetry = retryBonus;
    let nextRemoved = bonusRemoved;
    if (nextRetry > 0) {
      nextRetry -= 1;
      nextRemoved += 1;
    } else if (nextBase > 0) {
      nextBase -= 1;
    } else {
      return;
    }
    const nextOutcome = scoreLaunchRoll(outcome.dice, nextBase + nextRetry);
    setBaseDifficulty(nextBase);
    setRetryBonus(nextRetry);
    setBonusRemoved(nextRemoved);
    setOutcome(nextOutcome);
    void persistStOutcome(nextOutcome, nextBase, nextRetry);
  };

  const handleStReset = async () => {
    if (!onStReset || stBusy || busy) return;
    setStBusy(true);
    try {
      await onStReset();
    } finally {
      setStBusy(false);
    }
  };

  useGSAP(
    () => {
      if (phase !== "rolling" || !outcome) return;

      const tray = trayRef.current;
      const trayVeil = trayVeilRef.current;
      const trayRoll = trayRollRef.current;
      const summary = summaryRef.current;
      const summaryInner = summaryInnerRef.current;
      const closeBtn = closeBtnRef.current;
      const resultActions = resultActionsRef.current;
      if (!tray) return;

      const dice = tray.querySelectorAll<HTMLElement>(".launch-roll__die");
      const blanks = tray.querySelectorAll<HTMLElement>(".launch-roll__die--blank");
      const dieShadow = "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.65))";
      const blankBright = `brightness(1) ${dieShadow}`;
      const blankBlack = `brightness(0) ${dieShadow}`;
      const exitChrome = [closeBtn, trayRoll].filter(Boolean);
      const summaryBorder = summaryBorderColor(outcome);
      const trayBorderLit = "rgba(219, 199, 114, 0.45)";
      const reduced = prefersReducedMotion();

      if (reduced) {
        gsap.set(
          [closeBtn, trayRoll, resultActions, summaryInner, trayVeil].filter(Boolean),
          { clearProps: "all" },
        );
        gsap.set(dice, { clearProps: "all" });
        if (blanks.length > 0) gsap.set(blanks, { filter: blankBlack });
        if (closeBtn) gsap.set(closeBtn, { autoAlpha: 0 });
        if (trayRoll) gsap.set(trayRoll, { autoAlpha: 0 });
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
      if (trayRoll) gsap.set(trayRoll, { autoAlpha: 1 });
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
            filter: blankBright,
            duration: 0.55,
            stagger: { each: 0.06, from: "random" },
            ease: "back.out(1.4)",
          },
          diceStart,
        );
      }

      if (blanks.length > 0) {
        // Explicit brightness(1) → brightness(0) so GSAP does not invent a black start.
        tl.fromTo(
          blanks,
          { filter: blankBright },
          {
            filter: blankBlack,
            duration: 0.55,
            ease: "power2.in",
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
  const showResultActions = allowPlayerActions && phase !== "idle" && outcome != null;
  const showStActions =
    storytellerControls && !allowPlayerActions && phase === "done" && outcome != null;
  const showTrayRoll = allowPlayerActions && (phase === "idle" || phase === "rolling");
  const trayInteractive =
    allowPlayerActions && phase === "idle" && !busy && !recording;
  const closeVisible = phase === "idle" || storytellerControls;
  const closeInteractive = closeVisible && !busy && !recording && !stBusy;
  const close = async () => {
    if (!closeInteractive) return;
    const pending = unsavedStOutcome.current;
    if (pending && !await persistStOutcome(pending.outcome, pending.difficulty, pending.retryDifficultyBonus)) return;
    onClose();
  };
  const trayLit = phase === "done";
  const actionsBusy = busy || recording || phase === "rolling" || stBusy;

  return (
    <div className="launch-roll-backdrop" role="presentation">
      <div
        ref={rootRef}
        className={`launch-roll launch-roll--${phase}`}
        data-note-surface="project-modal-launch-roll"
        role="dialog"
        aria-modal="true"
        aria-labelledby="launch-roll-title"
      >
        <header className="launch-roll__header">
          <div className="project-modal__title-stack">
            <h2 id="launch-roll-title">{title || "Launch Roll"}</h2>
            {ownerSubheader ? (
              <p className="project-modal__owner-subheader">{ownerSubheader}</p>
            ) : null}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className={`project-modal__close${
              !closeVisible ? " launch-roll__close--hidden" : ""
            }`}
            aria-label="Close"
            aria-hidden={!closeVisible}
            tabIndex={closeInteractive ? 0 : -1}
            disabled={!closeInteractive}
            onClick={() => void close()}
          >
            ×
          </button>
        </header>

        <div className="launch-roll__body">
          <p className="launch-roll__meta">{poolLine}</p>

          <div
            ref={trayRef}
            className={[
              "launch-roll__tray",
              trayLit ? "launch-roll__tray--lit" : "",
              trayInteractive ? "launch-roll__tray--armed" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            role={trayInteractive ? "button" : undefined}
            tabIndex={trayInteractive ? 0 : undefined}
            aria-label={
              trayInteractive
                ? "Dice tray — press to roll"
                : showDice
                  ? `${outcome!.poolSize} dice`
                  : "Dice tray"
            }
            onClick={() => {
              if (trayInteractive) void startRoll();
            }}
            onKeyDown={(event) => {
              if (!trayInteractive) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                void startRoll();
              }
            }}
          >
            <img
              className="launch-roll__tray-particles"
              src="/assets/red-particle-loop.webp"
              alt=""
              aria-hidden
              draggable={false}
            />
            <div
              ref={trayVeilRef}
              className="launch-roll__tray-veil"
              aria-hidden
              style={phase === "done" ? { opacity: 0 } : undefined}
            />
            {showTrayRoll ? (
              <span
                ref={trayRollRef}
                className="launch-roll__tray-roll"
                aria-hidden
              >
                ROLL
              </span>
            ) : null}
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
                    dimBlank={phase === "done"}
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
            {/* Always mount copy so the panel height is reserved before the fade-in. */}
            <div
              ref={summaryInnerRef}
              className={`launch-roll__summary-inner${
                showResultCopy
                  ? phase === "rolling"
                    ? " launch-roll__summary-inner--pending"
                    : ""
                  : " launch-roll__summary-inner--placeholder"
              }`}
            >
              {outcome && outcome.label === "Total Failure" ? (
                <p className="launch-roll__headline launch-roll__headline--fill">{headline}</p>
              ) : (
                <>
                  <p className="launch-roll__successes">
                    {outcome
                      ? `${outcome.successes} success${outcome.successes === 1 ? "" : "es"}`
                      : "0 successes"}
                  </p>
                  <p
                    className={`launch-roll__headline${
                      outcome?.label === "Critical Win" ? " launch-roll__headline--neon" : ""
                    }`}
                  >
                    {outcome ? headline : "CRITICAL WIN +0"}
                  </p>
                </>
              )}
            </div>
          </aside>
        </div>

        <footer className="launch-roll__actions">
          {/* Invisible Roll placeholder keeps footer height stable for later control rows. */}
          <button
            ref={rollBtnRef}
            type="button"
            className="project-modal__btn project-modal__btn--gold launch-roll__roll-btn launch-roll__roll-btn--hidden"
            disabled
            aria-hidden
            tabIndex={-1}
          >
            Roll
          </button>
          <div
            ref={resultActionsRef}
            className={`launch-roll__result-actions${
              showResultActions
                ? phase === "rolling"
                  ? " launch-roll__result-actions--pending"
                  : ""
                : " launch-roll__result-actions--placeholder"
            }`}
            aria-hidden={!showResultActions || phase !== "done"}
          >
            {outcome ? (
              <LaunchResultActions
                outcome={outcome}
                busy={actionsBusy || phase !== "done"}
                onConfirm={() => onConfirm(outcome)}
                onRetry={() => onRetry(outcome)}
                onAbandon={() => onAbandon(outcome)}
                onComplicate={() => onComplicate(outcome)}
              />
            ) : (
              <LaunchResultActionsSpacer />
            )}
          </div>
          <div
            ref={stActionsRef}
            className={`launch-roll__st-actions${
              showStActions ? "" : " launch-roll__st-actions--placeholder"
            }`}
            aria-hidden={!showStActions}
          >
            {showStActions ? (
              <LaunchStorytellerActions
                busy={actionsBusy}
                canRemoveDie={(outcome?.dice.length ?? 0) > 0}
                onAddDie={onStAddDie}
                onRemoveDie={onStRemoveDie}
                onReset={() => void handleStReset()}
                onDiffPlus={onStDiffPlus}
                onDiffMinus={onStDiffMinus}
              />
            ) : (
              <LaunchStorytellerActionsSpacer />
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

/** Invisible Failure-width row so the footer reserves max button width/height from idle. */
function LaunchResultActionsSpacer() {
  return (
    <>
      <button type="button" className="project-modal__btn project-modal__btn--retry" tabIndex={-1} aria-hidden>
        Retry <span className="project-modal__btn-plus">+1</span>
      </button>
      <button type="button" className="project-modal__btn project-modal__btn--danger" tabIndex={-1} aria-hidden>
        Abandon
      </button>
      <button type="button" className="project-modal__btn project-modal__btn--complicate" tabIndex={-1} aria-hidden>
        Complicate
      </button>
    </>
  );
}

function LaunchStorytellerActionsSpacer() {
  return (
    <>
      <button type="button" className="project-modal__btn project-modal__btn--gold" tabIndex={-1} aria-hidden>
        +/− DIE
      </button>
      <button type="button" className="project-modal__btn project-modal__btn--danger" tabIndex={-1} aria-hidden>
        RESET
      </button>
      <button type="button" className="project-modal__btn project-modal__btn--gold" tabIndex={-1} aria-hidden>
        +/− DIFF
      </button>
    </>
  );
}

function LaunchStorytellerActions({
  busy,
  canRemoveDie,
  onAddDie,
  onRemoveDie,
  onReset,
  onDiffPlus,
  onDiffMinus,
}: {
  busy: boolean;
  canRemoveDie: boolean;
  onAddDie: () => void;
  onRemoveDie: () => void;
  onReset: () => void;
  onDiffPlus: () => void;
  onDiffMinus: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className="project-modal__btn project-modal__btn--gold"
        disabled={busy}
        onClick={onAddDie}
        onContextMenu={(event) => {
          event.preventDefault();
          if (busy || !canRemoveDie) return;
          onRemoveDie();
        }}
      >
        +/− DIE
      </button>
      <button
        type="button"
        className="project-modal__btn project-modal__btn--danger"
        disabled={busy}
        onClick={onReset}
      >
        RESET
      </button>
      <button
        type="button"
        className="project-modal__btn project-modal__btn--gold"
        disabled={busy}
        onClick={onDiffPlus}
        onContextMenu={(event) => {
          event.preventDefault();
          if (busy) return;
          onDiffMinus();
        }}
      >
        +/− DIFF
      </button>
    </>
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

export function LaunchHoldAbandon({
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
  dimBlank,
}: {
  face: LaunchDieFace;
  value: number;
  paired: boolean;
  dimBlank?: boolean;
}) {
  const glyphSrc = face === "blank" ? null : STANDARD_DIE_GLYPH_SRC[face];
  return (
    <span
      className={[
        "launch-roll__die",
        `launch-roll__die--${face}`,
        face === "blank" && dimBlank ? "launch-roll__die--blank-dim" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      title={`${value}`}
    >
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
