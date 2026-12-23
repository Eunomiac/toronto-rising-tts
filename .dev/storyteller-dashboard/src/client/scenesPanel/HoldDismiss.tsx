import { useEffect, useRef, useState, type PointerEvent, type ReactElement } from "react";

const HOLD_MS = 900;

/** Click-and-hold control: fill grows from the left; releasing early drains it. */
export const HoldDismiss = ({
  label,
  onComplete
}: {
  readonly label: string;
  readonly onComplete: () => void;
}): ReactElement => {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const stop = (): void => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
  };

  const start = (event: PointerEvent<HTMLButtonElement>): void => {
    if (!event.isPrimary || event.button !== 0 || timer.current !== undefined) {
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setHolding(false);
      onComplete();
    }, HOLD_MS);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`lab-hold-dismiss${holding ? " holding" : ""}`}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onLostPointerCapture={stop}
    >
      <span className="lab-hold-dismiss-fill" />
      <span className="lab-hold-dismiss-label">{label}</span>
    </button>
  );
};
