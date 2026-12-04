import { useState } from "react";
import type { PublicGameView } from "../engine/game";
import type { GameIntent } from "../protocol";

export function QueuePanel({
  view,
  onIntent,
}: {
  view: PublicGameView;
  onIntent: (intent: GameIntent) => void;
}) {
  const [open, setOpen] = useState(true);
  const [answer, setAnswer] = useState("");
  const queue = view.queue || [];
  const prompt = view.prompt;

  return (
    <aside className={`queue-panel${open ? " is-open" : ""}`}>
      <button type="button" className="queue-toggle" onClick={() => setOpen((value) => !value)}>
        Queue ({queue.length})
      </button>
      {open && (
        <ol className="queue-list">
          {queue.length === 0 && <li className="queue-empty">No effects queued yet.</li>}
          {queue.map((item, index) => (
            <li key={`${item.id}-${index}`} className={item.styles.join(" ")}>
              {item.listDisplay}
            </li>
          ))}
        </ol>
      )}
      {prompt && (
        <form
          className="queue-prompt"
          onSubmit={(event) => {
            event.preventDefault();
            const text = answer.trim();
            if (!text) return;
            onIntent({ op: "answer", text });
            setAnswer("");
          }}
        >
          <p>{prompt.text}</p>
          <input value={answer} onChange={(event) => setAnswer(event.target.value)} />
          <button type="submit">Answer</button>
        </form>
      )}
      {view.ended && queue.length > 0 && (
        <div className="queue-end">
          <h2>Queued effects</h2>
          <ol>
            {queue.map((item, index) => (
              <li key={`end-${item.id}-${index}`}>{item.listDisplay}</li>
            ))}
          </ol>
        </div>
      )}
    </aside>
  );
}
