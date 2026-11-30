import { useEffect, useMemo, useState } from "react";
import {
  emptyChronicleView,
  fetchChronicleSnapshot,
  type ChronicleSnapshot,
} from "./chronicleSnapshot";
import { identitySearch, isStoryteller, type CompanionUser } from "./identity";
import {
  fetchProjectSession,
  openRollProject,
  patchProjectSession,
  projectLabel,
  r20Complete,
  type LibrarySession,
  type ProjectDraft,
} from "./sessions";

type Props = {
  sessionId: string;
  role: string;
  token: string;
  user: CompanionUser;
  sessionCode: string | null;
  onOpen: (path: string) => void;
};

function skillOptions(snapshot: ChronicleSnapshot | null, charKey: string): string[] {
  const skills = snapshot?.pcs[charKey]?.skills;
  if (!skills) return [];
  return Object.keys(skills).sort((a, b) => a.localeCompare(b));
}

function advantageOptions(snapshot: ChronicleSnapshot | null, charKey: string): { value: string; label: string }[] {
  const rows = snapshot?.advantages[charKey] ?? [];
  return [
    { value: "", label: "— none —" },
    ...rows.map((row) => ({
      value: row.focus ? `${row.name}|${row.focus}` : row.name,
      label: row.label || row.name,
    })),
  ];
}

export function ProjectLaunchView(props: Props) {
  const { sessionId, role, token, user, sessionCode, onOpen } = props;
  const [row, setRow] = useState<LibrarySession | null>(null);
  const [snapshot, setSnapshot] = useState<ChronicleSnapshot | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const storyteller = role === "storyteller" || isStoryteller(user);

  useEffect(() => {
    let active = true;
    fetchProjectSession(sessionId, role, token)
      .then((session) => {
        if (active) setRow(session);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load project.");
      });
    return () => {
      active = false;
    };
  }, [sessionId, role, token]);

  useEffect(() => {
    if (!sessionCode) {
      setSnapshot(null);
      return;
    }
    let active = true;
    fetchChronicleSnapshot(sessionCode)
      .then((doc) => {
        if (active) setSnapshot(doc);
      })
      .catch(() => {
        if (active) setSnapshot(null);
      });
    return () => {
      active = false;
    };
  }, [sessionCode]);

  // Default start date from chronicle present day once (R20).
  useEffect(() => {
    if (!row || !storyteller || row.stage !== "goal") return;
    if (row.draft?.startDate) return;
    const present = snapshot?.presentDay;
    if (!present) return;
    setRow({
      ...row,
      draft: { ...row.draft!, startDate: { ...present } },
    });
  }, [row, snapshot, storyteller]);

  const draft = row?.draft;
  const locked = row?.stage !== "goal";
  const skills = useMemo(
    () => (row ? skillOptions(snapshot ?? null, row.charKey) : []),
    [snapshot, row],
  );
  const advantages = useMemo(
    () => (row ? advantageOptions(snapshot ?? null, row.charKey) : []),
    [snapshot, row],
  );
  const maxContributors = Math.max(1, snapshot?.sources?.length ?? 1);

  const saveDraft = async (patch: Partial<ProjectDraft>) => {
    if (!row || locked) return;
    setBusy(true);
    setError(null);
    try {
      const next = await patchProjectSession(sessionId, role, token, patch);
      setRow(next);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const onOpenRoll = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await openRollProject(sessionId, role, token);
      setRow(next);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not open the roll.");
    } finally {
      setBusy(false);
    }
  };

  if (!row) {
    return (
      <main className="companion-library">
        <button type="button" className="companion-back" onClick={() => onOpen(`/library${identitySearch(user, sessionCode)}`)}>
          Games
        </button>
        <h1>Project</h1>
        {error ? <p>{error}</p> : <p>Loading…</p>}
      </main>
    );
  }

  const emptySnap = snapshot === null || snapshot === undefined
    ? emptyChronicleView()
    : null;
  const presentDay = snapshot?.presentDay ?? emptySnap?.presentDay ?? null;

  return (
    <main className="companion-library companion-project">
      <button type="button" className="companion-back" onClick={() => onOpen(`/library${identitySearch(user, sessionCode)}`)}>
        Games
      </button>
      <h1>{projectLabel(row)}</h1>
      <p className="companion-muted">
        Stage: {row.stage}
        {snapshot === null && " · Chronicle snapshot empty (skill lists blank until Dashboard pushes)"}
        {snapshot && ` · Snapshot ${snapshot.source} · ${snapshot.updatedAt}`}
      </p>
      {error && <p>{error}</p>}

      {!storyteller && (
        <label className="companion-field">
          Goal
          <textarea
            value={draft?.goal ?? ""}
            disabled={locked || busy}
            rows={4}
            onChange={(event) => setRow({ ...row, draft: { ...(draft!), goal: event.target.value } })}
            onBlur={() => void saveDraft({ goal: draft?.goal ?? "" })}
          />
        </label>
      )}

      {storyteller && draft && (
        <form
          className="companion-project-form"
          onSubmit={(event) => {
            event.preventDefault();
            void saveDraft(draft);
          }}
        >
          <label className="companion-field">
            Goal
            <textarea
              value={draft.goal}
              disabled={locked || busy}
              rows={3}
              onChange={(event) => setRow({ ...row, draft: { ...draft, goal: event.target.value } })}
            />
          </label>
          <label className="companion-field">
            Title
            <input
              value={draft.title}
              disabled={locked || busy}
              onChange={(event) => setRow({ ...row, draft: { ...draft, title: event.target.value } })}
            />
          </label>
          <label className="companion-field">
            Increment
            <input
              value={draft.increment}
              disabled={locked || busy}
              onChange={(event) => setRow({ ...row, draft: { ...draft, increment: event.target.value } })}
            />
          </label>
          <label className="companion-field">
            Scope
            <input
              type="number"
              value={draft.scope ?? ""}
              disabled={locked || busy}
              onChange={(event) => {
                const value = event.target.value === "" ? null : Number(event.target.value);
                setRow({
                  ...row,
                  draft: {
                    ...draft,
                    scope: value,
                    ...(value !== null && draft.difficulty === null ? { difficulty: value + 2 } : {}),
                  },
                });
              }}
            />
          </label>
          <label className="companion-field">
            Start date
            <input
              type="date"
              disabled={locked || busy}
              value={
                draft.startDate
                  ? `${draft.startDate.year}-${String(draft.startDate.month).padStart(2, "0")}-${String(draft.startDate.day).padStart(2, "0")}`
                  : ""
              }
              onChange={(event) => {
                const raw = event.target.value;
                if (!raw) {
                  setRow({ ...row, draft: { ...draft, startDate: null } });
                  return;
                }
                const [year, month, day] = raw.split("-").map(Number);
                setRow({
                  ...row,
                  draft: { ...draft, startDate: { year: year!, month: month!, day: day! } },
                });
              }}
            />
            {presentDay && !draft.startDate && !locked && (
              <button
                type="button"
                onClick={() => setRow({ ...row, draft: { ...draft, startDate: { ...presentDay } } })}
              >
                Use present day ({presentDay.year}-{presentDay.month}-{presentDay.day})
              </button>
            )}
          </label>
          <label className="companion-field">
            Launch skill
            <select
              value={draft.launchSkill}
              disabled={locked || busy}
              onChange={(event) => setRow({ ...row, draft: { ...draft, launchSkill: event.target.value } })}
            >
              <option value="">—</option>
              {skills.map((skill) => (
                <option key={skill} value={skill}>{skill}</option>
              ))}
            </select>
          </label>
          <label className="companion-field">
            Launch advantage
            <select
              value={draft.launchAdvantage}
              disabled={locked || busy}
              onChange={(event) => setRow({ ...row, draft: { ...draft, launchAdvantage: event.target.value } })}
            >
              {advantages.map((option) => (
                <option key={option.value || "none"} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className="companion-field">
            Difficulty
            <input
              type="number"
              value={draft.difficulty ?? ""}
              disabled={locked || busy}
              onChange={(event) => setRow({
                ...row,
                draft: {
                  ...draft,
                  difficulty: event.target.value === "" ? null : Number(event.target.value),
                },
              })}
            />
          </label>
          <label className="companion-field">
            Contributors
            <input
              type="number"
              min={1}
              max={maxContributors}
              value={draft.contributors}
              disabled={locked || busy}
              onChange={(event) => setRow({
                ...row,
                draft: {
                  ...draft,
                  contributors: Math.min(
                    maxContributors,
                    Math.max(1, Number(event.target.value) || 1),
                  ),
                },
              })}
            />
            <span className="companion-muted">Max {maxContributors} from chronicle sources</span>
          </label>
          {!locked && (
            <div className="companion-actions">
              <button type="submit" disabled={busy}>Save fields</button>
              <button
                type="button"
                disabled={busy || !r20Complete(draft)}
                onClick={() => void onOpenRoll()}
              >
                Open Roll
              </button>
            </div>
          )}
          {locked && <p>Goal and title are locked. The player can roll when the dice screen lands (U9).</p>}
        </form>
      )}
    </main>
  );
}
