import { createPortal } from "react-dom";
import { useRef, useState, type ReactElement } from "react";

type Props = {
  readonly className: string;
  readonly text: string;
};

const EDGE_PADDING = 8;

/** One unwrapped due-list line. Hover reveals the full text when it is cut off, like Character Sheet specialties. */
export const DueOverflowLine = ({ className, text }: Props): ReactElement => {
  const ref = useRef<HTMLSpanElement>(null);
  const [tip, setTip] = useState<{ readonly left: number; readonly top: number; readonly maxWidth: number } | null>(null);

  const hide = (): void => setTip(null);
  const show = (): void => {
    const el = ref.current;
    if (!el || el.scrollWidth <= el.clientWidth) {
      setTip(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    const maxWidth = Math.min(36 * 16, window.innerWidth - EDGE_PADDING * 2);
    let left = rect.left;
    if (left + maxWidth > window.innerWidth - EDGE_PADDING) {
      left = window.innerWidth - EDGE_PADDING - maxWidth;
    }
    left = Math.max(EDGE_PADDING, left);
    const top = Math.min(rect.bottom + 4, window.innerHeight - EDGE_PADDING - 24);
    setTip({ left, top, maxWidth });
  };

  return (
    <span
      ref={ref}
      className={className}
      onMouseEnter={show}
      onMouseLeave={hide}
    >
      {text}
      {tip && createPortal(
        <span
          className="roll-due-tip"
          style={{ left: tip.left, top: tip.top, maxWidth: tip.maxWidth }}
        >
          {text}
        </span>,
        document.body
      )}
    </span>
  );
};
