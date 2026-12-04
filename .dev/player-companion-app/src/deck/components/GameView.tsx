import { useEffect, useRef } from "react";
import type { ClientRole } from "../engine/types";
import { playSfx, unlockAudio } from "../audio/sfx";
import { useGameRoom } from "../hooks/useGameRoom";
import { Board } from "./Board";
import { FloatingHud } from "./FloatingHud";
import { PromptModal } from "./PromptModal";
import { QueuePanel } from "./QueuePanel";

export function GameView({
  roomId,
  role,
  token,
  playerUrl,
  onEnded,
}: {
  roomId: string;
  role: ClientRole;
  token: string;
  playerUrl?: string;
  /** Fired once when this client first sees the sealed board (player Stop / auto-end). */
  onEnded?: (sessionId: string | null) => void;
}) {
  const { view, sessionId, error, connected, sendIntent } = useGameRoom(roomId, role, token);
  const wasEnded = useRef(false);

  useEffect(() => {
    if (!view) return;
    if (view.ended && !wasEnded.current) {
      wasEnded.current = true;
      onEnded?.(sessionId);
    }
    if (!view.ended) wasEnded.current = false;
  }, [view, sessionId, onEnded]);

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
      <PromptModal view={view} onIntent={sendIntent} />
      <FloatingHud role={role} view={view} onIntent={sendIntent} />
      <Board
        view={view}
        role={role}
        onFlip={(cardId) => {
          void unlockAudio().then(() => {
            playSfx("burn");
            sendIntent({ op: "flip", cardId });
          });
        }}
      />
      {error && <p className="banner error">{error}</p>}
    </div>
  );
}
