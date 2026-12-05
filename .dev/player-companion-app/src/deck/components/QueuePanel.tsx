import { useState } from "react";
import type { PublicGameView } from "../engine/game";

export function QueuedEffects({ view, full = false }: { view: PublicGameView; full?: boolean }) {
  const queue = (view.queue || []).filter((item) => full || item.listDisplay);
  const names = new Map([...view.slots, ...(view.tempSlots || [])].map((slot) => [slot?.id, slot?.name]));
  if (!queue.length) return full ? <p>No queued effects.</p> : null;
  return (
    <ul className="queue-list">
      {queue.map((item, index) => (
        <li key={`${item.id}-${index}`} className={item.styles.join(" ")}>
          {item.listDisplay || item.broadcastMsg || names.get(item.id) || "Complication"}
          {full && item.styles.includes("negated") && <span className="queue-effect-status"> (Negated)</span>}
        </li>
      ))}
    </ul>
  );
}

export function QueuePanel({ view }: { view: PublicGameView }) {
  const [expanded, setExpanded] = useState(false);
  if (!(view.queue || []).some((item) => item.listDisplay)) return null;
  return (
    <aside className={`queue-panel${expanded ? " is-expanded" : ""}`} aria-label="Queued effects">
      <button type="button" className="queue-panel__toggle" aria-expanded={expanded} aria-controls="deck-queue-entries"
        onClick={() => setExpanded((open) => !open)} aria-label="Queued effects" />
      <div id="deck-queue-entries"><QueuedEffects view={view} /></div>
    </aside>
  );
}
