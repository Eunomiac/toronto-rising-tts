import { useEffect, useRef, useState } from "react";

export function HoldButton({
  label,
  onComplete,
  disabled,
  tone = "danger",
  className,
}: {
  label: string;
  onComplete: () => void;
  disabled?: boolean;
  className?: string;
  /** Danger (Delete/Abandon) or gold (Withdraw) click-to-fill. */
  tone?: "danger" | "gold";
}) {
  const [phase, setPhase] = useState<"idle" | "holding" | "nudge" | "drain">("idle");
  const timer = useRef<number | undefined>(undefined);
  const startedAt = useRef(0);
  const complete = useRef(onComplete);
  complete.current = onComplete;
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const duration = 900;
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!disabled) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setPhase("idle");
  }, [disabled]);

  const releaseEarly = () => {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const fraction = (performance.now() - startedAt.current) / duration;
    buttonRef.current?.style.setProperty("--hold-release-width", `${Math.min(fraction, 1) * 100}%`);
    setPhase(fraction < 0.12 ? "nudge" : "drain");
  };

  const toneClass =
    tone === "gold"
      ? "project-modal__btn project-modal__btn--hold-gold hold-btn hold-btn--gold"
      : "project-modal__btn project-modal__btn--danger hold-btn";

  const start = () => {
    if (disabled || timer.current !== undefined) return;
    const width = buttonRef.current?.offsetWidth;
    if (width) buttonRef.current?.style.setProperty("--hold-btn-width", `${width}px`);
    startedAt.current = performance.now();
    setPhase("holding");
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setPhase("idle");
      complete.current();
    }, duration);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={[className ? `hold-btn${tone === "gold" ? " hold-btn--gold" : ""}` : toneClass, className, phase !== "idle" ? phase : ""]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        start();
      }}
      onPointerUp={releaseEarly}
      onPointerCancel={releaseEarly}
      onPointerLeave={releaseEarly}
      onLostPointerCapture={releaseEarly}
      onBlur={releaseEarly}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!disabled && !event.repeat) start();
      }}
      onKeyUp={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        releaseEarly();
      }}
    >
      <span className="hold-btn__label">{label}</span>
      <span
        className="hold-btn__fill"
        aria-hidden="true"
        onAnimationEnd={(event) => {
          if (event.animationName === "project-hold-nudge" || event.animationName === "project-hold-drain") setPhase("idle");
        }}
      >
        <span className="hold-btn__fill-text">{label}</span>
      </span>
    </button>
  );
}
