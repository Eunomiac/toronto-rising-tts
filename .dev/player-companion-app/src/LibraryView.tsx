import { useEffect, useState } from "react";
import { characterLabel, forgetCharacter, identitySearch, type CharacterKey } from "./identity";
import { fetchLibrary, type LibrarySession } from "./sessions";

export function LibraryView({
  user,
  session,
  onOpen,
}: {
  user: CharacterKey;
  session: string | null;
  onOpen: (path: string) => void;
}) {
  const [rows, setRows] = useState<LibrarySession[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchLibrary(user)
      .then((list) => {
        if (!active) return;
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
  }, [user]);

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
        {rows?.map((row) => (
          <li key={row.id} className={row.charKey === user ? "own" : undefined}>
            <button
              type="button"
              onClick={() => onOpen(`/g/${row.deckRoomId}?role=${row.join.role}&token=${encodeURIComponent(row.join.token)}&user=${user}${session ? `&session=${encodeURIComponent(session)}` : ""}`)}
            >
              <strong>{row.charKey === user ? "Your game" : `${characterLabel(row.charKey)}'s game`}</strong>
              <span> · {row.subject.playerLabel}{row.status === "finished" ? " · finished" : ""}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
