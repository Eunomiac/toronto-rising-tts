import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState, type ReactElement } from "react";

type Props = {
  readonly className: string;
  readonly text: string;
};

type Tip = {
  readonly left: number;
  readonly top: number;
};

const EDGE_PADDING = 8;

/** One unwrapped due-list line. Hover reveals the full text over the card when it is cut off. */
export const DueOverflowLine = ({ className, text }: Props): ReactElement => {
  const ref = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  const hide = (): void => setTip(null);
  const show = (): void => {
    const el = ref.current;
    if (!el || el.scrollWidth <= el.clientWidth) {
      setTip(null);
      return;
    }
    const card = el.closest("li") ?? el;
    const rect = card.getBoundingClientRect();
    const line = el.getBoundingClientRect();
    setTip({ left: rect.left, top: line.top });
  };

  useLayoutEffect(() => {
    const node = tipRef.current;
    if (!tip || !node) {
      return;
    }
    const width = node.getBoundingClientRect().width;
    let left = tip.left;
    if (left + width > window.innerWidth - EDGE_PADDING) {
      left = window.innerWidth - EDGE_PADDING - width;
    }
    left = Math.max(EDGE_PADDING, left);
    if (left !== tip.left) {
      setTip({ left, top: tip.top });
    }
  }, [tip, text]);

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
          ref={tipRef}
          className="roll-due-tip"
          style={{ left: tip.left, top: tip.top }}
        >
          {text}
        </span>,
        document.body
      )}
    </span>
  );
};
