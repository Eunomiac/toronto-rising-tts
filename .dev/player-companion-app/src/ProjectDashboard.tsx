import {useCallback, useEffect, useMemo, useState} from "react";
import {
  characterLabel,
  CHARACTERS,
  identitySearch,
  isCharacterKey,
  isStoryteller,
  rememberIdentity,
  type CharacterKey,
  type CompanionUser,
} from "./identity";
import {
  approveComplete,
  createProject,
  deckHref,
  emptyProjectDraft,
  endDateFrom,
  fetchLibrary,
  hubHref,
  patchProject,
  projectAction,
  projectDashboardTitle,
  projectLabel,
  projectSection,
  roomNeedsPlayer,
  V5_SKILLS,
  type LibrarySession,
  type ProjectDraft,
} from "./sessions";
import {
  fetchChronicleSnapshot,
  type ChronicleSnapshot,
} from "./chronicleSnapshot";

const DIRTY_KEY = (user: string) => `tr-projects-baseline-${user}`;

const WATCH_COLORS: Record<string, string> = {
  Pink: "#e85d9a",
  Red: "#e23b3b",
  Blue: "#3b7de2",
  Green: "#3d9b5f",
  Purple: "#9b3de2",
  Orange: "#e28a3b",
  Yellow: "#dbc772",
  White: "#d8d8d8",
  Brown: "#8b5a2b",
  Teal: "#2bb5a0",
};

function watchColorFor(row: LibrarySession, index: number): string {
  const fromSubject = row.subject.color ? WATCH_COLORS[row.subject.color] : undefined;
  if (fromSubject) return fromSubject;
  const fallback = ["#3b7de2", "#8b5a2b", "#9b3de2", "#e28a3b", "#e23b3b"];
  return fallback[index % fallback.length]!;
}

function formatEndDate(row: LibrarySession): string | null {
  const end = endDateFrom(row.draft ?? emptyProjectDraft("", row.charKey));
  if (!end) return null;
  const months = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."];
  return `${months[end.month - 1] ?? end.month} ${end.day}, ${end.year}`;
}

function fingerprint(rows: LibrarySession[]): string {
  return rows
    .filter((row) => row.kind === "project-launch")
    .map((row) => `${row.id}:${row.stage}:${row.status}:${row.draft?.title ?? ""}:${row.draft?.goal ?? ""}`)
    .sort()
    .join("|");
}

function HoldButton({
  label,
  onComplete,
  disabled,
}: {
  label: string;
  onComplete: () => void;
  disabled?: boolean;
}) {
  const [holding, setHolding] = useState(false);
  useEffect(() => {
    if (!holding) return;
    const timer = window.setTimeout(() => {
      setHolding(false);
      onComplete();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [holding, onComplete]);
  return (
    <button
      type="button"
      className={`hold-btn${holding ? " holding" : ""}`}
      disabled={disabled}
      onPointerDown={() => setHolding(true)}
      onPointerUp={() => setHolding(false)}
      onPointerLeave={() => setHolding(false)}
    >
      {label}
    </button>
  );
}

type ModalMode = "draft" | "submitted" | "ready" | "stub-roll" | null;

export function ProjectDashboard({
  user,
  session,
  focusId,
  viewChar,
  stToken,
  onOpen,
  onMutated,
}: {
  user: CompanionUser;
  session: string | null;
  focusId: string | null;
  viewChar: CharacterKey | null;
  stToken: string | null;
  onOpen: (path: string) => void;
  onMutated: () => void;
}) {
  const storyteller = isStoryteller(user);
  const [boardChar, setBoardChar] = useState<CharacterKey>(
    viewChar && isCharacterKey(viewChar)
      ? viewChar
      : isCharacterKey(user)
        ? user
        : "aishe",
  );
  const [rows, setRows] = useState<LibrarySession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<ModalMode>(null);
  const [active, setActive] = useState<LibrarySession | null>(null);
  const [titlePrompt, setTitlePrompt] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [snapshot, setSnapshot] = useState<ChronicleSnapshot | null>(null);
  const [waitingDeckIds, setWaitingDeckIds] = useState<ReadonlySet<string>>(new Set());

  const listAs: CompanionUser = storyteller ? "storyteller" : user;

  const reload = useCallback(async () => {
    const list = await fetchLibrary(listAs);
    setRows(list);
    return list;
  }, [listAs]);

  useEffect(() => {
    let alive = true;
    reload()
      .then((list) => {
        if (!alive) return;
        if (focusId) {
          const hit = list.find((row) => row.id === focusId);
          if (hit?.kind === "project-launch") {
            setActive(hit);
            const section = projectSection(hit);
            setModal(section === "draft" ? "draft" : section === "submitted" ? "submitted" : section === "ready" ? "ready" : "draft");
            if (storyteller) setBoardChar(hit.charKey);
          }
        }
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : "Could not load.");
      });
    return () => {
      alive = false;
    };
  }, [reload, focusId, storyteller]);

  useEffect(() => {
    if (!session) {
      setSnapshot(null);
      return;
    }
    let alive = true;
    fetchChronicleSnapshot(session)
      .then((doc) => {
        if (alive) setSnapshot(doc);
      })
      .catch(() => {
        if (alive) setSnapshot(null);
      });
    return () => {
      alive = false;
    };
  }, [session]);

  const boardCharKey: CharacterKey = storyteller ? boardChar : (user as CharacterKey);

  const boardRows = useMemo(() => {
    if (!rows) return [];
    if (storyteller) {
      return rows.filter((row) => row.charKey === boardChar || row.kind === "table-roll");
    }
    return rows;
  }, [rows, storyteller, boardChar]);

  const projects = boardRows.filter(
    (row) => row.kind === "project-launch" && row.charKey === boardCharKey,
  );
  const drafts = projects.filter((row) => projectSection(row) === "draft");
  const submittedBand = projects.filter((row) => {
    const sec = projectSection(row);
    return sec === "submitted" || sec === "ready";
  });
  const inProgress = projects.filter((row) => {
    const stage = row.stage;
    return row.status === "open" && (stage === "storyteller-finish" || stage === "collected-pending");
  });
  const completed = projects.filter((row) => row.status === "finished");
  const abandoned = projects.filter((row) => projectSection(row) === "abandoned");
  const ownDecks = boardRows.filter(
    (row) => row.kind === "table-roll" && row.charKey === boardCharKey && row.status === "open",
  );
  const watching = boardRows.filter(
    (row) => row.kind === "table-roll" && row.charKey !== boardCharKey && row.status === "open",
  );

  useEffect(() => {
    let alive = true;
    const decks = boardRows.filter((row) => row.kind === "table-roll" && row.status === "open" && row.deckRoomId);
    if (decks.length === 0) {
      setWaitingDeckIds(new Set());
      return;
    }
    void Promise.all(
      decks.map(async (row) => {
        const waiting = row.deckRoomId ? await roomNeedsPlayer(row.deckRoomId) : false;
        return waiting ? row.id : null;
      }),
    ).then((ids) => {
      if (!alive) return;
      setWaitingDeckIds(new Set(ids.filter((id): id is string => Boolean(id))));
    });
    return () => {
      alive = false;
    };
  }, [boardRows]);

  const joinFor = (row: LibrarySession) => {
    if (storyteller) {
      return { role: "storyteller" as const, token: stToken || row.join.token };
    }
    return row.join;
  };

  const openProject = (row: LibrarySession) => {
    setActive(row);
    const sec = projectSection(row);
    setModal(
      sec === "abandoned" || row.status === "finished"
        ? "ready"
        : sec === "draft"
          ? "draft"
          : sec === "submitted"
            ? "submitted"
            : "ready",
    );
  };

  const onCreate = async () => {
    if (!isCharacterKey(user) || !newTitle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await createProject(user, newTitle.trim());
      setNewTitle("");
      setTitlePrompt(false);
      const list = await reload();
      localStorage.setItem(DIRTY_KEY(String(user)), fingerprint(list));
      onMutated();
      const hit = list.find((row) => row.id === created.id) ?? created;
      setActive(hit);
      setModal("draft");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not create.");
    } finally {
      setBusy(false);
    }
  };

  const header = projectDashboardTitle(boardCharKey);

  const switchCharacter = (next: string) => {
    if (!isCharacterKey(next)) return;
    rememberIdentity(next, session);
    onOpen(hubHref(next, session));
  };

  const showDraftSection = !storyteller || drafts.length > 0 || titlePrompt;
  const showSubmittedSection = submittedBand.length > 0 || ownDecks.length > 0;
  const showProgressSection = inProgress.length > 0;
  const showResolvedSection = completed.length > 0 || abandoned.length > 0;

  return (
    <main className={`companion-library project-dashboard${storyteller ? " has-st-strip" : ""}`}>
      {storyteller && (
        <div className="project-dashboard-st-strip" role="tablist" aria-label="Character boards">
          <button
            type="button"
            onClick={() => onOpen(`/chronicle${identitySearch(user, session)}`)}
          >
            Storyteller
          </button>
          {CHARACTERS.map((character) => (
            <button
              key={character.key}
              type="button"
              role="tab"
              aria-selected={boardChar === character.key}
              className={boardChar === character.key ? "active" : undefined}
              onClick={() => {
                setBoardChar(character.key);
                onOpen(hubHref(user, session, { char: character.key }));
              }}
            >
              {character.label}
            </button>
          ))}
        </div>
      )}

      <div className="project-dashboard-top-right">
        {watching.length > 0 && (
          <div className="project-dashboard-watch" aria-label="Watch live decks">
            <div className="project-dashboard-watch-stack">
              {watching.map((row, index) => (
                <button
                  key={row.id}
                  type="button"
                  className="project-dashboard-watch-token"
                  style={{ ["--watch-color" as string]: watchColorFor(row, index) }}
                  title={`${characterLabel(row.charKey)} · ${row.subject.playerLabel}`}
                  onClick={() => onOpen(deckHref(row, user, session))}
                >
                  <img src="/assets/icons/projects/watch-token-bg.svg" alt="" />
                  <span className="watch-token-border" aria-hidden="true" />
                  <img src="/assets/icons/projects/watch-token-fg.svg" alt="" />
                </button>
              ))}
            </div>
            <span className="project-dashboard-watch-label">Watch</span>
          </div>
        )}
        {!storyteller && isCharacterKey(user) && (
          <label className="project-dashboard-logged-in">
            <span>Logged in as</span>
            <select
              value={user}
              aria-label="Logged in as"
              onChange={(event) => switchCharacter(event.target.value)}
            >
              {CHARACTERS.map((character) => (
                <option key={character.key} value={character.key}>
                  {character.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="project-dashboard-header">
        <button
          type="button"
          className="project-dashboard-map-back"
          aria-label="Back to map"
          onClick={() => onOpen(`/${identitySearch(user, session)}`)}
        >
          <img src="/assets/icons/projects/map.svg" alt="" />
        </button>
        <h1>{header}</h1>
      </div>

      {error && <p className="project-dashboard-error">{error}</p>}

      {showDraftSection && (
        <section className="project-dashboard-section">
          <div className="project-dashboard-section-header">
            <h2>Draft Projects</h2>
          </div>
          <div className="project-dashboard-projects-container">
            {!storyteller && isCharacterKey(user) && !titlePrompt && (
              <button
                type="button"
                className="project-card card-type-new"
                disabled={busy}
                onClick={() => setTitlePrompt(true)}
              >
                <span className="project-card-top-banner" />
                <img src="/assets/icons/projects/project-new.svg" alt="" />
                <h3>NEW<br />PROJECT</h3>
              </button>
            )}
            {drafts.map((row) => (
              <ProjectCard
                key={row.id}
                cardType="draft"
                banner="DRAFT"
                icon="/assets/icons/projects/project-draft.svg"
                title={projectLabel(row)}
                onClick={() => openProject(row)}
              />
            ))}
          </div>
          {titlePrompt && (
            <label className="companion-field project-dashboard-title-prompt">
              Project title
              <input value={newTitle} onChange={(event) => setNewTitle(event.target.value)} autoFocus />
              <span className="companion-actions">
                <button type="button" disabled={busy || !newTitle.trim()} onClick={() => void onCreate()}>
                  Create
                </button>
                <button type="button" onClick={() => setTitlePrompt(false)}>Cancel</button>
              </span>
            </label>
          )}
        </section>
      )}

      {showSubmittedSection && (
        <section className="project-dashboard-section">
          <div className="project-dashboard-section-header">
            <h2>Submitted Projects</h2>
          </div>
          <div className="project-dashboard-projects-container">
            {submittedBand.map((row) => {
              const ready = projectSection(row) === "ready";
              const bonus = row.draft?.retryDifficultyBonus ?? 0;
              return (
                <ProjectCard
                  key={row.id}
                  cardType={ready ? "roll" : "submitted"}
                  banner={ready ? (bonus > 0 ? `READY! +${bonus}` : "READY!") : "SUBMITTED"}
                  icon={
                    ready
                      ? "/assets/icons/projects/project-roll.svg"
                      : "/assets/icons/projects/project-submitted.svg"
                  }
                  title={projectLabel(row)}
                  onClick={() => openProject(row)}
                />
              );
            })}
            {ownDecks.map((row) => {
              const waiting = waitingDeckIds.has(row.id);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={waiting ? "complications-waiting" : "complications"}
                  banner={waiting ? "READY!" : "WAIT FOR ST..."}
                  icon="/assets/icons/projects/project-complications.svg"
                  title={row.subject.playerLabel || "Complications"}
                  onClick={() => onOpen(deckHref(row, user, session))}
                />
              );
            })}
          </div>
        </section>
      )}

      {showProgressSection && (
        <section className="project-dashboard-section">
          <div className="project-dashboard-section-header">
            <h2>In Progress</h2>
          </div>
          <div className="project-dashboard-projects-container">
            {inProgress.map((row) => (
              <ProjectCard
                key={row.id}
                cardType="ongoing"
                banner=""
                icon="/assets/icons/projects/project-ongoing.svg"
                title={projectLabel(row)}
                progress={row.draft?.retryDifficultyBonus ?? 0}
                endDate={formatEndDate(row)}
                onClick={() => openProject(row)}
              />
            ))}
          </div>
        </section>
      )}

      {showResolvedSection && (
        <section className="project-dashboard-section project-dashboard-section-resolved">
          <div className="project-dashboard-section-header">
            <h2>Resolved</h2>
          </div>
          <div className="project-dashboard-projects-container">
            {completed.map((row) => (
              <ProjectCard
                key={row.id}
                cardType="complete"
                banner="COMPLETE"
                icon="/assets/icons/projects/project-complete.svg"
                title={projectLabel(row)}
                onClick={() => openProject(row)}
              />
            ))}
            {abandoned.map((row) => (
              <ProjectCard
                key={row.id}
                cardType="abandoned"
                banner="ABANDONED"
                icon="/assets/icons/projects/project-abandoned.svg"
                title={projectLabel(row)}
                onClick={() => openProject(row)}
              />
            ))}
          </div>
        </section>
      )}

      {active && modal && modal !== "stub-roll" && (
        <ProjectModal
          row={active}
          mode={modal}
          storyteller={storyteller}
          join={joinFor(active)}
          snapshot={snapshot}
          busy={busy}
          onClose={() => {
            setModal(null);
            setActive(null);
          }}
          onBusy={setBusy}
          onError={setError}
          onRefresh={async () => {
            const list = await reload();
            localStorage.setItem(DIRTY_KEY(String(user)), fingerprint(list));
            onMutated();
            const next = list.find((row) => row.id === active.id);
            if (next) setActive(next);
            else {
              setModal(null);
              setActive(null);
            }
            return next ?? null;
          }}
          onStubRoll={() => setModal("stub-roll")}
        />
      )}

      {modal === "stub-roll" && (
        <div className="project-modal-backdrop">
          <div className="project-modal">
            <h2>Launch roll</h2>
            <p>Dice roller coming next. Your project stays Ready to Launch.</p>
            <button type="button" onClick={() => setModal("ready")}>Back</button>
          </div>
        </div>
      )}
    </main>
  );
}

function ProjectCard({
  cardType,
  banner,
  icon,
  title,
  onClick,
  progress,
  endDate,
}: {
  cardType:
    | "draft"
    | "submitted"
    | "roll"
    | "complications"
    | "complications-waiting"
    | "ongoing"
    | "complete"
    | "abandoned";
  banner: string;
  icon: string;
  title: string;
  onClick: () => void;
  progress?: number;
  endDate?: string | null;
}) {
  const typeClass =
    cardType === "complications-waiting"
      ? "card-type-complications card-type-complications-waiting"
      : `card-type-${cardType}`;
  return (
    <button
      type="button"
      className={`project-card ${typeClass}`}
      style={
        cardType === "ongoing" && progress !== undefined
          ? { ["--progress" as string]: String(progress) }
          : undefined
      }
      onClick={onClick}
    >
      <span className="project-card-top-banner">{banner}</span>
      <img src={icon} alt="" />
      <h3>{title}</h3>
      {cardType === "ongoing" && endDate && (
        <span className="project-ongoing-end-date">{endDate}</span>
      )}
    </button>
  );
}

function ProjectModal({
  row,
  mode,
  storyteller,
  join,
  snapshot,
  busy,
  onClose,
  onBusy,
  onError,
  onRefresh,
  onStubRoll,
}: {
  row: LibrarySession;
  mode: "draft" | "submitted" | "ready";
  storyteller: boolean;
  join: {role: string; token: string;};
  snapshot: ChronicleSnapshot | null;
  busy: boolean;
  onClose: () => void;
  onBusy: (value: boolean) => void;
  onError: (value: string | null) => void;
  onRefresh: () => Promise<LibrarySession | null>;
  onStubRoll: () => void;
}) {
  const [draft, setDraft] = useState<ProjectDraft>(
    () => row.draft ?? emptyProjectDraft("", row.charKey),
  );
  useEffect(() => {
    setDraft(row.draft ?? emptyProjectDraft("", row.charKey));
  }, [row]);

  const skills = V5_SKILLS.map((skill) => {
    const value = snapshot?.pcs[row.charKey]?.skills?.[skill] ?? 0;
    return {skill, value};
  });
  const advantages = snapshot?.advantages[row.charKey] ?? [];
  const end = endDateFrom(draft);
  const lockedPlayer = mode !== "draft";
  const stEdit = storyteller && mode === "submitted";

  const run = async (fn: () => Promise<unknown>) => {
    onBusy(true);
    onError(null);
    try {
      await fn();
      await onRefresh();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not save.");
    } finally {
      onBusy(false);
    }
  };

  return (
    <div className="project-modal-backdrop">
      <div className="project-modal">
        <h2>{projectLabel(row)}</h2>
        {(mode === "draft" || (storyteller && mode === "submitted")) && (
          <>
            <label className="companion-field">
              Title
              <input
                value={draft.title}
                disabled={busy || (lockedPlayer && !stEdit)}
                onChange={(event) => setDraft({...draft, title: event.target.value})}
              />
            </label>
            {mode === "draft" && !storyteller && (
              <label className="companion-field">
                Notes
                <textarea
                  rows={4}
                  value={draft.notes}
                  disabled={busy}
                  onChange={(event) => setDraft({...draft, notes: event.target.value})}
                />
              </label>
            )}
            <label className="companion-field">
              Goal
              <textarea
                rows={2}
                className="goal-field"
                value={draft.goal}
                disabled={busy || (lockedPlayer && !stEdit)}
                onChange={(event) => setDraft({...draft, goal: event.target.value})}
              />
            </label>
          </>
        )}

        {mode === "draft" && !storyteller && (
          <div className="three-col">
            <label className="companion-field">
              Proposed stake
              <textarea rows={3} value={draft.proposedStake} disabled={busy} onChange={(event) => setDraft({...draft, proposedStake: event.target.value})} />
            </label>
            <label className="companion-field">
              Proposed traits
              <textarea rows={3} value={draft.proposedTraits} disabled={busy} onChange={(event) => setDraft({...draft, proposedTraits: event.target.value})} />
            </label>
            <label className="companion-field">
              Proposed rewards
              <textarea rows={3} value={draft.proposedRewards} disabled={busy} onChange={(event) => setDraft({...draft, proposedRewards: event.target.value})} />
            </label>
          </div>
        )}

        {(mode === "draft" && !storyteller) && (
          <label className="companion-field">
            Launch notes
            <textarea rows={3} value={draft.launchNotes} disabled={busy} onChange={(event) => setDraft({...draft, launchNotes: event.target.value})} />
          </label>
        )}

        {draft.reviewNotes && mode === "draft" && (
          <label className="companion-field">
            Storyteller review notes
            <textarea rows={3} value={draft.reviewNotes} readOnly />
          </label>
        )}

        {(mode === "submitted" || mode === "ready") && (
          <>
            {!storyteller && (
              <>
                <p><strong>Goal:</strong> {draft.goal}</p>
                <p className="companion-muted">{draft.launchNotes}</p>
              </>
            )}
            {storyteller && mode === "submitted" && (
              <>
                {draft.forReview && <p><strong>Player forReview:</strong> {draft.forReview}</p>}
                <p className="companion-muted">Proposed stake: {draft.proposedStake || "—"}</p>
                <p className="companion-muted">Proposed traits: {draft.proposedTraits || "—"}</p>
                <p className="companion-muted">Proposed rewards: {draft.proposedRewards || "—"}</p>
                <p className="companion-muted">Launch notes: {draft.launchNotes || "—"}</p>
              </>
            )}
          </>
        )}

        {stEdit && (
          <>
            <h3>Duration</h3>
            <label className="companion-field">
              Increment unit
              <select
                value={draft.incrementUnit}
                disabled={busy}
                onChange={(event) => setDraft({...draft, incrementUnit: event.target.value as ProjectDraft["incrementUnit"]})}
              >
                <option value="">—</option>
                {["days", "weeks", "fortnights", "months", "seasons", "years", "decades"].map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
            </label>
            <label className="companion-field">
              Increment number
              <input
                type="number"
                min={1}
                value={draft.incrementNum}
                disabled={busy}
                onChange={(event) => setDraft({...draft, incrementNum: Math.max(1, Number(event.target.value) || 1)})}
              />
            </label>
            <label className="companion-field">
              Start date
              <input
                type="date"
                disabled={busy}
                value={draft.startDate ? `${draft.startDate.year}-${String(draft.startDate.month).padStart(2, "0")}-${String(draft.startDate.day).padStart(2, "0")}` : ""}
                onChange={(event) => {
                  const raw = event.target.value;
                  if (!raw) {
                    setDraft({...draft, startDate: null});
                    return;
                  }
                  const [year, month, day] = raw.split("-").map(Number);
                  setDraft({...draft, startDate: {year: year!, month: month!, day: day!}});
                }}
              />
            </label>
            <label className="companion-field">
              Project die modifier
              <input
                type="number"
                value={draft.projectDieModifier}
                disabled={busy}
                onChange={(event) => setDraft({...draft, projectDieModifier: Number(event.target.value) || 0})}
              />
            </label>
            <p className="companion-muted">
              End date: {end ? `${end.year}-${end.month}-${end.day}` : "—"} (die {draft.projectDie} + modifier {draft.projectDieModifier})
            </p>
            <h3>Launch</h3>
            <label className="companion-field">
              Scope
              <input
                type="number"
                value={draft.scope ?? ""}
                disabled={busy}
                onChange={(event) => {
                  const scope = event.target.value === "" ? null : Number(event.target.value);
                  setDraft({
                    ...draft,
                    scope,
                    difficulty: scope === null ? draft.difficulty : scope + 2,
                  });
                }}
              />
            </label>
            <label className="companion-field">
              Difficulty
              <input
                type="number"
                value={draft.difficulty ?? ""}
                disabled={busy}
                onChange={(event) => setDraft({
                  ...draft,
                  difficulty: event.target.value === "" ? null : Number(event.target.value),
                })}
              />
            </label>
            <label className="companion-field">
              Launch skill
              <select
                value={draft.launchSkill}
                disabled={busy}
                onChange={(event) => setDraft({...draft, launchSkill: event.target.value})}
              >
                <option value="">—</option>
                {skills.map(({skill, value}) => (
                  <option key={skill} value={skill}>{skill} ({value})</option>
                ))}
              </select>
            </label>
            <label className="companion-field">
              <input
                type="checkbox"
                checked={draft.specialty}
                disabled={busy}
                onChange={(event) => setDraft({...draft, specialty: event.target.checked})}
              />
              {" "}Specialty (+1)
            </label>
            <label className="companion-field">
              Launch advantage
              <select
                value={draft.launchAdvantage}
                disabled={busy}
                onChange={(event) => setDraft({...draft, launchAdvantage: event.target.value})}
              >
                <option value="">—</option>
                {advantages.map((row) => {
                  const value = row.focus ? `${row.name}|${row.focus}` : row.name;
                  return <option key={value} value={value}>{row.label || row.name}</option>;
                })}
              </select>
            </label>
            <label className="companion-field">
              Launch modifier
              <input
                type="number"
                value={draft.launchModifier}
                disabled={busy}
                onChange={(event) => setDraft({...draft, launchModifier: Number(event.target.value) || 0})}
              />
            </label>
            <h3>Contributors</h3>
            <div className="pc-toggles">
              {CHARACTERS.map((character) => {
                const on = draft.pcContributors.includes(character.key);
                const owner = character.key === row.charKey;
                return (
                  <button
                    key={character.key}
                    type="button"
                    className={on ? "on" : undefined}
                    disabled={busy || owner}
                    onClick={() => {
                      if (owner) return;
                      setDraft({
                        ...draft,
                        pcContributors: on
                          ? draft.pcContributors.filter((key) => key !== character.key)
                          : [...draft.pcContributors, character.key],
                      });
                    }}
                  >
                    {character.label}
                  </button>
                );
              })}
            </div>
            <label className="companion-field">
              Other contributors
              <input
                value={draft.otherContributors.join(", ")}
                disabled={busy}
                onChange={(event) => setDraft({
                  ...draft,
                  otherContributors: event.target.value.split(",").map((part) => part.trim()).filter(Boolean),
                })}
              />
            </label>
            <p className="companion-muted">
              Total: {draft.pcContributors.length + draft.otherContributors.length}
            </p>
            <label className="companion-field">
              Rewards
              <textarea
                rows={3}
                value={draft.rewards}
                disabled={busy}
                onChange={(event) => setDraft({...draft, rewards: event.target.value})}
              />
            </label>
            <label className="companion-field">
              Review notes
              <textarea
                rows={3}
                value={draft.reviewNotes}
                disabled={busy}
                onChange={(event) => setDraft({...draft, reviewNotes: event.target.value})}
              />
            </label>
            <label className="companion-field">
              <input
                type="checkbox"
                checked={draft.isFinalDecision}
                disabled={busy}
                onChange={(event) => setDraft({...draft, isFinalDecision: event.target.checked})}
              />
              {" "}Final decision (no player Return)
            </label>
          </>
        )}

        {mode === "ready" && !storyteller && !draft.isFinalDecision && (
          <label className="companion-field">
            For review
            <textarea
              rows={3}
              value={draft.forReview}
              disabled={busy}
              onChange={(event) => setDraft({...draft, forReview: event.target.value})}
            />
          </label>
        )}

        {mode === "ready" && (
          <p className="companion-muted">
            Pool preview: skill + specialty {draft.specialty ? "+1" : ""} + advantage + modifier {draft.launchModifier}
            {" "}vs difficulty {(draft.difficulty ?? 0) + (draft.retryDifficultyBonus ?? 0)}
          </p>
        )}

        <div className="companion-actions">
          {mode === "draft" && !storyteller && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(async () => {
                  await patchProject(row.id, join.role, join.token, {
                    title: draft.title,
                    notes: draft.notes,
                    goal: draft.goal,
                    proposedStake: draft.proposedStake,
                    proposedTraits: draft.proposedTraits,
                    proposedRewards: draft.proposedRewards,
                    launchNotes: draft.launchNotes,
                  });
                  onClose();
                })}
              >
                Save
              </button>
              <button
                type="button"
                disabled={busy || !draft.goal.trim()}
                onClick={() => void run(async () => {
                  await patchProject(row.id, join.role, join.token, {
                    title: draft.title,
                    notes: draft.notes,
                    goal: draft.goal,
                    proposedStake: draft.proposedStake,
                    proposedTraits: draft.proposedTraits,
                    proposedRewards: draft.proposedRewards,
                    launchNotes: draft.launchNotes,
                  });
                  await projectAction(row.id, join.role, join.token, "submit");
                  onClose();
                })}
              >
                Submit
              </button>
              <HoldButton
                label="Delete"
                disabled={busy}
                onComplete={() => void run(async () => {
                  await projectAction(row.id, join.role, join.token, "delete");
                  onClose();
                })}
              />
            </>
          )}
          {mode === "submitted" && !storyteller && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(async () => {
                await projectAction(row.id, join.role, join.token, "withdraw");
                onClose();
              })}
            >
              Withdraw
            </button>
          )}
          {stEdit && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(async () => {
                  await patchProject(row.id, join.role, join.token, draft as unknown as Record<string, unknown>);
                })}
              >
                Save
              </button>
              <button
                type="button"
                disabled={busy || !approveComplete(draft)}
                onClick={() => void run(async () => {
                  await patchProject(row.id, join.role, join.token, draft as unknown as Record<string, unknown>);
                  await projectAction(row.id, join.role, join.token, "approve");
                  onClose();
                })}
              >
                Approve
              </button>
              <button
                type="button"
                disabled={busy || !draft.reviewNotes.trim()}
                onClick={() => void run(async () => {
                  await patchProject(row.id, join.role, join.token, {reviewNotes: draft.reviewNotes});
                  await projectAction(row.id, join.role, join.token, "return");
                  onClose();
                })}
              >
                Return
              </button>
            </>
          )}
          {mode === "ready" && !storyteller && (
            <>
              <button type="button" disabled={busy} onClick={onStubRoll}>Launch</button>
              <button
                type="button"
                disabled={busy || draft.isFinalDecision || !draft.forReview.trim()}
                onClick={() => void run(async () => {
                  await patchProject(row.id, join.role, join.token, {forReview: draft.forReview});
                  await projectAction(row.id, join.role, join.token, "return");
                  onClose();
                })}
              >
                Return
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(async () => {
                  await projectAction(row.id, join.role, join.token, "withdraw");
                  onClose();
                })}
              >
                Withdraw
              </button>
              <HoldButton
                label="Abandon"
                disabled={busy}
                onComplete={() => void run(async () => {
                  await projectAction(row.id, join.role, join.token, "abandon");
                  onClose();
                })}
              />
            </>
          )}
          {mode === "ready" && storyteller && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(async () => {
                await projectAction(row.id, join.role, join.token, "withdraw");
                onClose();
              })}
            >
              Withdraw
            </button>
          )}
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function readProjectDirty(user: CompanionUser, rows: LibrarySession[]): boolean {
  const fp = fingerprint(rows);
  if (!fp) return false;
  const baseline = localStorage.getItem(DIRTY_KEY(String(user)));
  return baseline !== fp;
}

export {hubHref};
