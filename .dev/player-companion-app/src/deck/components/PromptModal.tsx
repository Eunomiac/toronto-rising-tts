import { useState } from "react";
import type { PublicGameView } from "../engine/game";
import type { GameIntent } from "../protocol";

export function PromptModal({
  view,
  onIntent,
}: {
  view: PublicGameView;
  onIntent: (intent: GameIntent) => void;
}) {
  const prompt = view.prompt;
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  if (!prompt) return null;

  const send = (answer: string) => {
    if (!answer.trim()) return;
    onIntent({ op: "answer", text: answer });
    setText("");
    setPicked([]);
  };

  return (
    <div className="project-modal-backdrop" role="presentation">
      <div className="project-modal project-modal--prompt" role="dialog" aria-modal="true">
        <header className="project-modal__header project-modal__header--solo">
          <h2>{prompt.text}</h2>
        </header>
        <form
          className="project-modal__body"
          onSubmit={(event) => {
            event.preventDefault();
            if (prompt.input === "text") send(text);
            else send(picked.join("\n"));
          }}
        >
          {prompt.error && <p className="banner error">{prompt.error}</p>}
          {prompt.input === "choice" && (
            <footer className="project-modal__actions project-modal__actions--pair">
              {prompt.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="project-modal__btn project-modal__btn--gold"
                  onClick={() => send(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </footer>
          )}
          {prompt.input === "select" && (
            <label className="project-modal__field">
              <select
                multiple={prompt.selectCount > 1}
                size={prompt.selectCount > 1 ? Math.min(6, prompt.options.length) : undefined}
                value={prompt.selectCount > 1 ? picked : picked[0] || ""}
                onChange={(event) => {
                  const values = [...event.target.selectedOptions].map((option) => option.value);
                  setPicked(values.slice(0, prompt.selectCount));
                }}
              >
                {prompt.selectCount === 1 && <option value="" />}
                {prompt.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {prompt.input === "text" && (
            <label className="project-modal__field">
              <input value={text} onChange={(event) => setText(event.target.value)} autoFocus />
            </label>
          )}
          {prompt.input !== "choice" && (
            <footer className="project-modal__actions">
              <button
                type="submit"
                className="project-modal__btn project-modal__btn--gold"
                disabled={
                  Boolean(prompt.error) ||
                  (prompt.input === "text" ? !text.trim() : picked.length !== prompt.selectCount)
                }
              >
                Confirm
              </button>
            </footer>
          )}
        </form>
      </div>
    </div>
  );
}
