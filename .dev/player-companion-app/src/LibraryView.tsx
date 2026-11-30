import { useEffect, useState } from "react";
import {
  characterLabel,
  forgetCharacter,
  identitySearch,
  isCharacterKey,
  isStoryteller,
  type CompanionUser,
} from "./identity";
import {
  createProjectLaunch,
  fetchLibrary,
  projectHref,
  projectLabel,
  type LibrarySession,
} from "./sessions";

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
  const [goalDraft, setGoalDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const storyteller = isStoryteller(user);

  useEffect(() => {
    let active = true;
    fetchLibrary(user)
      .then((list) => {
        if (active) setRows(list);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load games.");
      });
    return () => {
      active = false;
    };
  }, [user]);

  const onNewProject = async () => {
    if (!isCharacterKey(user) || !goalDraft.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await createProjectLaunch(user, goalDraft.trim());
      setGoalDraft("");
      onOpen(projectHref(created, user, session));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not start the project.");
    } finally {
      setCreating(false);
    }
  };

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
      {storyteller && (
        <button type="button" onClick={() => onOpen(`/chronicle${identitySearch(user, session)}`)}>
          Chronicle snapshot
        </button>
      )}
      {!storyteller && isCharacterKey(user) && (
        <section className="companion-new-project">
          <h2>New Project</h2>
          <label className="companion-field">
            Goal
            <textarea
              value={goalDraft}
              rows={3}
              onChange={(event) => setGoalDraft(event.target.value)}
              placeholder="What are you trying to accomplish?"
            />
          </label>
          <button type="button" disabled={creating || !goalDraft.trim()} onClick={() => void onNewProject()}>
            Start project
          </button>
        </section>
      )}
      {error && <p>{error}</p>}
      {rows && rows.length === 0 && <p>No games are open.</p>}
      <ul>
        {rows?.map((row) => {
          const label = row.kind === "project-launch"
            ? projectLabel(row)
            : storyteller
              ? `${characterLabel(row.charKey)}'s game`
              : row.charKey === user
                ? "Your game"
                : `${characterLabel(row.charKey)}'s game`;
          const roleNote = storyteller ? " · Storyteller" : row.join.role === "observer" ? " · watching" : "";
          const kindNote = row.kind === "project-launch" ? ` · project · ${row.stage}` : "";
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
                  if (row.kind === "table-roll" && !row.deckRoomId) {
                    setError("This deck is missing a room id.");
                    return;
                  }
                  onOpen(projectHref(row, user, session));
                }}
              >
                <strong>{label}</strong>
                <span>
                  {row.kind === "table-roll" ? ` · ${row.subject.playerLabel}` : ""}
                  {row.status === "finished" ? " · finished" : ""}
                  {kindNote}
                  {roleNote}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
