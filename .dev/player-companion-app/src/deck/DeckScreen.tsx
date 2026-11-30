import { useEffect, useState } from "react";
import { characterLabel, identitySearch, readIdentity, type CompanionUser } from "../identity";
import { fetchLibrary, type LibrarySession } from "../sessions";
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
  const [others, setOthers] = useState<LibrarySession[]>([]);

  useEffect(() => {
    if (!identity.user) return;
    let active = true;
    fetchLibrary(identity.user)
      .then((rows) => {
        if (active) setOthers(rows.filter((row) => row.deckRoomId !== roomId && row.status === "open"));
      })
      .catch(() => {
        if (active) setOthers([]);
      });
    return () => {
      active = false;
    };
  }, [identity.user, roomId]);

  const go = (path: string) => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  return (
    <>
      <button
        type="button"
        className="companion-back"
        onClick={() => go(`/${identity.user ? identitySearch(identity.user, identity.session) : ""}`)}
      >
        Map
      </button>
      {others.length > 0 && (
        <div className="companion-column">
          {others.map((row) => (
            <button
              key={row.id}
              type="button"
              className={row.charKey === identity.user ? "own" : undefined}
              onClick={() => go(`/g/${row.deckRoomId}?role=${row.join.role}&token=${encodeURIComponent(row.join.token)}${identity.user ? `&user=${identity.user}` : ""}`)}
            >
              {rowLabel(row, identity.user)}
            </button>
          ))}
        </div>
      )}
      <GameView roomId={roomId} role={role} token={token} />
    </>
  );
}

function rowLabel(row: LibrarySession, user: CompanionUser | null): string {
  const name = characterLabel(row.charKey);
  if (user && user !== "storyteller" && row.charKey === user) {
    return `Your game · ${row.subject.playerLabel}`;
  }
  return `${name}'s game`;
}
