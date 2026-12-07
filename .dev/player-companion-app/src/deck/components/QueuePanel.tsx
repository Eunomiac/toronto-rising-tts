import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import gsap from "gsap";
import type { PublicGameView } from "../engine/game";
import { useDeckModal } from "../hooks/useDeckModal";
import { prefersReducedMotion } from "../motion";

export function QueuedEffects({ view, full = false, limit, broadcastFirst = false }: {
  view: PublicGameView; full?: boolean; limit?: number; broadcastFirst?: boolean;
}) {
  const entries = (view.queue || []).filter((item) => full || item.listDisplay);
  const queue = limit ? entries.slice(-limit) : entries;
  const names = new Map([...view.slots, ...(view.tempSlots || [])].map((slot) => [slot?.id, slot?.name]));
  if (!queue.length) return full ? <p>No queued effects.</p> : null;
  return (
    <ul className="queue-list">
      {queue.map((item, index) => (
        <li key={`${item.id}-${index}`} className={item.styles.join(" ")}>
          {(broadcastFirst && item.broadcastMsg) || item.listDisplay || item.broadcastMsg || names.get(item.id) || "Complication"}
          {full && item.styles.includes("negated") && <span className="queue-effect-status"> (Negated)</span>}
        </li>
      ))}
    </ul>
  );
}

function QueueDialog({ view, close }: { view: PublicGameView; close: () => void }) {
  const dialog = useDeckModal();
  return (
    <dialog ref={dialog} className="project-modal deck-modal deck-results" data-note-surface="deck-queue"
      aria-labelledby="deck-queue-title" onCancel={(event) => { event.preventDefault(); close(); }}>
      <header className="project-modal__header project-modal__header--solo"><h2 id="deck-queue-title">Effects Queue</h2></header>
      <div className="project-modal__body deck-results__effects"><QueuedEffects view={view} full /></div>
      <footer className="project-modal__actions">
        <button type="button" className="project-modal__btn project-modal__btn--gold" onClick={close}>Close</button>
      </footer>
    </dialog>
  );
}

const PREVIEW_COUNT = 5;

type Arrival = { id: number; key: string; text: string; styles: string };

function QueueArrival({ arrival, target, done }: {
  arrival: Arrival;
  target: RefObject<HTMLButtonElement | null>;
  done: (id: number) => void;
}) {
  const notice = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const label = notice.current;
    const button = target.current;
    if (!label || !button) return;
    const banner = button.closest(".game")?.querySelector<HTMLElement>(".playmat-banner[data-banner-active]");
    if (banner) label.style.top = `${Math.max(label.offsetTop, banner.offsetTop + banner.offsetHeight + 18)}px`;
    const reducedMotion = prefersReducedMotion();
    const travel = (axis: "x" | "y") => {
      const from = label.getBoundingClientRect();
      const to = button.getBoundingClientRect();
      return axis === "x"
        ? to.left + to.width / 2 - from.left - from.width / 2
        : to.top + to.height / 2 - from.top - from.height / 2;
    };
    const timeline = gsap.timeline({ onComplete: () => done(arrival.id) });
    timeline.fromTo(label, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.18 });
    if (reducedMotion) {
      timeline.to(label, { autoAlpha: 0, duration: 0.2 }, "+=0.78");
    } else {
      timeline.to(label, {
        x: () => travel("x"), y: () => travel("y"), scaleX: 0.035, scaleY: 0.08,
        duration: 0.53, ease: "power3.in",
      }, "+=0.78");
      timeline.to(label, { autoAlpha: 0, duration: 0.2, ease: "power1.in" }, "<0.33");
    }
    return () => { timeline.kill(); };
  }, [arrival.id, done, target]);
  return <div className={`deck-banner queue-panel__arrival ${arrival.styles}`} ref={notice}>{arrival.text}</div>;
}

export function QueuePanel({ view }: { view: PublicGameView }) {
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [arrivals, setArrivals] = useState<Arrival[]>([]);
  const toggle = useRef<HTMLButtonElement>(null);
  const serial = useRef(0);
  const previous = useRef<{ gameId: string; ids: Set<string> } | undefined>(undefined);
  const finishArrival = useCallback((id: number) => setArrivals((current) => current.filter((item) => item.id !== id)), []);
  const unanswered = view.prompt?.purpose === "fill" ? view.prompt.replayId ?? view.prompt.cardId : undefined;
  useEffect(() => {
    const counts = new Map<string, number>();
    const entries = view.queue.filter((item) => item.listDisplay && item.id !== unanswered).map((item) => {
      const count = (counts.get(item.id) ?? 0) + 1;
      counts.set(item.id, count);
      return { item, key: `${item.id}:${count}` };
    });
    const seen = previous.current;
    const ids = new Set(entries.map(({ key }) => key));
    previous.current = { gameId: view.id, ids };
    if (seen?.gameId !== view.id) {
      setArrivals([]);
      return;
    }
    const added = entries.filter(({ key }) => !seen.ids.has(key)).map(({ item, key }) => ({
      id: ++serial.current, key, text: item.listDisplay, styles: item.styles.join(" "),
    }));
    setArrivals((current) => {
      const remaining = current.filter(({ key }) => ids.has(key));
      return added.length || remaining.length !== current.length ? [...remaining, ...added] : current;
    });
  }, [view.id, view.queue, unanswered]);
  const count = view.queue.filter((item) => item.listDisplay).length;
  if (!count && !arrivals.length) return null;
  return (
    <aside className={`queue-panel${expanded ? " is-expanded" : ""}`} aria-label="Effects Queue">
      <button ref={toggle} type="button" className="queue-panel__toggle" aria-expanded={expanded} aria-controls="deck-queue-entries"
        onClick={() => setExpanded((open) => !open)} aria-label="Queued effects"><span>Effects Queue</span></button>
      <div id="deck-queue-entries" hidden={!expanded}>
        <QueuedEffects view={view} limit={PREVIEW_COUNT} />
        {count > PREVIEW_COUNT && <button type="button" className="queue-panel__all" onClick={() => setShowAll(true)}>View all effects</button>}
      </div>
      <div className="queue-panel__arrivals" aria-hidden="true">
        {arrivals[0] && <QueueArrival key={arrivals[0].id} arrival={arrivals[0]} target={toggle} done={finishArrival} />}
      </div>
      {showAll && <QueueDialog view={view} close={() => setShowAll(false)} />}
    </aside>
  );
}
