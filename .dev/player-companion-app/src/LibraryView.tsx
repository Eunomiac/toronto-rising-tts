import { useEffect, useState } from "react";
import {
  characterLabel,
  forgetCharacter,
  identitySearch,
  isStoryteller,
  type CompanionUser,
} from "./identity";
import { fetchLibrary, type LibrarySession } from "./sessions";

export function LibraryView({
  user,
  session,
  onOpen,
}: {
  user: CompanionUser;
  session: string | null;
  onOpen: (path: string) => void;
}) {
  const [rows, setRows] = useState<LibrarySession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const storyteller = isStoryteller(user);

  useEffect(() => {
    let active = true;
    fetchLibrary(user)
      .then((list) => {
        if (!active) return;
        if (storyteller) {
          setRows(list);
          return;
        }
        const own = list.filter((row) => row.charKey === user);
        const watching = list.filter((row) => row.charKey !== user);
        setRows([...own, ...watching]);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load games.");
      });
    return () => {
      active = false;
    };
  }, [user, storyteller]);

  return (
    <main className="companion-library">
      <button type="button" className="companion-back" onClick={() => onOpen(`/${identitySearch(user, session)}`)}>
        Map
      </button>
      <h1>Games</h1>
      <button
        type="button"
        onClick={() => {
          forgetCharacter();
          onOpen(session ? `/?session=${encodeURIComponent(session)}` : "/");
        }}
      >
        Switch character
      </button>
      {error && <p>{error}</p>}
      {rows && rows.length === 0 && <p>No games are open.</p>}
      <ul>
        {rows?.map((row) => {
          const title = storyteller
            ? `${characterLabel(row.charKey)}'s game`
            : row.charKey === user
              ? "Your game"
              : `${characterLabel(row.charKey)}'s game`;
          const roleNote = storyteller ? " · Storyteller" : row.join.role === "observer" ? " · watching" : "";
          return (
            <li key={row.id} className={!storyteller && row.charKey === user ? "own" : undefined}>
              <button
                type="button"
                onClick={() => {
                  if (storyteller && row.join.role !== "storyteller") {
                    setError(
                      "This Games list did not return a Storyteller join link. Refresh the page; if it still fails, restart the Storyteller Dashboard and try again.",
                    );
                    return;
                  }
                  onOpen(`/g/${row.deckRoomId}?role=${row.join.role}&token=${encodeURIComponent(row.join.token)}&user=${user}${session ? `&session=${encodeURIComponent(session)}` : ""}`);
                }}
              >
                <strong>{title}</strong>
                <span> · {row.subject.playerLabel}{row.status === "finished" ? " · finished" : ""}{roleNote}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
