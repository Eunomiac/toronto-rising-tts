import {useCallback, useEffect, useMemo, useState} from "react";
import {
  characterLabel,
  characterSeatHex,
  CHARACTERS,
  CHARACTER_SEAT_COLOR,
  identitySearch,
  isCharacterKey,
  isStoryteller,
  rememberIdentity,
  SEAT_COLOR_HEX,
  ST_STRIP_CHARACTERS,
  STORYTELLER_KEY,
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

function formatSkillLabel(skill: string): string {
  return skill
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

function formatProposedTraits(
  skill: string,
  skillValue: number,
  advantageValue: string,
  advantageLabel: string,
): string {
  const parts: string[] = [];
  if (advantageValue) {
    parts.push(advantageLabel || advantageValue.split("|")[0] || advantageValue);
  }
  if (skill) {
    parts.push(`${formatSkillLabel(skill)} (${skillValue})`);
  }
  return parts.join(" + ");
}

function parseProposedTraits(
  text: string,
  skills: readonly { skill: string; value: number; label: string }[],
  advantages: readonly { name: string; focus: string; label: string; free: number }[],
): { skill: string; advantage: string } {
  const trimmed = text.trim();
  if (!trimmed) return { skill: "", advantage: "" };
  let skill = "";
  let advantage = "";
  for (const entry of skills) {
    if (
      trimmed.toLowerCase().includes(entry.skill.toLowerCase())
      || trimmed.toLowerCase().includes(entry.label.toLowerCase())
    ) {
      skill = entry.skill;
      break;
    }
  }
  for (const entry of advantages) {
    const value = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
    if (
      trimmed.toLowerCase().includes(entry.label.toLowerCase())
      || trimmed.toLowerCase().includes(entry.name.toLowerCase())
    ) {
      advantage = value;
      break;
    }
  }
  return { skill, advantage };
}

function watchColorFor(row: LibrarySession, index: number): string {
  const fromSubject = row.subject.color ? SEAT_COLOR_HEX[row.subject.color] : undefined;
  if (fromSubject) return fromSubject;
  const fallback = ["#3b7de2", "#8b5a2b", "#9b3de2", "#e28a3b", "#e23b3b"];
  return fallback[index % fallback.length]!;
}

type BoardTarget = CharacterKey | typeof STORYTELLER_KEY;

/** Lower number = earlier on the Storyteller overview board. */
function storytellerActionRank(row: LibrarySession): number {
  if (row.kind !== "project-launch") return 90;
  if (row.status === "abandoned" || row.stage === "abandoned") return 80;
  if (row.status === "finished") return 70;
  const stage = row.stage;
  if (stage === "submitted") return 0;
  if (stage === "storyteller-finish" || stage === "collected-pending") return 10;
  if (stage === "ready" || stage === "roll" || stage === "outcome") return 20;
  if (stage === "draft" || stage === "goal") return 30;
  return 40;
}

function cardPropsForProject(row: LibrarySession): {
  cardType:
    | "draft"
    | "submitted"
    | "roll"
    | "ongoing"
    | "complete"
    | "abandoned";
  banner: string;
  icon: string;
} {
  if (row.status === "finished") {
    return {
      cardType: "complete",
      banner: "COMPLETE",
      icon: "/assets/icons/projects/project-complete.svg",
    };
  }
  const sec = projectSection(row);
  if (sec === "abandoned" || row.status === "abandoned") {
    return {
      cardType: "abandoned",
      banner: "ABANDONED",
      icon: "/assets/icons/projects/project-abandoned.svg",
    };
  }
  if (sec === "draft") {
    return {
      cardType: "draft",
      banner: "DRAFT",
      icon: "/assets/icons/projects/project-draft.svg",
    };
  }
  if (sec === "submitted") {
    return {
      cardType: "submitted",
      banner: "SUBMITTED",
      icon: "/assets/icons/projects/project-submitted.svg",
    };
  }
  if (sec === "ready") {
    const bonus = row.draft?.retryDifficultyBonus ?? 0;
    return {
      cardType: "roll",
      banner: bonus > 0 ? `READY! +${bonus}` : "READY!",
      icon: "/assets/icons/projects/project-roll.svg",
    };
  }
  if (row.status === "open" && (row.stage === "storyteller-finish" || row.stage === "collected-pending")) {
    return {
      cardType: "ongoing",
      banner: "",
      icon: "/assets/icons/projects/project-ongoing.svg",
    };
  }
  return {
    cardType: "draft",
    banner: "DRAFT",
    icon: "/assets/icons/projects/project-draft.svg",
  };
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
      className={`project-modal__btn project-modal__btn--danger hold-btn${holding ? " holding" : ""}`}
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
  viewChar: CompanionUser | null;
  stToken: string | null;
  onOpen: (path: string) => void;
  onMutated: () => void;
}) {
  const storyteller = isStoryteller(user);
  const [boardChar, setBoardChar] = useState<BoardTarget>(() => {
    if (viewChar && isCharacterKey(viewChar)) return viewChar;
    if (viewChar === STORYTELLER_KEY && storyteller) return STORYTELLER_KEY;
    if (storyteller) return STORYTELLER_KEY;
    if (isCharacterKey(user)) return user;
    return "aishe";
  });
  const overview = storyteller && boardChar === STORYTELLER_KEY;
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
    if (!storyteller) return;
    if (viewChar === STORYTELLER_KEY) setBoardChar(STORYTELLER_KEY);
    else if (viewChar && isCharacterKey(viewChar)) setBoardChar(viewChar);
  }, [storyteller, viewChar]);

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
            if (storyteller && isCharacterKey(hit.charKey)) setBoardChar(hit.charKey);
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

  const boardCharKey: CharacterKey | null = overview
    ? null
    : storyteller
      ? (boardChar as CharacterKey)
      : (user as CharacterKey);

  const boardRows = useMemo(() => {
    if (!rows) return [];
    if (storyteller && !overview) {
      return rows.filter((row) => row.charKey === boardChar || row.kind === "table-roll");
    }
    return rows;
  }, [rows, storyteller, overview, boardChar]);

  const projects = boardRows.filter((row) => {
    if (row.kind !== "project-launch") return false;
    if (overview) return true;
    return boardCharKey != null && row.charKey === boardCharKey;
  });

  const overviewProjects = useMemo(() => {
    if (!overview) return [];
    return [...projects].sort((a, b) => {
      const rank = storytellerActionRank(a) - storytellerActionRank(b);
      if (rank !== 0) return rank;
      return projectLabel(a).localeCompare(projectLabel(b));
    });
  }, [overview, projects]);

  const drafts = projects.filter((row) => projectSection(row) === "draft");
  const submittedBand = projects.filter((row) => {
    if (row.status === "finished" || row.status === "abandoned") return false;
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
    (row) =>
      row.kind === "table-roll" &&
      boardCharKey != null &&
      row.charKey === boardCharKey &&
      row.status === "open",
  );
  const watching = boardRows.filter(
    (row) =>
      row.kind === "table-roll" &&
      row.status === "open" &&
      (overview || (boardCharKey != null && row.charKey !== boardCharKey)),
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

  const header = overview
    ? "All Projects"
    : projectDashboardTitle(boardCharKey as CharacterKey);

  const switchCharacter = (next: string) => {
    if (!isCharacterKey(next)) return;
    rememberIdentity(next, session);
    onOpen(hubHref(next, session));
  };

  const showDraftSection = !overview && (!storyteller || drafts.length > 0);
  const showSubmittedSection = !overview && (submittedBand.length > 0 || ownDecks.length > 0);
  const showProgressSection = !overview && inProgress.length > 0;
  const showResolvedSection = !overview && (completed.length > 0 || abandoned.length > 0);

  return (
    <main
      className={`companion-library project-dashboard${storyteller ? " has-st-strip" : ""}${
        overview ? " project-dashboard--overview" : ""
      }`}
    >
      {storyteller && (
        <div className="project-dashboard-st-strip" role="tablist" aria-label="Character boards">
          <button
            type="button"
            role="tab"
            aria-selected={overview}
            className={overview ? "active" : undefined}
            style={{ ["--strip-color" as string]: SEAT_COLOR_HEX.Black }}
            onClick={() => {
              setBoardChar(STORYTELLER_KEY);
              onOpen(hubHref(user, session, { char: STORYTELLER_KEY }));
            }}
          >
            Storyteller
          </button>
          {ST_STRIP_CHARACTERS.map((character) => {
            const active = boardChar === character.key;
            return (
              <button
                key={character.key}
                type="button"
                role="tab"
                aria-selected={active}
                className={active ? "active" : undefined}
                style={{ ["--strip-color" as string]: characterSeatHex(character.key) }}
                data-seat-color={CHARACTER_SEAT_COLOR[character.key]}
                onClick={() => {
                  setBoardChar(character.key);
                  onOpen(hubHref(user, session, { char: character.key }));
                }}
              >
                {character.label}
              </button>
            );
          })}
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

      {overview && (
        <section className="project-dashboard-section project-dashboard-section-overview">
          <div className="project-dashboard-projects-container project-dashboard-projects-container--overview">
            {overviewProjects.map((row) => {
              const props = cardPropsForProject(row);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={props.cardType}
                  banner={props.banner}
                  icon={props.icon}
                  title={projectLabel(row)}
                  progress={
                    props.cardType === "ongoing" ? row.draft?.retryDifficultyBonus ?? 0 : undefined
                  }
                  endDate={props.cardType === "ongoing" ? formatEndDate(row) : null}
                  ownerColor={characterSeatHex(row.charKey)}
                  onClick={() => openProject(row)}
                />
              );
            })}
            {overviewProjects.length === 0 && (
              <p className="companion-muted">No projects yet.</p>
            )}
          </div>
        </section>
      )}

      {showDraftSection && (
        <section className="project-dashboard-section">
          <div className="project-dashboard-section-header">
            <h2>Draft Projects</h2>
          </div>
          <div className="project-dashboard-projects-container">
            {!storyteller && isCharacterKey(user) && (
              <button
                type="button"
                className="project-card card-type-new"
                disabled={busy}
                onClick={() => {
                  setNewTitle("");
                  setTitlePrompt(true);
                }}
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
        </section>
      )}

      {titlePrompt && (
        <div className="project-modal-backdrop" role="presentation">
          <div
            className="project-modal project-modal--prompt"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-title"
          >
            <header className="project-modal__header project-modal__header--solo">
              <h2 id="new-project-title">New Project</h2>
            </header>
            <div className="project-modal__body">
              <label className="project-modal__field project-modal__field--inline">
                <span>Title:</span>
                <input
                  value={newTitle}
                  aria-label="Project title"
                  onChange={(event) => setNewTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && newTitle.trim() && !busy) void onCreate();
                  }}
                  autoFocus
                />
              </label>
            </div>
            <footer className="project-modal__actions project-modal__actions--pair">
              <button
                type="button"
                className="project-modal__btn project-modal__btn--gold"
                disabled={busy || !newTitle.trim()}
                onClick={() => void onCreate()}
              >
                Begin
              </button>
              <button
                type="button"
                className="project-modal__btn project-modal__btn--gold"
                disabled={busy}
                onClick={() => {
                  setTitlePrompt(false);
                  setNewTitle("");
                }}
              >
                Cancel
              </button>
            </footer>
          </div>
        </div>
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
        <div className="project-modal-backdrop" role="presentation">
          <div
            className="project-modal project-modal--compact"
            role="dialog"
            aria-modal="true"
          >
            <header className="project-modal__header">
              <span className="project-modal__stage project-modal__stage--ready">Launch</span>
              <h2>Dice roller</h2>
              <button
                type="button"
                className="project-modal__close"
                aria-label="Close"
                onClick={() => setModal("ready")}
              >
                ×
              </button>
            </header>
            <div className="project-modal__body">
              <p className="project-modal__hint">
                Dice roller coming next. Your project stays Ready to Launch.
              </p>
            </div>
            <footer className="project-modal__actions">
              <button
                type="button"
                className="project-modal__btn project-modal__btn--ghost"
                onClick={() => setModal("ready")}
              >
                Back
              </button>
            </footer>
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
  ownerColor,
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
  ownerColor?: string;
}) {
  const typeClass =
    cardType === "complications-waiting"
      ? "card-type-complications card-type-complications-waiting"
      : `card-type-${cardType}`;
  const style: Record<string, string> = {};
  if (cardType === "ongoing" && progress !== undefined) {
    style["--progress"] = String(progress);
  }
  if (ownerColor) {
    style["--owner-color"] = ownerColor;
  }
  return (
    <button
      type="button"
      className={`project-card ${typeClass}${ownerColor ? " project-card--owner-tint" : ""}`}
      style={Object.keys(style).length > 0 ? style : undefined}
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
  const [editingTitle, setEditingTitle] = useState(false);
  const lockedPlayer = mode !== "draft";
  const stEdit = storyteller && mode === "submitted";
  const canEditTitle = (mode === "draft" && !storyteller) || stEdit;
  const roomy = mode === "draft" || stEdit;

  useEffect(() => {
    const next = row.draft ?? emptyProjectDraft("", row.charKey);
    // ST submitted form: default Start to the chronicle present-day clock when unset.
    if (stEdit && !next.startDate && snapshot?.presentDay) {
      const day = snapshot.presentDay;
      setDraft({
        ...next,
        startDate: { year: day.year, month: day.month, day: day.day },
      });
    } else {
      setDraft(next);
    }
    setEditingTitle(false);
  }, [row, stEdit, snapshot?.presentDay?.year, snapshot?.presentDay?.month, snapshot?.presentDay?.day]);

  // If the chronicle snapshot arrives after the modal is already open, fill Start then.
  useEffect(() => {
    if (!stEdit || !snapshot?.presentDay) return;
    const day = snapshot.presentDay;
    setDraft((current) => {
      if (current.startDate) return current;
      return {
        ...current,
        startDate: { year: day.year, month: day.month, day: day.day },
      };
    });
  }, [stEdit, snapshot?.presentDay?.year, snapshot?.presentDay?.month, snapshot?.presentDay?.day]);

  const pcSkills = snapshot?.pcs?.[row.charKey]?.skills;
  const skills = V5_SKILLS.map((skill) => {
    const value = pcSkills?.[skill] ?? 0;
    return { skill, value, label: formatSkillLabel(skill) };
  });
  const advantages = snapshot?.advantages?.[row.charKey] ?? [];
  const hasChronicleLists = Boolean(snapshot && (pcSkills || advantages.length > 0 || snapshot.presentDay));
  const end = endDateFrom(draft);

  const proposedTraitParts = parseProposedTraits(draft.proposedTraits, skills, advantages);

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

  const stageLabel =
    mode === "draft" ? "Draft" : mode === "submitted" ? "Submitted" : "Ready to Launch";
  const titleText = draft.title.trim() || projectLabel(row);

  return (
    <div className="project-modal-backdrop" role="presentation">
      <div
        className={[
          "project-modal",
          stEdit ? "project-modal--storyteller" : "",
          roomy ? "project-modal--roomy" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
      >
        <header className="project-modal__header">
          <span className={`project-modal__stage project-modal__stage--${mode}`}>{stageLabel}</span>
          {canEditTitle && editingTitle ? (
            <input
              id="project-modal-title"
              className="project-modal__title-input"
              value={draft.title}
              aria-label="Project title"
              disabled={busy}
              autoFocus
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              onBlur={() => setEditingTitle(false)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === "Escape") {
                  event.preventDefault();
                  setEditingTitle(false);
                }
              }}
            />
          ) : (
            <h2
              id="project-modal-title"
              className={canEditTitle ? "project-modal__title-editable" : undefined}
              title={canEditTitle ? "Click to edit title" : undefined}
              onClick={() => {
                if (canEditTitle && !busy) setEditingTitle(true);
              }}
            >
              {titleText}
            </h2>
          )}
          <button type="button" className="project-modal__close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="project-modal__body">
          {stEdit && (
            <section className="project-modal__section">
              <label className="project-modal__field project-modal__field--goal project-modal__field--inline">
                <span>Goal</span>
                <input
                  type="text"
                  value={draft.goal}
                  disabled={busy}
                  placeholder="Final goal of this project"
                  onChange={(event) => setDraft({ ...draft, goal: event.target.value })}
                />
              </label>
              {!hasChronicleLists && (
                <p className="project-modal__hint">
                  Chronicle stats are not loaded yet. On local Vite an offline fixture fills present day,
                  skills, and advantages until the Storyteller Dashboard pushes a live snapshot.
                </p>
              )}
            </section>
          )}

          {mode === "draft" && !storyteller && (
            <>
              <section className="project-modal__section">
                <label className="project-modal__field project-modal__field--notes">
                  <span>Private notes</span>
                  <textarea
                    rows={6}
                    value={draft.notes}
                    disabled={busy}
                    placeholder="Private notes for yourself — the Storyteller never sees these"
                    onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                  />
                </label>
              </section>
              <section className="project-modal__section">
                <label
                  className={`project-modal__field project-modal__field--goal${
                    draft.goal.trim() ? "" : " project-modal__field--required"
                  }`}
                >
                  <span>Goal</span>
                  <input
                    type="text"
                    value={draft.goal}
                    disabled={busy}
                    placeholder="What is the final goal of this project? (required to submit)"
                    onChange={(event) => setDraft({ ...draft, goal: event.target.value })}
                  />
                </label>
              </section>
              <section className="project-modal__section">
                <div className="project-modal__row project-modal__row--3">
                  <label className="project-modal__field">
                    <span>Proposed Stake</span>
                    <textarea
                      rows={4}
                      value={draft.proposedStake}
                      disabled={busy}
                      placeholder="How do you plan to meet any required stake?"
                      onChange={(event) => setDraft({ ...draft, proposedStake: event.target.value })}
                    />
                  </label>
                  <div className="project-modal__field project-modal__field--traits">
                    <span>Proposed Traits</span>
                    <select
                      aria-label="Proposed Advantage"
                      value={proposedTraitParts.advantage}
                      disabled={busy}
                      onChange={(event) => {
                        const advantage = event.target.value;
                        const adv = advantages.find((entry) => {
                          const value = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
                          return value === advantage;
                        });
                        const skillEntry = skills.find((entry) => entry.skill === proposedTraitParts.skill);
                        setDraft({
                          ...draft,
                          proposedTraits: formatProposedTraits(
                            proposedTraitParts.skill,
                            skillEntry?.value ?? 0,
                            advantage,
                            adv ? `${adv.label || adv.name}${adv.free ? ` (${adv.free})` : ""}` : "",
                          ),
                        });
                      }}
                    >
                      <option value="">Advantage —</option>
                      {advantages.map((entry) => {
                        const value = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
                        return (
                          <option key={value} value={value}>
                            {entry.label || entry.name} ({entry.free})
                          </option>
                        );
                      })}
                    </select>
                    <select
                      aria-label="Proposed Skill"
                      value={proposedTraitParts.skill}
                      disabled={busy}
                      onChange={(event) => {
                        const skill = event.target.value;
                        const skillEntry = skills.find((entry) => entry.skill === skill);
                        const adv = advantages.find((entry) => {
                          const value = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
                          return value === proposedTraitParts.advantage;
                        });
                        setDraft({
                          ...draft,
                          proposedTraits: formatProposedTraits(
                            skill,
                            skillEntry?.value ?? 0,
                            proposedTraitParts.advantage,
                            adv ? `${adv.label || adv.name}${adv.free ? ` (${adv.free})` : ""}` : "",
                          ),
                        });
                      }}
                    >
                      <option value="">Skill —</option>
                      {skills.map(({ skill, value, label }) => (
                        <option key={skill} value={skill}>
                          {label} ({value})
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="project-modal__field">
                    <span>Proposed Rewards</span>
                    <textarea
                      rows={4}
                      value={draft.proposedRewards}
                      disabled={busy}
                      placeholder="Ideas for mechanical rewards if this succeeds"
                      onChange={(event) => setDraft({ ...draft, proposedRewards: event.target.value })}
                    />
                  </label>
                </div>
                <label className="project-modal__field project-modal__field--notes">
                  <span>Launch notes</span>
                  <textarea
                    rows={5}
                    value={draft.launchNotes}
                    disabled={busy}
                    placeholder="Memoriam, site/district aspects, special powers, and who else might contribute (advisory only)"
                    onChange={(event) => setDraft({ ...draft, launchNotes: event.target.value })}
                  />
                </label>
              </section>
              {draft.reviewNotes && (
                <section className="project-modal__section project-modal__callout">
                  <h3 className="project-modal__section-title">Storyteller review</h3>
                  <p>{draft.reviewNotes}</p>
                </section>
              )}
            </>
          )}

          {(mode === "submitted" || mode === "ready") && !stEdit && (
            <section className="project-modal__section">
              {!storyteller && (
                <>
                  <div className="project-modal__plain">
                    <span>Goal</span>
                    <p className="project-modal__goal-text">{draft.goal || "—"}</p>
                  </div>
                  {(draft.proposedStake || draft.proposedTraits || draft.proposedRewards) && (
                    <div className="project-modal__proposals-plain">
                      <div>
                        <span>Proposed Stake</span>
                        <p>{draft.proposedStake || "—"}</p>
                      </div>
                      <div>
                        <span>Proposed Traits</span>
                        <p>{draft.proposedTraits || "—"}</p>
                      </div>
                      <div>
                        <span>Proposed Rewards</span>
                        <p>{draft.proposedRewards || "—"}</p>
                      </div>
                    </div>
                  )}
                  {draft.launchNotes && (
                    <div className="project-modal__plain">
                      <span>Launch notes</span>
                      <p>{draft.launchNotes}</p>
                    </div>
                  )}
                </>
              )}
              {storyteller && mode === "ready" && (
                <ReadySummary draft={draft} end={end} />
              )}
            </section>
          )}

          {stEdit && (
            <>
              <section className="project-modal__section">
                {draft.forReview && (
                  <div className="project-modal__plain">
                    <span>For review</span>
                    <p>{draft.forReview}</p>
                  </div>
                )}
                <div className="project-modal__proposals-plain">
                  <div>
                    <span>Proposed Stake</span>
                    <p>{draft.proposedStake || "—"}</p>
                  </div>
                  <div>
                    <span>Proposed Traits</span>
                    <p>{draft.proposedTraits || "—"}</p>
                  </div>
                  <div>
                    <span>Proposed Rewards</span>
                    <p>{draft.proposedRewards || "—"}</p>
                  </div>
                </div>
                {draft.launchNotes && (
                  <div className="project-modal__plain">
                    <span>Launch notes</span>
                    <p>{draft.launchNotes}</p>
                  </div>
                )}
              </section>

              <section className="project-modal__section">
                <h3 className="project-modal__section-title">Duration</h3>
                <div className="project-modal__row project-modal__row--duration">
                  <label className="project-modal__field project-modal__field--shrink">
                    <span>Unit</span>
                    <select
                      value={draft.incrementUnit}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          incrementUnit: event.target.value as ProjectDraft["incrementUnit"],
                        })
                      }
                    >
                      <option value="">—</option>
                      {["days", "weeks", "fortnights", "months", "seasons", "years", "decades"].map(
                        (unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label className="project-modal__field project-modal__field--num">
                    <span>× Num</span>
                    <input
                      type="number"
                      min={1}
                      value={draft.incrementNum}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          incrementNum: Math.max(1, Number(event.target.value) || 1),
                        })
                      }
                    />
                  </label>
                  <label className="project-modal__field project-modal__field--shrink">
                    <span>Start</span>
                    <input
                      type="date"
                      disabled={busy}
                      value={
                        draft.startDate
                          ? `${draft.startDate.year}-${String(draft.startDate.month).padStart(2, "0")}-${String(draft.startDate.day).padStart(2, "0")}`
                          : ""
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        if (!raw) {
                          setDraft({ ...draft, startDate: null });
                          return;
                        }
                        const [year, month, day] = raw.split("-").map(Number);
                        setDraft({
                          ...draft,
                          startDate: { year: year!, month: month!, day: day! },
                        });
                      }}
                    />
                  </label>
                  <div className="project-modal__plain project-modal__plain--compact">
                    <span>End</span>
                    <p>
                      {end
                        ? `${end.year}-${String(end.month).padStart(2, "0")}-${String(end.day).padStart(2, "0")}`
                        : "—"}
                    </p>
                  </div>
                  <div className="project-modal__plain project-modal__plain--compact">
                    <span>Die</span>
                    <p>
                      {draft.projectDie}
                      {draft.projectDieModifier
                        ? ` ${draft.projectDieModifier >= 0 ? "+" : ""}${draft.projectDieModifier}`
                        : ""}
                    </p>
                  </div>
                  <label className="project-modal__field project-modal__field--num">
                    <span>Die mod</span>
                    <input
                      type="number"
                      value={draft.projectDieModifier}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          projectDieModifier: Number(event.target.value) || 0,
                        })
                      }
                    />
                  </label>
                </div>
              </section>

              <section className="project-modal__section">
                <h3 className="project-modal__section-title">Launch</h3>
                <div className="project-modal__row project-modal__row--launch">
                  <label className="project-modal__field project-modal__field--num">
                    <span>Scope</span>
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
                  <label className="project-modal__field project-modal__field--num">
                    <span>Difficulty</span>
                    <input
                      type="number"
                      value={draft.difficulty ?? ""}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          difficulty: event.target.value === "" ? null : Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="project-modal__field project-modal__field--shrink">
                    <span>Skill</span>
                    <select
                      value={draft.launchSkill}
                      disabled={busy}
                      onChange={(event) => setDraft({ ...draft, launchSkill: event.target.value })}
                    >
                      <option value="">—</option>
                      {skills.map(({ skill, value, label }) => (
                        <option key={skill} value={skill}>
                          {label} ({value})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="project-modal__check">
                    <input
                      type="checkbox"
                      checked={draft.specialty}
                      disabled={busy}
                      onChange={(event) => setDraft({ ...draft, specialty: event.target.checked })}
                    />
                    <span>Specialty +1</span>
                  </label>
                  <label className="project-modal__field">
                    <span>Advantage</span>
                    <select
                      value={draft.launchAdvantage}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft({ ...draft, launchAdvantage: event.target.value })
                      }
                    >
                      <option value="">—</option>
                      {advantages.map((entry) => {
                        const value = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
                        return (
                          <option key={value} value={value}>
                            {entry.label || entry.name} ({entry.free})
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <label className="project-modal__field project-modal__field--num">
                    <span>Modifier</span>
                    <input
                      type="number"
                      value={draft.launchModifier}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          launchModifier: Number(event.target.value) || 0,
                        })
                      }
                    />
                  </label>
                </div>
              </section>

              <section className="project-modal__section">
                <h3 className="project-modal__section-title">
                  Contributors
                  <em>
                    {draft.pcContributors.length + draft.otherContributors.length}
                  </em>
                </h3>
                <div className="project-modal__contributors-row">
                  <div className="project-modal__pc-toggles">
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
                  <input
                    className="project-modal__other-contributors"
                    value={draft.otherContributors.join(", ")}
                    disabled={busy}
                    aria-label="Other contributors"
                    placeholder="Other Contributors, comma-delimited"
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        otherContributors: event.target.value
                          .split(",")
                          .map((part) => part.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </div>
              </section>

              <section className="project-modal__section">
                <div className="project-modal__row project-modal__row--2">
                  <label className="project-modal__field">
                    <span>Rewards</span>
                    <textarea
                      rows={2}
                      value={draft.rewards}
                      disabled={busy}
                      onChange={(event) => setDraft({ ...draft, rewards: event.target.value })}
                    />
                  </label>
                  <label className="project-modal__field">
                    <span>Review notes</span>
                    <textarea
                      rows={2}
                      value={draft.reviewNotes}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft({ ...draft, reviewNotes: event.target.value })
                      }
                    />
                  </label>
                </div>
                <label className="project-modal__check">
                  <input
                    type="checkbox"
                    checked={draft.isFinalDecision}
                    disabled={busy}
                    onChange={(event) =>
                      setDraft({ ...draft, isFinalDecision: event.target.checked })
                    }
                  />
                  <span>Final decision (no player Return)</span>
                </label>
              </section>
            </>
          )}

          {mode === "ready" && !storyteller && (
            <section className="project-modal__section">
              <ReadySummary draft={draft} end={end} />
              {!draft.isFinalDecision && (
                <label className="project-modal__field">
                  <span>For review</span>
                  <textarea
                    rows={2}
                    value={draft.forReview}
                    disabled={busy}
                    onChange={(event) => setDraft({ ...draft, forReview: event.target.value })}
                  />
                </label>
              )}
              <p className="project-modal__hint">
                Pool: {draft.launchSkill || "skill"}
                {draft.specialty ? " + specialty" : ""}
                {draft.launchAdvantage ? ` + ${draft.launchAdvantage.split("|")[0]}` : ""}
                {draft.launchModifier ? ` ${draft.launchModifier >= 0 ? "+" : ""}${draft.launchModifier}` : ""}
                {" "}vs difficulty{" "}
                {(draft.difficulty ?? 0) + (draft.retryDifficultyBonus ?? 0)}
              </p>
            </section>
          )}
        </div>

        <footer className="project-modal__actions">
          {mode === "draft" && !storyteller && (
            <>
              <button
                type="button"
                className="project-modal__btn project-modal__btn--primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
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
                  })
                }
              >
                Save
              </button>
              <button
                type="button"
                className="project-modal__btn project-modal__btn--accent"
                disabled={busy || !draft.goal.trim()}
                onClick={() =>
                  void run(async () => {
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
                  })
                }
              >
                Submit
              </button>
              <HoldButton
                label="Delete"
                disabled={busy}
                onComplete={() =>
                  void run(async () => {
                    await projectAction(row.id, join.role, join.token, "delete");
                    onClose();
                  })
                }
              />
            </>
          )}
          {mode === "submitted" && !storyteller && (
            <button
              type="button"
              className="project-modal__btn"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await projectAction(row.id, join.role, join.token, "withdraw");
                  onClose();
                })
              }
            >
              Withdraw
            </button>
          )}
          {stEdit && (
            <>
              <button
                type="button"
                className="project-modal__btn"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await patchProject(
                      row.id,
                      join.role,
                      join.token,
                      draft as unknown as Record<string, unknown>,
                    );
                  })
                }
              >
                Save
              </button>
              <button
                type="button"
                className="project-modal__btn project-modal__btn--accent"
                disabled={busy || !approveComplete(draft)}
                onClick={() =>
                  void run(async () => {
                    await patchProject(
                      row.id,
                      join.role,
                      join.token,
                      draft as unknown as Record<string, unknown>,
                    );
                    await projectAction(row.id, join.role, join.token, "approve");
                    onClose();
                  })
                }
              >
                Approve
              </button>
              <button
                type="button"
                className="project-modal__btn"
                disabled={busy || !draft.reviewNotes.trim()}
                onClick={() =>
                  void run(async () => {
                    await patchProject(row.id, join.role, join.token, {
                      reviewNotes: draft.reviewNotes,
                    });
                    await projectAction(row.id, join.role, join.token, "return");
                    onClose();
                  })
                }
              >
                Return
              </button>
            </>
          )}
          {mode === "ready" && !storyteller && (
            <>
              <button
                type="button"
                className="project-modal__btn project-modal__btn--accent"
                disabled={busy}
                onClick={onStubRoll}
              >
                Launch
              </button>
              <button
                type="button"
                className="project-modal__btn"
                disabled={busy || draft.isFinalDecision || !draft.forReview.trim()}
                onClick={() =>
                  void run(async () => {
                    await patchProject(row.id, join.role, join.token, {
                      forReview: draft.forReview,
                    });
                    await projectAction(row.id, join.role, join.token, "return");
                    onClose();
                  })
                }
              >
                Return
              </button>
              <button
                type="button"
                className="project-modal__btn"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await projectAction(row.id, join.role, join.token, "withdraw");
                    onClose();
                  })
                }
              >
                Withdraw
              </button>
              <HoldButton
                label="Abandon"
                disabled={busy}
                onComplete={() =>
                  void run(async () => {
                    await projectAction(row.id, join.role, join.token, "abandon");
                    onClose();
                  })
                }
              />
            </>
          )}
          {mode === "ready" && storyteller && (
            <button
              type="button"
              className="project-modal__btn"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await projectAction(row.id, join.role, join.token, "withdraw");
                  onClose();
                })
              }
            >
              Withdraw
            </button>
          )}
          {mode !== "draft" && (
            <button type="button" className="project-modal__btn project-modal__btn--ghost" onClick={onClose}>
              Cancel
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function ReadySummary({
  draft,
  end,
}: {
  draft: ProjectDraft;
  end: ReturnType<typeof endDateFrom>;
}) {
  return (
    <div className="project-modal__summary-grid">
      <div className="project-modal__plain">
        <span>Goal</span>
        <p className="project-modal__goal-text">{draft.goal || "—"}</p>
      </div>
      <div className="project-modal__proposals-plain project-modal__proposals-plain--summary">
        <div>
          <span>Duration</span>
          <p>
            {draft.incrementNum} {draft.incrementUnit || "—"}
          </p>
        </div>
        <div>
          <span>Start → End</span>
          <p>
            {draft.startDate
              ? `${draft.startDate.year}-${draft.startDate.month}-${draft.startDate.day}`
              : "—"}
            {" → "}
            {end ? `${end.year}-${end.month}-${end.day}` : "—"}
          </p>
        </div>
        <div>
          <span>Scope / Diff</span>
          <p>
            {draft.scope ?? "—"} / {draft.difficulty ?? "—"}
          </p>
        </div>
        <div>
          <span>Pool</span>
          <p>
            {draft.launchSkill || "—"}
            {draft.specialty ? " +spec" : ""}
            {draft.launchAdvantage ? ` + ${draft.launchAdvantage.split("|")[0]}` : ""}
            {draft.launchModifier
              ? ` ${draft.launchModifier >= 0 ? "+" : ""}${draft.launchModifier}`
              : ""}
          </p>
        </div>
      </div>
      {draft.rewards && (
        <div className="project-modal__plain">
          <span>Rewards</span>
          <p>{draft.rewards}</p>
        </div>
      )}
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
