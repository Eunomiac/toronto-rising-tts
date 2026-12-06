import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PublicGameView } from "../engine/game";
import { useDeckModal } from "../hooks/useDeckModal";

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

export function QueuePanel({ view }: { view: PublicGameView }) {
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [arrivals, setArrivals] = useState<{ id: number; text: string; styles: string; delay: number }[]>([]);
  const serial = useRef(0);
  const previous = useRef<{ gameId: string; ids: Set<string> } | undefined>(undefined);
  useEffect(() => {
    const counts = new Map<string, number>();
    const entries = view.queue.filter((item) => item.listDisplay).map((item) => {
      const count = (counts.get(item.id) ?? 0) + 1;
      counts.set(item.id, count);
      return { item, key: `${item.id}:${count}` };
    });
    const seen = previous.current;
    previous.current = { gameId: view.id, ids: new Set(entries.map(({ key }) => key)) };
    if (seen?.gameId !== view.id) {
      setArrivals([]);
      return;
    }
    const added = entries.filter(({ key }) => !seen.ids.has(key)).map(({ item }, index) => ({
      id: ++serial.current, text: item.listDisplay, styles: item.styles.join(" "), delay: index * 0.28,
    }));
    if (added.length) setArrivals((current) => [...current, ...added]);
  }, [view.id, view.queue]);
  const count = view.queue.filter((item) => item.listDisplay).length;
  if (!count && !arrivals.length) return null;
  return (
    <aside className={`queue-panel${expanded ? " is-expanded" : ""}`} aria-label="Effects Queue">
      <button type="button" className="queue-panel__toggle" aria-expanded={expanded} aria-controls="deck-queue-entries"
        onClick={() => setExpanded((open) => !open)} aria-label="Queued effects"><span>Effects Queue</span></button>
      <div id="deck-queue-entries" hidden={!expanded}>
        <QueuedEffects view={view} limit={PREVIEW_COUNT} />
        {count > PREVIEW_COUNT && <button type="button" className="queue-panel__all" onClick={() => setShowAll(true)}>View all effects</button>}
      </div>
      <div className="queue-panel__arrivals" aria-hidden="true">
        {arrivals.map(({ id, text, styles, delay }) => (
          <div key={id} className={`queue-panel__arrival ${styles}`}
            style={{ "--arrival-offset": `${delay}s` } as CSSProperties}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && event.animationName === "queue-arrival") {
                setArrivals((current) => current.filter((item) => item.id !== id));
              }
            }}>{text}</div>
        ))}
      </div>
      {showAll && <QueueDialog view={view} close={() => setShowAll(false)} />}
    </aside>
  );
}
