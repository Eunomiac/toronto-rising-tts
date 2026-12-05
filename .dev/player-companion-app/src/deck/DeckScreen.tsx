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
    (focusSessionId?: string | null) => {
      if (identity.user) {
        const focus = focusSessionId || projectFromUrl;
        go(hubHref(identity.user, focus ? { focus } : undefined));
        return;
      }
      go("/");
    },
    [identity.user, projectFromUrl],
  );

  const onEnded = useCallback(
    (sessionId: string | null) => {
      // Only the seated player leaves automatically; watchers stay on the sealed board.
      if (role !== "player") return;
      backToDashboard(sessionId);
    },
    [role, backToDashboard],
  );

  return (
    <div className="deck-screen" data-note-surface="deck-board">
      <button
        type="button"
        className="companion-back companion-back--deck-close"
        aria-label="Close and return to Project Dashboard"
        onClick={() => backToDashboard(projectFromUrl)}
      >
        X
      </button>
      <GameView roomId={roomId} role={role} token={token} onEnded={onEnded} />
      <DebugNotesSlot />
    </div>
  );
}
