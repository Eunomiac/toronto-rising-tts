import { useCallback } from "react";
import { DebugNotesSlot } from "#debug-notes";
import { readIdentity } from "../identity";
import { hubHref } from "../sessions";
import type { ClientRole } from "./engine/types";
import { GameView } from "./components/GameView";
import "./styles/main.scss";

export function DeckScreen({
  roomId,
  role,
  token,
}: {
  roomId: string;
  role: ClientRole;
  token: string;
}) {
  const identity = readIdentity(window.location.search);
  const projectFromUrl = new URLSearchParams(window.location.search).get("project");

  const go = (path: string) => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const backToDashboard = useCallback(
    (resultId?: string | null) => {
      if (identity.user) {
        go(hubHref(identity.user, resultId ? { deckResult: resultId } : undefined));
        return;
      }
      go("/");
    },
    [identity.user],
  );

  const onConfirmed = useCallback(
    (sessionId: string | null) => {
      backToDashboard(sessionId || projectFromUrl);
    },
    [backToDashboard, projectFromUrl],
  );

  return (
    <div className="deck-screen" data-note-surface="deck-board">
      <button
        type="button"
        className="companion-back companion-back--deck-close"
        aria-label="Close and return to Project Dashboard"
        onClick={() => backToDashboard()}
      >
        X
      </button>
      <GameView key={roomId} roomId={roomId} role={role} token={token} onConfirmed={onConfirmed} />
      <DebugNotesSlot />
    </div>
  );
}
