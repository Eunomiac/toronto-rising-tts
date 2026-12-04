import type { PublicGameView } from "../engine/game";

export function QueuePanel({ view }: { view: PublicGameView }) {
  const queue = (view.queue || []).filter((item) => item.listDisplay);
  if (!queue.length) return null;
  return (
    <aside className="queue-panel">
      <ul className="queue-list">
        {queue.map((item, index) => (
          <li key={`${item.id}-${index}`} className={item.styles.join(" ")}>
            {item.listDisplay}
          </li>
        ))}
      </ul>
    </aside>
  );
}
