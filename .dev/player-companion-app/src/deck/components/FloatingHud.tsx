import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import type { ClientRole } from "../engine/types";
import type { PublicGameView } from "../engine/game";
import type { GameIntent } from "../protocol";
import { floatBob, totalsPunch } from "../motion";
import { fireIntent } from "../lib/fireIntent";

gsap.registerPlugin(useGSAP);

/** Unicode minus (U+2212) for negatives — not a hyphen. */
function signed(n: number): string {
  if (n > 0) return `+${n}`;
  if (n === 0) return "+0";
  return `−${Math.abs(n)}`;
}

function scoreClass(
  kind: "original" | "complications" | "adjusted",
  value: number,
  original: number,
  adjusted: number,
): string {
  const tone = value >= 0 ? "pos" : "neg";
  const parts = ["float-score", kind, tone];
  if (kind === "original" && value < 0 && adjusted < 0) parts.push("neon");
  if (kind === "adjusted" && value >= 0 && value > original) parts.push("neon");
  return parts.join(" ");
}

function statusFor(view: PublicGameView): string | null {
  if (view.ended) return null;
  if (view.enhanceNext) return "Next card enhanced";
  return null;
}

export function FloatingHud({
  role,
  view,
  onIntent,
}: {
  role: ClientRole;
  view: PublicGameView;
  onIntent: (intent: GameIntent) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const prevTotal = useRef(view.totals.complicationsTotal);
  const status = statusFor(view);

  useGSAP(
    () => {
      if (!root.current) return;
      const floats = Array.from(
        root.current.querySelectorAll(".float-score .bob, .float-status .bob"),
      );
      floatBob(floats);
    },
    { scope: root, dependencies: [status] },
  );

  useEffect(() => {
    if (prevTotal.current !== view.totals.complicationsTotal) {
      totalsPunch(root.current?.querySelector(".float-score.complications") ?? null);
      prevTotal.current = view.totals.complicationsTotal;
    }
  }, [view.totals.complicationsTotal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || view.ended) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      e.preventDefault();
      if (role === "player") void fireIntent({ op: "stop" }, onIntent);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [role, view.ended, onIntent]);

  const { originalMargin, adjustedMargin, complicationsTotal } = view.totals;

  return (
    <div className={`floating-hud role-${role}`} data-note-surface="deck-hud" ref={root}>
      <div className="float-score-cluster" aria-hidden={false}>
        <div
          className={scoreClass("original", originalMargin, originalMargin, adjustedMargin)}
          aria-label="Original margin"
        >
          <span className="bob">{signed(originalMargin)}</span>
        </div>
        <div
          className={scoreClass(
            "complications",
            complicationsTotal,
            originalMargin,
            adjustedMargin,
          )}
          aria-label="Complications total"
        >
          <span className="bob">{signed(complicationsTotal)}</span>
        </div>
        <div
          className={scoreClass("adjusted", adjustedMargin, originalMargin, adjustedMargin)}
          aria-label="Adjusted margin"
        >
          <span className="bob">
            {signed(adjustedMargin)}
            {view.totals.buzzkillCapped ? "*" : ""}
          </span>
        </div>
      </div>

      {status && (
        <p className="float-status" role="status">
          <span className="bob">{status}</span>
        </p>
      )}

      {role === "player" && !view.ended && (
        <button
          type="button"
          className="float-stop"
          onClick={() => void fireIntent({ op: "stop" }, onIntent)}
        >
          Stop
        </button>
      )}

      {view.ended && (
        <div className="float-sealed">
          Sealed {signed(view.finalTotal ?? 0)}
        </div>
      )}
    </div>
  );
}
