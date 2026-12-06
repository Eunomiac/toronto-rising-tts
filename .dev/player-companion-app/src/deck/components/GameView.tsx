import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { createPortal } from "react-dom";
import { CCLib } from "../CCLib";
import type { ClientRole } from "../engine/types";
import { playSfx, unlockAudio } from "../audio/sfx";
import { useGameRoom } from "../hooks/useGameRoom";
import { useDeckModal } from "../hooks/useDeckModal";
import { Board, isCardSelection } from "./Board";
import { FloatingHud } from "./FloatingHud";
import { PromptModal, promptKey } from "./PromptModal";
import { QueuePanel, QueuedEffects } from "./QueuePanel";
import { prefersReducedMotion } from "../motion";
import type { PublicGameView } from "../engine/game";

const FINAL_CARD_READ_MS = 1900;

function DeckResults({ view, sourceSlot, onReview, onConfirm }: {
  view: PublicGameView;
  sourceSlot?: number;
  onReview: () => void;
  onConfirm: () => void;
}) {
  const dialog = useDeckModal(sourceSlot);
  return (
    <dialog ref={dialog} className="project-modal deck-modal deck-results" data-note-surface="deck-results" aria-labelledby="deck-results-title"
      onCancel={(event) => { event.preventDefault(); onReview(); }}>
      <header className="project-modal__header project-modal__header--solo"><h2 id="deck-results-title">Complications Results</h2></header>
      <div className="project-modal__body">
        <dl className="deck-results__totals">
          <div><dt>Original margin</dt><dd>{view.totals.originalMargin}</dd></div>
          <div><dt>Complications</dt><dd>{view.finalTotal ?? view.totals.complicationsTotal}</dd></div>
          <div><dt>Final margin</dt><dd>{view.totals.adjustedMargin}</dd></div>
        </dl>
        <h3 className="project-modal__section-title">Queued effects</h3>
        <div className="deck-results__effects"><QueuedEffects view={view} full broadcastFirst /></div>
      </div>
      <footer className="project-modal__actions">
        <button type="button" className="project-modal__btn project-modal__btn--gold" onClick={onConfirm}>Confirm</button>
        <button type="button" className="project-modal__btn project-modal__btn--hold-gold" onClick={onReview}>View Board</button>
      </footer>
    </dialog>
  );
}

export function GameView({
  roomId,
  role,
  token,
  playerUrl,
  onConfirmed,
}: {
  roomId: string;
  role: ClientRole;
  token: string;
  playerUrl?: string;
  onConfirmed: (sessionId: string | null) => void;
}) {
  const { view, sessionId, error, connected, sendIntent, runHelper } = useGameRoom(roomId, role, token);
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [readingFinalCard, setReadingFinalCard] = useState(false);
  const previousView = useRef<PublicGameView | null>(null);
  const exitFade = useRef<HTMLDivElement>(null);
  const exitTween = useRef<gsap.core.Tween | null>(null);
  const confirming = useRef(false);
  const pendingChoice = useRef(false);
  useEffect(() => () => { exitTween.current?.kill(); }, []);
  useEffect(() => {
    if (import.meta.env.DEV && role === "player") return CCLib.BindRoomHelpers(runHelper);
  }, [role, runHelper]);

  useEffect(() => {
    pendingChoice.current = false;
  }, [view?.prompt, error, connected]);

  useLayoutEffect(() => {
    const previous = previousView.current;
    previousView.current = view;
    if (!view?.ended || previous?.ended !== false || !view.last || previous.last === view.last) return;
    setReadingFinalCard(true);
    const timer = window.setTimeout(() => setReadingFinalCard(false), FINAL_CARD_READ_MS);
    return () => window.clearTimeout(timer);
  }, [view?.id, view?.ended, view?.last]);

  if (error && !view) {
    return (
      <div className="page error">
        <h1>Deck of Complications</h1>
        <p>{error}</p>
      </div>
    );
  }

  if (!view) {
    return (
      <div className="page loading">
        <p>{connected ? "Loading the board…" : "Connecting…"}</p>
      </div>
    );
  }

  const prompt = view.prompt;
  const promptCard = prompt && [...view.slots, ...(view.tempSlots ?? [])]
    .find((slot) => slot?.id === prompt.cardId);
  const onBoard = isCardSelection(view);
  const choiceIds = onBoard && role === "player" ? prompt?.options.map((option) => option.id) : undefined;
  const resultAvailable = view.ended && role === "player" && !readingFinalCard;
  const confirm = () => {
    if (confirming.current || !exitFade.current) return;
    confirming.current = true;
    setLeaving(true);
    exitTween.current = gsap.to(exitFade.current, {
      autoAlpha: 1,
      duration: prefersReducedMotion() ? 0 : 1,
      ease: "none",
      onComplete: () => onConfirmed(sessionId),
    });
  };

  return (
    <div className={`page game immersive role-${role}`}>
      {role === "storyteller" && playerUrl && (
        <button
          type="button"
          className="solo-dev-tools copy-link"
          onClick={async () => {
            await navigator.clipboard.writeText(playerUrl);
          }}
        >
          Copy player link · {roomId}
        </button>
      )}
      {!connected && <p className="reconnect-pill">Reconnecting…</p>}
      <QueuePanel view={view} />
      {!onBoard && !view.ended && role === "player" && prompt && (
        <PromptModal key={promptKey(prompt)}
          prompt={prompt} card={promptCard} connected={connected} error={error}
          onAnswer={(text) => sendIntent({ op: "answer", text })} />
      )}
      <FloatingHud role={role} view={view} onIntent={sendIntent} connected={connected} error={error}
        onContinue={resultAvailable && reviewingBoard && !leaving ? () => setReviewingBoard(false) : undefined} />
      <Board
        view={view}
        role={role}
        connected={connected}
        flipError={error}
        choiceIds={choiceIds}
        onChoose={(id) => {
          if (!connected || pendingChoice.current) return;
          pendingChoice.current = true;
          sendIntent({ op: "answer", text: id });
        }}
        onFlip={(cardId) => {
          sendIntent({ op: "flip", cardId });
          void unlockAudio().then(() => playSfx("burn"));
        }}
      />
      {resultAvailable && !reviewingBoard && !leaving && (
        <DeckResults view={view} sourceSlot={[...view.slots, ...view.tempSlots].find((card) => card?.up && card.id === view.last)?.slot}
          onReview={() => setReviewingBoard(true)} onConfirm={confirm} />
      )}
      {createPortal(<div className="deck-exit-fade" ref={exitFade} aria-hidden />, document.body)}
      {error && <p className="banner error">{error}</p>}
    </div>
  );
}
