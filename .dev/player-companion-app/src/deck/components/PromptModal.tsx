import { useEffect, useId, useState } from "react";
import type { PublicCard, DeckPrompt } from "../engine/types";
import { useDeckModal } from "../hooks/useDeckModal";

export function promptKey(prompt: DeckPrompt) {
  return prompt.id ?? JSON.stringify([
    prompt.cardId, prompt.purpose, prompt.text, prompt.subtext, prompt.selectCount,
    prompt.options, prompt.rowLabels, prompt.allowDuplicateSelections,
  ]);
}

export function PromptModal({ prompt, card, connected, error, onAnswer }: {
  prompt: DeckPrompt;
  card?: PublicCard | null;
  connected: boolean;
  error?: string | null;
  onAnswer: (answer: string) => void;
}) {
  const dialog = useDeckModal(card?.slot);
  const promptId = useId();
  const detailId = prompt.subtext ? `${promptId}-detail` : undefined;
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [rowPicks, setRowPicks] = useState<(string | null)[]>([]);
  const [sending, setSending] = useState(false);
  const isText = prompt.input === "text";
  const rowLabels = prompt.rowLabels;
  const useRows = !isText && Array.isArray(rowLabels) && rowLabels.length === prompt.selectCount;
  const isMulti = !isText && !useRows && prompt.selectCount > 1;
  const hasArt = Boolean(card?.up && card.imageStem);
  const disabled = sending || !connected || Boolean(prompt.error);

  useEffect(() => {
    if (error || !connected) setSending(false);
  }, [error, connected]);

  useEffect(() => {
    if (useRows) setRowPicks(Array.from({ length: prompt.selectCount }, () => null));
    else setPicked([]);
  }, [useRows, prompt.selectCount, prompt.cardId, prompt.text]);

  function send(answer: string) {
    if (disabled || !answer.trim()) return;
    setSending(true);
    onAnswer(answer.trim());
  }

  function choose(value: string) {
    if (!isMulti) {
      setPicked([value]);
      send(value);
      return;
    }
    setPicked((current) => current.includes(value)
      ? current.filter((id) => id !== value)
      : current.length < prompt.selectCount ? [...current, value] : current);
  }

  function chooseRow(rowIndex: number, value: string) {
    setRowPicks((current) => {
      const next = current.length === prompt.selectCount
        ? [...current]
        : Array.from({ length: prompt.selectCount }, (_, i) => current[i] ?? null);
      next[rowIndex] = value;
      if (next.every((pick): pick is string => typeof pick === "string" && pick !== "")) {
        send(next.join("\n"));
      }
      return next;
    });
  }

  return (
    <dialog
      ref={dialog}
      className={`project-modal deck-modal deck-player-prompt${hasArt ? " deck-player-prompt--with-card" : ""}`}
      data-note-surface="deck-prompt"
      aria-labelledby={promptId}
      aria-describedby={detailId}
      onCancel={(event) => event.preventDefault()}
    >
      {hasArt && card && (
        <img className="deck-player-prompt__card"
          src={`/assets/cards/${card.imageStem}${card.enhanced ? "_enhanced" : ""}.webp`}
          alt={card.enhanced ? `${card.name} (enhanced)` : card.name} />
      )}
      <form
        className="project-modal__body deck-player-prompt__body"
        onSubmit={(event) => {
          event.preventDefault();
          if (isText) send(text);
          else if (useRows) {
            const ready = rowPicks.every((pick): pick is string => typeof pick === "string" && pick !== "");
            if (ready) send(rowPicks.join("\n"));
          } else if (isMulti && picked.length === prompt.selectCount) send(picked.join("\n"));
        }}
      >
        <h2 id={promptId}>{prompt.text}</h2>
        {prompt.subtext && <p id={detailId} className="deck-player-prompt__detail">{prompt.subtext}</p>}
        {(prompt.error || error || !connected) && (
          <p className="banner error" role="status">{prompt.error || error || "Reconnecting…"}</p>
        )}
        {isText ? (
          <label className="project-modal__field">
            <input aria-labelledby={promptId} value={text} onChange={(event) => setText(event.target.value)}
              disabled={disabled} autoFocus />
          </label>
        ) : useRows ? (
          <div className="deck-player-prompt__rows" role="group" aria-labelledby={promptId}>
            {rowLabels!.map((label, rowIndex) => {
              const rowId = `${promptId}-row-${rowIndex}`;
              const selected = rowPicks[rowIndex] ?? null;
              return (
                <div key={rowId} className="deck-player-prompt__row" role="group" aria-labelledby={rowId}>
                  <p id={rowId} className="deck-player-prompt__row-label">{label}</p>
                  <div className="deck-player-prompt__choices">
                    {prompt.options.map((option) => (
                      <button
                        key={`${rowId}-${option.id}`}
                        type="button"
                        className="project-modal__btn project-modal__btn--gold"
                        aria-pressed={selected === option.id}
                        disabled={disabled}
                        onClick={() => chooseRow(rowIndex, option.id)}
                      >{option.label}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="deck-player-prompt__choices" role="group" aria-labelledby={promptId}>
            {prompt.options.map((option) => {
              const selected = picked.includes(option.id);
              return (
                <button key={option.id} type="button"
                  className="project-modal__btn project-modal__btn--gold"
                  aria-pressed={selected}
                  disabled={disabled || (isMulti && !selected && picked.length >= prompt.selectCount)}
                  onClick={() => choose(option.id)}
                >{option.label}</button>
              );
            })}
          </div>
        )}
        {(isText || isMulti) && (
          <div className="project-modal__actions">
            <button type="submit" className="project-modal__btn project-modal__btn--gold"
              disabled={disabled || (isText ? !text.trim() : picked.length !== prompt.selectCount)}>OK</button>
          </div>
        )}
      </form>
    </dialog>
  );
}
