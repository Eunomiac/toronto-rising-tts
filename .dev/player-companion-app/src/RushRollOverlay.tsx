import { ProjectBroadcastType } from "./ProjectBroadcastType";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import {
  STANDARD_DIE_BODY_SRC,
  STANDARD_DIE_GLYPH_SRC,
  type LaunchDieFace,
} from "./launchRoll";
import {
  rollGoalDice,
  rollProjectDie,
  type RushAttempt,
  type RushDieRoll,
  type RushResultKind,
} from "./rushRoll";

gsap.registerPlugin(useGSAP);

export type RushRollOverlayProps = {
  title: string;
  ownerSubheader?: string | null;
  goalPoolSize: number;
  diePoolSize: number;
  dieBonus?: number;
  busy?: boolean;
  allowPlayerActions?: boolean;
  initialAttempt?: RushAttempt | null;
  onRecordGoal?: (goal: RushDieRoll) => Promise<void>;
  onRecordDie?: (die: RushDieRoll) => Promise<RushAttempt | null>;
  onConfirm: () => void;
  onClose: () => void;
};

type RushPhase =
  | "goal-idle"
  | "goal-rolling"
  | "goal-done"
  | "fading"
  | "die-rolling"
  | "die-scored"
  | "die-done";

/** Hold each result line long enough to read before the next line replaces it. */
const RESULT_READ_MS = 3000;
const DIE_FADE_MS = 450;

export function RushRollOverlay({
  title,
  ownerSubheader = null,
  goalPoolSize,
  diePoolSize,
  dieBonus = 0,
  busy = false,
  allowPlayerActions = true,
  initialAttempt = null,
  onRecordGoal,
  onRecordDie,
  onConfirm,
  onClose,
}: RushRollOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const trayVeilRef = useRef<HTMLDivElement>(null);
  const trayRollRef = useRef<HTMLSpanElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const summaryInnerRef = useRef<HTMLDivElement>(null);

  const recoveredDie = initialAttempt?.die != null;
  const recoveredGoal = initialAttempt?.goal != null && !recoveredDie;
  const [phase, setPhase] = useState<RushPhase>(
    recoveredDie ? "die-done" : recoveredGoal ? "goal-done" : "goal-idle",
  );
  const [goal, setGoal] = useState<RushDieRoll | null>(initialAttempt?.goal ?? null);
  const [die, setDie] = useState<RushDieRoll | null>(initialAttempt?.die ?? null);
  const [attempt, setAttempt] = useState<RushAttempt | null>(initialAttempt);
  const [recording, setRecording] = useState(false);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [rolledDiePool, setRolledDiePool] = useState<number | null>(
    initialAttempt?.originalDie ?? null,
  );
  const fadeTimer = useRef<number | null>(null);
  const dieDelay = useRef<number | null>(null);
  const dieReadTimer = useRef<number | null>(null);
  const dieStarted = useRef(recoveredDie);
  const startDieRollRef = useRef<() => Promise<void>>(async () => {});
  const [dieReadDone, setDieReadDone] = useState(recoveredDie);

  const showingDie = phase === "die-rolling" || phase === "die-scored" || phase === "die-done";
  const activeRoll = showingDie ? die : goal;
  const trayLit = phase === "goal-done" || phase === "die-scored" || phase === "die-done";
  const trayInteractive = allowPlayerActions && phase === "goal-idle" && !busy && !recording;
  const showTrayRoll = allowPlayerActions && (phase === "goal-idle" || phase === "goal-rolling");
  const closeVisible = phase === "goal-idle" || Boolean(settleError);
  const showConfirm = phase === "die-done" && attempt?.kind != null && !settleError;
  const shownDiePool = rolledDiePool ?? diePoolSize;

  useEffect(() => () => {
    if (fadeTimer.current != null) window.clearTimeout(fadeTimer.current);
    if (dieDelay.current != null) window.clearTimeout(dieDelay.current);
    if (dieReadTimer.current != null) window.clearTimeout(dieReadTimer.current);
  }, []);

  const startGoalRoll = async () => {
    if (!trayInteractive) return;
    const next = rollGoalDice(goalPoolSize);
    setGoal(next);
    setPhase("goal-rolling");
    if (!onRecordGoal) return;
    setRecording(true);
    try {
      await onRecordGoal(next);
    } catch {
      setPhase("goal-idle");
      setGoal(null);
    } finally {
      setRecording(false);
    }
  };

  const startDieRoll = async () => {
    if (dieStarted.current) return;
    dieStarted.current = true;
    const next = rollProjectDie(diePoolSize);
    setRolledDiePool(diePoolSize);
    setDie(next);
    setSettleError(null);
    setPhase("die-rolling");
    if (!onRecordDie) return;
    setRecording(true);
    try {
      const settled = await onRecordDie(next);
      if (settled) setAttempt(settled);
    } catch (reason: unknown) {
      setSettleError(reason instanceof Error ? reason.message : "Could not save the Project Die roll.");
    } finally {
      setRecording(false);
    }
  };
  startDieRollRef.current = startDieRoll;

  useEffect(() => {
    if (phase !== "goal-done" || !goal || die) return;
    fadeTimer.current = window.setTimeout(() => {
      setPhase("fading");
      dieDelay.current = window.setTimeout(() => {
        void startDieRollRef.current();
      }, DIE_FADE_MS);
    }, RESULT_READ_MS);
    return () => {
      if (fadeTimer.current != null) window.clearTimeout(fadeTimer.current);
    };
    // startDieRoll closes over the latest die pool and recorder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, goal, die]);

  useGSAP(
    () => {
      if (phase !== "goal-rolling" && phase !== "die-rolling") return;
      const tray = trayRef.current;
      const trayVeil = trayVeilRef.current;
      const trayRoll = trayRollRef.current;
      const summary = summaryRef.current;
      const summaryInner = summaryInnerRef.current;
      if (!tray) return;
      const dice = tray.querySelectorAll<HTMLElement>(".launch-roll__die");
      const blanks = tray.querySelectorAll<HTMLElement>(".launch-roll__die--blank");
      const dieShadow = "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.65))";
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        gsap.set(dice, { clearProps: "all" });
        if (trayVeil) gsap.set(trayVeil, { autoAlpha: 0 });
        if (trayRoll) gsap.set(trayRoll, { autoAlpha: 0 });
        if (summaryInner) gsap.set(summaryInner, { autoAlpha: 1, y: 0 });
        setPhase((current) => {
          if (current !== "goal-rolling" && current !== "die-rolling") return current;
          return current === "goal-rolling" ? "goal-done" : "die-scored";
        });
        return;
      }
      if (summaryInner) {
        if (phase === "die-rolling") gsap.set(summaryInner, { autoAlpha: 1, y: 0 });
        else gsap.set(summaryInner, { autoAlpha: 0, y: 12 });
      }
      if (trayVeil) gsap.set(trayVeil, { autoAlpha: 1 });
      if (trayRoll) gsap.set(trayRoll, { autoAlpha: 1 });
      gsap.set(dice, { autoAlpha: 0, y: -80, rotation: () => gsap.utils.random(-40, 40), scale: 0.55 });
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onComplete: () => {
          setPhase((current) => {
            if (current !== "goal-rolling" && current !== "die-rolling") return current;
            return current === "goal-rolling" ? "goal-done" : "die-scored";
          });
        },
      });
      if (trayRoll) tl.to(trayRoll, { autoAlpha: 0, duration: 0.28 });
      if (trayVeil) tl.to(trayVeil, { autoAlpha: 0, duration: 0.65, ease: "power1.inOut" });
      if (dice.length > 0) {
        tl.to(dice, {
          autoAlpha: 1, y: 0, rotation: 0, scale: 1, duration: 0.55,
          stagger: { each: 0.06, from: "random" }, ease: "back.out(1.4)",
        });
      }
      if (blanks.length > 0) {
        tl.to(blanks, { filter: `brightness(0) ${dieShadow}`, duration: 0.55 }, "-=0.05");
      }
      if (summaryInner && phase !== "die-rolling") {
        tl.to(summaryInner, { autoAlpha: 1, y: 0, duration: 0.35 }, "-=0.2");
      }
      if (summary) tl.to(summary, { borderColor: "#ffffff", duration: 0.35 }, "<");
      return () => { tl.kill(); };
    },
    { dependencies: [phase, goal, die], scope: rootRef },
  );

  useEffect(() => {
    if (phase !== "die-scored" || !die) return;
    setDieReadDone(false);
    dieReadTimer.current = window.setTimeout(() => {
      setDieReadDone(true);
    }, RESULT_READ_MS);
    return () => {
      if (dieReadTimer.current != null) window.clearTimeout(dieReadTimer.current);
    };
  }, [phase, die]);

  useEffect(() => {
    if (phase !== "die-scored" || !dieReadDone || recording) return;
    if (settleError || attempt?.kind != null || !onRecordDie) setPhase("die-done");
  }, [phase, dieReadDone, recording, settleError, attempt?.kind, onRecordDie]);

  const headline = rushHeadline(phase, goal, die, attempt, settleError, dieBonus);
  const detail = rushDetail(phase, attempt, settleError, dieBonus);
  const tone = phase === "die-done" ? (settleError ? "fail" : rushTone(attempt?.kind)) : "idle";
  const poolLine = showingDie || phase === "fading"
    ? `Project Die · ${shownDiePool} ${shownDiePool === 1 ? "die" : "dice"}`
    : `Goal roll · ${goalPoolSize} ${goalPoolSize === 1 ? "die" : "dice"}`;

  return (
    <div className="launch-roll-backdrop" role="presentation">
      <div
        ref={rootRef}
        className={`launch-roll launch-roll--${phase === "goal-idle" ? "idle" : phase === "die-done" || phase === "die-scored" ? "done" : "rolling"}`}
        data-note-surface="project-modal-rush-roll"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rush-roll-title"
      >
        <header className="launch-roll__header">
          <div>
            <h2 id="rush-roll-title">{title || "Rush"}</h2>
            {ownerSubheader ? <p className="project-modal__owner-subheader">{ownerSubheader}</p> : null}
          </div>
          <ProjectBroadcastType />
          <button
            type="button"
            className={`project-modal__close${closeVisible ? "" : " launch-roll__close--hidden"}`}
            aria-label="Close"
            disabled={!closeVisible || busy || recording}
            onClick={onClose}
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
              phase === "fading" ? "launch-roll__tray--fading" : "",
            ].filter(Boolean).join(" ")}
            role={trayInteractive ? "button" : undefined}
            tabIndex={trayInteractive ? 0 : undefined}
            aria-label={trayInteractive ? "Dice tray — press to roll" : "Dice tray"}
            onClick={() => void startGoalRoll()}
            onKeyDown={(event) => {
              if (!trayInteractive) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                void startGoalRoll();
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
            <div ref={trayVeilRef} className="launch-roll__tray-veil" />
            {showTrayRoll ? <span ref={trayRollRef} className="launch-roll__tray-roll">Roll</span> : null}
            {activeRoll?.dice.length ? activeRoll.dice.map((dieResult, index) => (
              <RushDieToken
                key={`${phase}-${index}-${dieResult.value}`}
                face={dieResult.face}
                value={dieResult.value}
                paired={Boolean(activeRoll.pairedCrit[index])}
                dimBlank={phase === "goal-done" || phase === "die-scored" || phase === "die-done"}
              />
            )) : (phase !== "goal-idle" ? <p className="launch-roll__empty">No dice in the pool.</p> : null)}
          </div>
          <aside ref={summaryRef} className={`launch-roll__summary launch-roll__summary--${tone}`}>
            <div
              ref={summaryInnerRef}
              className={`launch-roll__summary-inner${
                phase === "goal-idle" ? " launch-roll__summary-inner--placeholder" : ""
              }`}
            >
              <p className="launch-roll__headline">{headline}</p>
              {detail ? (
                <p className={settleError ? "launch-roll__error" : "launch-roll__successes"}>{detail}</p>
              ) : null}
            </div>
          </aside>
        </div>
        <footer className="launch-roll__actions">
          {showConfirm ? (
            <button
              type="button"
              className="project-modal__btn project-modal__btn--gold"
              disabled={busy || recording}
              onClick={onConfirm}
            >
              Confirm
            </button>
          ) : null}
        </footer>
      </div>
    </div>
  );
}

function RushDieToken({
  face, value, paired, dimBlank,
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
      ].filter(Boolean).join(" ")}
      title={`${value}`}
    >
      <img className="launch-roll__die-body" src={STANDARD_DIE_BODY_SRC} alt="" draggable={false} />
      {glyphSrc ? (
        <img
          className={[
            "launch-roll__die-glyph",
            `launch-roll__die-glyph--${face}`,
            paired ? "launch-roll__die-glyph--paired" : "",
          ].filter(Boolean).join(" ")}
          src={glyphSrc}
          alt=""
          draggable={false}
        />
      ) : null}
    </span>
  );
}

function rushHeadline(
  phase: RushPhase,
  goal: RushDieRoll | null,
  die: RushDieRoll | null,
  attempt: RushAttempt | null,
  settleError: string | null,
  dieBonus: number,
): string {
  if (phase === "goal-idle") return "Roll to Rush";
  if (phase === "goal-rolling" || phase === "goal-done" || phase === "fading") {
    const successes = goal?.successes ?? 0;
    return `${successes} ${successes === 1 ? "success" : "successes"}`;
  }
  if (phase === "die-rolling") return "Rolling the Project Die";
  if (phase === "die-scored") {
    const successes = attempt?.die?.successes ?? ((die?.successes ?? 0) + Math.max(0, dieBonus));
    return `${successes} ${successes === 1 ? "success" : "successes"}`;
  }
  if (settleError) return "Could not settle this Rush";
  if (!attempt?.kind) return "Saving the Rush";
  switch (attempt?.kind) {
    case "tie":
      return "Tied — the Project is unchanged";
    case "failCritical":
    case "failWin":
      return `Failure! ${Math.abs(attempt.delta ?? 0)} damage`;
    case "advance":
      return "Success! Project Advance";
    case "complete":
      return "Success! Project Rushed to Completion!";
    default:
      return "Rush settled";
  }
}

function rushDetail(
  phase: RushPhase,
  attempt: RushAttempt | null,
  settleError: string | null,
  dieBonus: number,
): string | null {
  if (phase === "die-scored" && dieBonus > 0) {
    return `Includes +${dieBonus} automatic ${dieBonus === 1 ? "success" : "successes"}.`;
  }
  if (phase !== "die-done") return null;
  if (settleError) return settleError;
  if (!attempt) return null;
  if (attempt.collapsed) return "Project Collapsed!";
  if (attempt.kind === "failCritical") return "Critical Launch. The Project survives.";
  if (attempt.kind === "failWin") return "Apply damage to Stake first.";
  if (attempt.kind === "advance") {
    return `${formatRushDate(attempt.originalEndDate)} → ${formatRushDate(attempt.newEndDate)}`;
  }
  if (attempt.kind === "complete") {
    return `Project Completed on ${formatRushDate(attempt.completedOn)}`;
  }
  return null;
}

function rushTone(kind: RushResultKind | null | undefined): string {
  if (kind === "advance" || kind === "complete") return "win";
  if (kind === "failCritical" || kind === "failWin") return "fail";
  return "idle";
}

function formatRushDate(date: { year: number; month: number; day: number } | null | undefined): string {
  if (!date) return "—";
  const months = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."];
  return `${months[date.month - 1] ?? ""} ${date.day}, ${date.year}`;
}
