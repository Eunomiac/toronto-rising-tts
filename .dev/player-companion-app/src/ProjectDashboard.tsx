import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from "react";
import {
  characterLabel,
  characterSeatHex,
  CHARACTERS,
  CHARACTER_SEAT_COLOR,
  DEFAULT_SESSION_CODE,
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
  isProjectContributor,
  patchProject,
  projectAction,
  projectDashboardTitle,
  projectLabel,
  projectSection,
  requiredStake,
  roomNeedsPlayer,
  seedDebugProjects,
  sourcePaid,
  stakeNeedsAttention,
  stakeRequirementsMet,
  sumStake,
  V5_SKILLS,
  type LibrarySession,
  type ProjectDraft,
  type ProjectStakeRow,
} from "./sessions";
import {
  fetchChronicleSnapshot,
  type ChronicleAdvantage,
  type ChronicleSnapshot,
} from "./chronicleSnapshot";
import { LaunchRollOverlay } from "./LaunchRollOverlay";
import type { LaunchRollOutcome } from "./launchRoll";

const DIRTY_KEY = (user: string) => `tr-projects-baseline-${user}`;

function formatSkillLabel(skill: string): string {
  return skill
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

const SHORT_MONTHS = [
  "Jan.",
  "Feb.",
  "Mar.",
  "Apr.",
  "May",
  "Jun.",
  "Jul.",
  "Aug.",
  "Sep.",
  "Oct.",
  "Nov.",
  "Dec.",
] as const;

function formatShortDate(
  day: { year: number; month: number; day: number } | null | undefined,
): string {
  if (!day) return "—";
  const month = SHORT_MONTHS[Math.max(0, Math.min(11, day.month - 1))] ?? "—";
  return `${month} ${day.day}, ${day.year}`;
}

function formatIncrementLabel(num: number, unit: string): string {
  if (!unit) return "—";
  const n = Math.max(1, num || 1);
  const singular = unit.replace(/s$/i, "");
  const word =
    n === 1
      ? singular
      : singular.endsWith("y") && !/[aeiou]y$/i.test(singular)
        ? `${singular.slice(0, -1)}ies`
        : `${singular}s`;
  const titled = word.replace(/^./, (char) => char.toUpperCase());
  return `${n} ${titled}`;
}

function formatDots(value: number): string {
  const n = Math.max(0, Math.floor(value));
  return n > 0 ? "•".repeat(n) : "○";
}

function titleCaseWords(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[\s_|-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

/** Local text/qty buffers so ST NPC stake typing is not remounted by each PATCH. */
function OtherContributorStakeRow({
  contributor,
  customLabel,
  qty,
  paid,
  busy,
  onCommit,
}: {
  contributor: string;
  customLabel: string;
  qty: number;
  paid: boolean;
  busy: boolean;
  onCommit: (contributor: string, customLabel: string, qty: number) => void;
}) {
  const [label, setLabel] = useState(customLabel);
  const [localQty, setLocalQty] = useState(qty);
  useEffect(() => {
    setLabel(customLabel);
  }, [customLabel]);
  useEffect(() => {
    setLocalQty(qty);
  }, [qty]);

  return (
    <div className="project-stake-row project-stake-row--other">
      <span className="project-stake-row__who">{contributor}</span>
      <input
        type="text"
        placeholder="Advantage / note"
        disabled={busy}
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        onBlur={() => {
          if (label !== customLabel) onCommit(contributor, label, Math.max(1, localQty || 1));
        }}
      />
      <SignedIntInput
        value={localQty}
        disabled={busy}
        onChange={(next) => {
          const safe = Math.max(0, next);
          setLocalQty(safe);
          onCommit(contributor, label, safe);
        }}
      />
      <span className="project-stake-row__paid">{paid ? "Paid" : "Needs 1+"}</span>
    </div>
  );
}

/** Controlled integer field that allows typing `-` / incomplete negatives. */
function SignedIntInput({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(String(value));

  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);

  const commit = (raw: string) => {
    if (raw.trim() === "" || raw === "-" || raw === "+") {
      onChange(0);
      setText("0");
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      setText(String(value));
      return;
    }
    const next = Math.trunc(n);
    onChange(next);
    setText(String(next));
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      disabled={disabled}
      value={focused ? text : String(value)}
      onFocus={() => {
        setFocused(true);
        setText(String(value));
      }}
      onBlur={() => {
        setFocused(false);
        commit(text);
      }}
      onChange={(event) => {
        const raw = event.target.value.trim();
        if (raw !== "" && raw !== "-" && raw !== "+" && !/^-?\d+$/.test(raw)) return;
        setText(raw);
        if (raw !== "" && raw !== "-" && raw !== "+") {
          const n = Number(raw);
          if (Number.isFinite(n)) onChange(Math.trunc(n));
        }
      }}
    />
  );
}

/** Projects the Storyteller can still act on (not draft / complete / abandoned). */
function storytellerCanAct(row: LibrarySession): boolean {
  if (row.kind !== "project-launch") return false;
  if (row.status === "finished" || row.status === "abandoned") return false;
  const sec = projectSection(row);
  if (sec === "draft" || sec === "abandoned") return false;
  return true;
}

function watchColorFor(row: LibrarySession, index: number): string {
  const fromSubject = row.subject.color ? SEAT_COLOR_HEX[row.subject.color] : undefined;
  if (fromSubject) return fromSubject;
  const fallback = ["#3b7de2", "#8b5a2b", "#9b3de2", "#e28a3b", "#e23b3b"];
  return fallback[index % fallback.length]!;
}

type BoardTarget = CharacterKey | typeof STORYTELLER_KEY;

/**
 * Lower number = earlier on the Storyteller overview board.
 * For Complications, ST-needed decks (`WAIT FOR ST…`) sort before player-turn decks (`READY!`).
 */
function storytellerActionRank(
  row: LibrarySession,
  waitingDeckIds?: ReadonlySet<string>,
): number {
  if (row.status === "abandoned" || row.stage === "abandoned") return 80;
  if (row.status === "finished") return 70;
  const stage = row.stage;
  const isComplications =
    Boolean(row.deckRoomId) &&
    (row.kind === "table-roll" || stage === "complications");
  if (isComplications) {
    const playerTurn = waitingDeckIds?.has(row.id) === true;
    return playerTurn ? 7 : 5;
  }
  if (row.kind !== "project-launch") return 90;
  if (stage === "for-review") return 0;
  if (stage === "submitted") return 1;
  if (stage === "stake" || stage === "storyteller-finish") return 8;
  if (stage === "ongoing" || stage === "collected-pending") return 10;
  if (stage === "ready" || stage === "roll" || stage === "outcome") return 20;
  if (stage === "returned") return 25;
  if (stage === "draft" || stage === "goal") return 30;
  return 40;
}

function cardPropsForProject(
  row: LibrarySession,
  viewer: CompanionUser,
  waitingDeckIds?: ReadonlySet<string>,
): {
  cardType:
    | "draft"
    | "submitted"
    | "roll"
    | "stake"
    | "ongoing"
    | "complications"
    | "complications-waiting"
    | "complete"
    | "abandoned";
  banner: string;
  icon: string;
  attention: boolean;
} {
  if (row.status === "finished") {
    return {
      cardType: "complete",
      banner: "COMPLETE",
      icon: "/assets/icons/projects/project-complete.svg",
      attention: false,
    };
  }
  const sec = projectSection(row);
  if (sec === "abandoned" || row.status === "abandoned") {
    return {
      cardType: "abandoned",
      banner: "ABANDONED",
      icon: "/assets/icons/projects/project-abandoned.svg",
      attention: false,
    };
  }
  const storyteller = isStoryteller(viewer);
  if (sec === "draft") {
    const returned = row.stage === "returned";
    return {
      cardType: "draft",
      banner: returned ? "RETURNED" : "DRAFT",
      icon: "/assets/icons/projects/project-draft.svg",
      // RETURNED is the player's turn — Storyteller is waiting.
      attention: returned && !storyteller,
    };
  }
  if (sec === "submitted") {
    const review = row.stage === "for-review";
    return {
      cardType: "submitted",
      banner: review ? "REVIEW" : "SUBMITTED",
      icon: "/assets/icons/projects/project-submitted.svg",
      // Submitted + For Review both need Storyteller Approve / Return / Save.
      attention: storyteller,
    };
  }
  if (sec === "ready") {
    const bonus = row.draft?.retryDifficultyBonus ?? 0;
    return {
      cardType: "roll",
      banner: bonus > 0 ? `READY! +${bonus}` : "READY!",
      icon: "/assets/icons/projects/project-roll.svg",
      // Ready / Launch is the player's turn — not Storyteller-actionable.
      attention: !storyteller,
    };
  }
  if (row.status === "open" && (row.stage === "stake" || row.stage === "storyteller-finish")) {
    return {
      cardType: "stake",
      banner: "STAKE",
      icon: "/assets/icons/projects/project-draft.svg",
      attention: stakeNeedsAttention(row, viewer),
    };
  }
  if (row.status === "open" && (row.stage === "ongoing" || row.stage === "collected-pending")) {
    return {
      cardType: "ongoing",
      banner: "",
      icon: "/assets/icons/projects/project-ongoing.svg",
      attention: false,
    };
  }
  if (row.status === "open" && row.stage === "complications" && row.deckRoomId) {
    const playerTurn = waitingDeckIds?.has(row.id) === true;
    return {
      cardType: playerTurn ? "complications-waiting" : "complications",
      banner: playerTurn ? "READY!" : "WAIT FOR ST...",
      icon: "/assets/icons/projects/project-complications.svg",
      // Player-turn decks glow for the player; ST-needed decks glow for the Storyteller.
      attention: playerTurn ? !storyteller : storyteller,
    };
  }
  return {
    cardType: "draft",
    banner: "DRAFT",
    icon: "/assets/icons/projects/project-draft.svg",
    attention: false,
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
  const [nudge, setNudge] = useState(false);
  const completedRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!holding) return;
    completedRef.current = false;
    const timer = window.setTimeout(() => {
      completedRef.current = true;
      setHolding(false);
      setNudge(false);
      onComplete();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [holding, onComplete]);

  const releaseEarly = () => {
    if (!holding || completedRef.current) {
      setHolding(false);
      return;
    }
    setHolding(false);
    setNudge(false);
    // Restart the nudge animation even if it was already playing.
    window.requestAnimationFrame(() => setNudge(true));
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={[
        "project-modal__btn project-modal__btn--danger hold-btn",
        holding ? "holding" : "",
        nudge ? "nudge" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled) return;
        const width = buttonRef.current?.offsetWidth;
        if (width) {
          buttonRef.current?.style.setProperty("--hold-btn-width", `${width}px`);
        }
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setNudge(false);
        setHolding(true);
      }}
      onPointerUp={releaseEarly}
      onPointerCancel={releaseEarly}
      onPointerLeave={releaseEarly}
    >
      <span className="hold-btn__label">{label}</span>
      <span
        className="hold-btn__fill"
        aria-hidden="true"
        onAnimationEnd={(event) => {
          if (event.animationName.includes("hold-nudge")) setNudge(false);
        }}
      >
        <span className="hold-btn__fill-text">{label}</span>
      </span>
    </button>
  );
}

type ModalMode = "draft" | "submitted" | "ready" | "launch-roll" | "stake" | "ongoing" | null;

function advantageOptionValue(entry: { name: string; focus: string }, coterie = false): string {
  const base = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
  return coterie ? `coterie|${base}` : base;
}

function parseAdvantageOptionValue(value: string): {
  source: "pc" | "coterie";
  name: string;
  focus: string;
} {
  if (value.startsWith("coterie|")) {
    const rest = value.slice("coterie|".length);
    const [name = "", focus = ""] = rest.split("|");
    return { source: "coterie", name, focus };
  }
  const [name = "", focus = ""] = value.split("|");
  return { source: "pc", name, focus };
}

/** True when the Advantage select shows a real option (not a stale / unmatched draft string). */
function launchAdvantageSelected(
  value: string,
  pcAdvantages: readonly ChronicleAdvantage[],
  coterieAdvantages: readonly ChronicleAdvantage[],
): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (pcAdvantages.length === 0 && coterieAdvantages.length === 0) {
    // No chronicle list yet — string non-empty is enough (approveComplete still gates).
    return true;
  }
  for (const entry of pcAdvantages) {
    if (advantageOptionValue(entry, false) === trimmed) return true;
  }
  for (const entry of coterieAdvantages) {
    if (advantageOptionValue(entry, true) === trimmed) return true;
  }
  return false;
}

function AdvantageSelectOptions({
  pcAdvantages,
  coterieAdvantages,
}: {
  pcAdvantages: readonly ChronicleAdvantage[];
  coterieAdvantages: readonly ChronicleAdvantage[];
}) {
  return (
    <>
      <option value="">—</option>
      {pcAdvantages.map((entry) => {
        const value = advantageOptionValue(entry, false);
        return (
          <option key={`pc:${value}`} value={value}>
            {entry.label || entry.name} ({entry.free})
          </option>
        );
      })}
      {coterieAdvantages.length > 0 ? (
        <option value="" disabled>
          — — — — —
        </option>
      ) : null}
      {coterieAdvantages.map((entry) => {
        const value = advantageOptionValue(entry, true);
        return (
          <option key={`cot:${value}`} value={value}>
            Coterie: {entry.label || entry.name} ({entry.free})
          </option>
        );
      })}
    </>
  );
}

export function ProjectDashboard({
  user,
  focusId,
  viewChar,
  stToken,
  onOpen,
  onMutated,
}: {
  user: CompanionUser;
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
            if (
              (hit.stage === "outcome" || hit.stage === "roll") &&
              hit.draft?.launchOutcome
            ) {
              setModal("launch-roll");
            } else {
              const section = projectSection(hit);
              setModal(
                section === "draft"
                  ? "draft"
                  : section === "submitted"
                    ? "submitted"
                    : section === "ready"
                      ? "ready"
                      : "draft",
              );
            }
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
    let alive = true;
    fetchChronicleSnapshot(DEFAULT_SESSION_CODE)
      .then((doc) => {
        if (alive) setSnapshot(doc);
      })
      .catch(() => {
        if (alive) setSnapshot(null);
      });
    return () => {
      alive = false;
    };
  }, []);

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
    if (boardCharKey == null) return false;
    if (row.charKey === boardCharKey) return true;
    // Stake / ongoing: also show on each contributor's board.
    return isProjectContributor(row.draft, boardCharKey);
  });

  const overviewProjects = useMemo(() => {
    if (!overview) return [];
    return projects
      .filter(storytellerCanAct)
      .sort((a, b) => {
        const rank =
          storytellerActionRank(a, waitingDeckIds) - storytellerActionRank(b, waitingDeckIds);
        if (rank !== 0) return rank;
        return projectLabel(a).localeCompare(projectLabel(b));
      });
  }, [overview, projects, waitingDeckIds]);

  const sortForStorytellerAction = (list: LibrarySession[]) => {
    if (!storyteller) return list;
    return [...list].sort((a, b) => {
      const rank =
        storytellerActionRank(a, waitingDeckIds) - storytellerActionRank(b, waitingDeckIds);
      if (rank !== 0) return rank;
      return projectLabel(a).localeCompare(projectLabel(b));
    });
  };

  const drafts = projects.filter((row) => projectSection(row) === "draft");
  const submittedBand = sortForStorytellerAction(
    projects.filter((row) => {
      if (row.status === "finished" || row.status === "abandoned") return false;
      const sec = projectSection(row);
      return sec === "submitted" || sec === "ready";
    }),
  );
  const inProgress = sortForStorytellerAction(
    projects.filter((row) => {
      const stage = row.stage;
      return (
        row.status === "open" &&
        (stage === "stake" ||
          stage === "ongoing" ||
          stage === "storyteller-finish" ||
          stage === "collected-pending")
      );
    }),
  );
  const completed = projects.filter((row) => row.status === "finished");
  const abandoned = projects.filter((row) => projectSection(row) === "abandoned");
  const isOpenDeckRow = (row: LibrarySession) =>
    row.status === "open" &&
    Boolean(row.deckRoomId) &&
    (row.kind === "table-roll" || row.stage === "complications");

  const sortDecksForStoryteller = sortForStorytellerAction;

  const ownDecks = sortDecksForStoryteller(
    boardRows.filter(
      (row) =>
        isOpenDeckRow(row) &&
        boardCharKey != null &&
        row.charKey === boardCharKey,
    ),
  );
  const watching = sortDecksForStoryteller(
    boardRows.filter(
      (row) =>
        isOpenDeckRow(row) &&
        (overview || (boardCharKey != null && row.charKey !== boardCharKey)),
    ),
  );

  useEffect(() => {
    let alive = true;
    const decks = boardRows.filter((row) => isOpenDeckRow(row));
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
    if (row.stage === "stake" || row.stage === "storyteller-finish") {
      setModal("stake");
      return;
    }
    if (row.stage === "ongoing") {
      setModal("ongoing");
      return;
    }
    // Pending Launch decision after a roll — reopen the settled theater.
    if (
      (row.stage === "outcome" || row.stage === "roll") &&
      row.draft?.launchOutcome
    ) {
      setModal("launch-roll");
      return;
    }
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

  const onLoadDebugProjects = async () => {
    if (!storyteller || busy) return;
    const confirmed = window.confirm(
      "Replace ALL projects for every character with the debug fixture library?",
    );
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    setModal(null);
    setActive(null);
    try {
      const authToken =
        stToken
        || rows?.find((row) => row.kind === "project-launch" && row.join.role === "storyteller")?.join.token
        || rows?.[0]?.join.token
        || "debug-seed";
      const seeded = await seedDebugProjects(authToken);
      const list = await reload();
      localStorage.setItem(DIRTY_KEY(String(user)), fingerprint(list));
      onMutated();
      const charParam =
        overview || boardChar === STORYTELLER_KEY
          ? STORYTELLER_KEY
          : isCharacterKey(boardChar)
            ? boardChar
            : STORYTELLER_KEY;
      onOpen(
        hubHref(user, {
          char: charParam,
          role: "storyteller",
          token: seeded.stToken,
        }),
      );
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not load debug projects.");
    } finally {
      setBusy(false);
    }
  };

  const header = overview
    ? "All Projects"
    : projectDashboardTitle(boardCharKey as CharacterKey);

  const switchCharacter = (next: string) => {
    if (!isCharacterKey(next)) return;
    rememberIdentity(next);
    onOpen(hubHref(next));
  };

  // Storyteller only sees actionable work — never drafts, completed, or abandoned piles.
  const showDraftSection = !overview && !storyteller;
  const showSubmittedSection = !overview && (submittedBand.length > 0 || (!storyteller && ownDecks.length > 0));
  const showProgressSection = !overview && inProgress.length > 0;
  const showResolvedSection = !overview && !storyteller && (completed.length > 0 || abandoned.length > 0);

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
            className={overview ? "active active--st" : undefined}
            style={{ ["--strip-color" as string]: "#ffffff" }}
            onClick={() => {
              setBoardChar(STORYTELLER_KEY);
              onOpen(hubHref(user, { char: STORYTELLER_KEY }));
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
                  onOpen(hubHref(user, { char: character.key }));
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
                  onClick={() => onOpen(deckHref(row, user))}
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
          onClick={() => onOpen(`/${identitySearch(user)}`)}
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
              const props = cardPropsForProject(row, user, waitingDeckIds);
              const openDeck =
                row.stage === "complications" && row.deckRoomId
                  ? () => onOpen(deckHref(row, user))
                  : () => openProject(row);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={props.cardType}
                  banner={props.banner}
                  icon={props.icon}
                  attention={props.attention}
                  title={projectLabel(row)}
                  progress={
                    props.cardType === "ongoing" ? row.draft?.retryDifficultyBonus ?? 0 : undefined
                  }
                  endDate={props.cardType === "ongoing" ? formatEndDate(row) : null}
                  ownerColor={characterSeatHex(row.charKey)}
                  onClick={openDeck}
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
            {drafts.map((row) => {
              const props = cardPropsForProject(row, user);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={props.cardType}
                  banner={props.banner}
                  icon={props.icon}
                  attention={props.attention}
                  title={projectLabel(row)}
                  ownerColor={characterSeatHex(row.charKey)}
                  onClick={() => openProject(row)}
                />
              );
            })}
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
              <button
                type="button"
                className="project-modal__close"
                aria-label="Close"
                onClick={() => {
                  setTitlePrompt(false);
                  setNewTitle("");
                }}
              >
                ×
              </button>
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
              const props = cardPropsForProject(row, user);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={props.cardType}
                  banner={props.banner}
                  icon={props.icon}
                  attention={props.attention}
                  title={projectLabel(row)}
                  ownerColor={characterSeatHex(row.charKey)}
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
                  attention={waiting ? !storyteller : storyteller}
                  title={
                    row.kind === "project-launch"
                      ? projectLabel(row)
                      : row.subject.playerLabel || "Complications"
                  }
                  ownerColor={characterSeatHex(row.charKey)}
                  onClick={() => onOpen(deckHref(row, user))}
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
            {inProgress.map((row) => {
              const props = cardPropsForProject(row, user);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={props.cardType}
                  banner={props.banner}
                  icon={props.icon}
                  attention={props.attention}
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

      {storyteller ? (
        <button
          type="button"
          className="project-dashboard__debug-seed"
          disabled={busy}
          onClick={() => void onLoadDebugProjects()}
        >
          Load debug projects
        </button>
      ) : null}

      {active && modal && modal !== "launch-roll" && modal !== "stake" && modal !== "ongoing" && (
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
          onLaunchRoll={() => setModal("launch-roll")}
        />
      )}

      {active && modal === "stake" && (
        <ProjectStakeModal
          row={active}
          user={user}
          storyteller={storyteller}
          join={joinFor(active)}
          snapshot={snapshot}
          busy={busy}
          onBusy={setBusy}
          onError={setError}
          onClose={() => {
            setModal(null);
            setActive(null);
          }}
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
        />
      )}

      {active && modal === "ongoing" && (
        <div className="project-modal-backdrop" role="presentation">
          <div
            className="project-modal project-modal--compact"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ongoing-project-title"
          >
            <header className="project-modal__header">
              <h2 id="ongoing-project-title">{projectLabel(active)}</h2>
              <button
                type="button"
                className="project-modal__close"
                aria-label="Close"
                onClick={() => {
                  setModal(null);
                  setActive(null);
                }}
              >
                ×
              </button>
            </header>
            <div className="project-modal__body">
              <p className="project-modal__plain">
                This project is ongoing. End date: {formatEndDate(active) || "—"}.
              </p>
            </div>
          </div>
        </div>
      )}

      {active && modal === "launch-roll" && (
        <ProjectLaunchRoll
          key={active.id}
          row={active}
          snapshot={snapshot}
          user={user}
          join={joinFor(active)}
          busy={busy}
          onBusy={setBusy}
          onError={setError}
          onClose={() => setModal("ready")}
          onDismiss={() => {
            setModal(null);
            setActive(null);
          }}
          onRefresh={async () => {
            const list = await reload();
            localStorage.setItem(DIRTY_KEY(String(user)), fingerprint(list));
            onMutated();
            const next = list.find((entry) => entry.id === active.id);
            if (next) setActive(next);
            else {
              setModal(null);
              setActive(null);
            }
            return next ?? null;
          }}
          onOpenDeck={(href) => onOpen(href)}
        />
      )}
    </main>
  );
}

function ProjectStakeModal({
  row,
  user,
  storyteller,
  join,
  snapshot,
  busy,
  onBusy,
  onError,
  onClose,
  onRefresh,
}: {
  row: LibrarySession;
  user: CompanionUser;
  storyteller: boolean;
  join: { role: string; token: string };
  snapshot: ChronicleSnapshot | null;
  busy: boolean;
  onBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onClose: () => void;
  onRefresh: () => Promise<LibrarySession | null>;
}) {
  const draft = row.draft ?? emptyProjectDraft("", row.charKey);
  const margin =
    typeof row.finalTotal === "number" && Number.isFinite(row.finalTotal)
      ? row.finalTotal
      : row.subject.margin || 0;
  const [rows, setRows] = useState<ProjectStakeRow[]>(() => [...(draft.stakeRows ?? [])]);
  useEffect(() => {
    setRows([...(row.draft?.stakeRows ?? [])]);
  }, [row.draft?.stakeRows]);
  const required = requiredStake(draft, margin);
  const paid = sumStake(rows);
  const canLaunch = stakeRequirementsMet({ ...draft, stakeRows: rows }, margin);
  const viewerKey = storyteller ? null : isCharacterKey(user) ? user : null;
  const pcAdvantages = viewerKey ? snapshot?.advantages?.[viewerKey] ?? [] : [];
  const coterieAdvantages = snapshot?.advantages?.coterie ?? [];

  const saveRows = async (next: ProjectStakeRow[]) => {
    setRows(next);
    onBusy(true);
    onError(null);
    try {
      await patchProject(row.id, join.role, join.token, { stakeRows: next });
      await onRefresh();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not save stakes.");
    } finally {
      onBusy(false);
    }
  };

  const upsertPcRow = (index: number, patch: Partial<ProjectStakeRow>) => {
    const next = [...rows];
    const current = next[index] ?? {
      source: viewerKey || row.charKey,
      name: "",
      focus: "",
      qty: 1,
    };
    next[index] = { ...current, ...patch };
    void saveRows(next);
  };

  const addPcRow = () => {
    if (!viewerKey) return;
    void saveRows([
      ...rows,
      { source: viewerKey, name: "", focus: "", qty: 1 },
    ]);
  };

  const removeRow = (index: number) => {
    void saveRows(rows.filter((_, i) => i !== index));
  };

  const setOtherStake = (contributor: string, customLabel: string, qty: number) => {
    const without = rows.filter((rowItem) => rowItem.source !== contributor);
    const next =
      qty >= 1
        ? [...without, { source: contributor, name: "", focus: "", qty, customLabel }]
        : without;
    void saveRows(next);
  };

  const onLaunch = async () => {
    if (!canLaunch || busy) return;
    onBusy(true);
    onError(null);
    try {
      await projectAction(row.id, join.role, join.token, "launch");
      await onRefresh();
      onClose();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not launch the project.");
    } finally {
      onBusy(false);
    }
  };

  const viewerRows = viewerKey
    ? rows
        .map((rowItem, index) => ({ rowItem, index }))
        .filter(
          ({ rowItem }) => rowItem.source === viewerKey || rowItem.source === "coterie",
        )
    : [];

  return (
    <div className="project-modal-backdrop" role="presentation">
      <div
        className="project-modal project-modal--roomy"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stake-project-title"
      >
        <header className="project-modal__header">
          <h2 id="stake-project-title">{projectLabel(row)}</h2>
          <button type="button" className="project-modal__close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="project-modal__body">
          <p className="project-modal__plain">
            Result: {row.subject.result || "Win"} · Margin {margin >= 0 ? `+${margin}` : margin}
          </p>
          <p className="project-modal__section-title">
            Stakes — {paid} of {required} required
          </p>

          {storyteller ? (
            <div className="project-stake-list">
              {(draft.otherContributors.length > 0
                ? draft.otherContributors
                : ["(no other contributors)"]
              ).map((contributor) => {
                if (contributor === "(no other contributors)") {
                  return (
                    <p key={contributor} className="companion-muted">
                      No comma-delimited contributors to stake for.
                    </p>
                  );
                }
                const existing = rows.find((rowItem) => rowItem.source === contributor);
                return (
                  <OtherContributorStakeRow
                    key={contributor}
                    contributor={contributor}
                    customLabel={existing?.customLabel ?? ""}
                    qty={existing?.qty ?? 0}
                    paid={sourcePaid(rows, contributor)}
                    busy={busy}
                    onCommit={setOtherStake}
                  />
                );
              })}
            </div>
          ) : (
            <div className="project-stake-list">
              {viewerRows.map(({ rowItem, index }) => {
                const advValue =
                  rowItem.source === "coterie"
                    ? advantageOptionValue(
                        { name: rowItem.name, focus: rowItem.focus },
                        true,
                      )
                    : advantageOptionValue(
                        { name: rowItem.name, focus: rowItem.focus },
                        false,
                      );
                return (
                  <div key={index} className="project-stake-row">
                    <select
                      value={rowItem.source === "coterie" ? "coterie" : "self"}
                      disabled={busy}
                      onChange={(event) => {
                        const source =
                          event.target.value === "coterie" ? "coterie" : viewerKey!;
                        upsertPcRow(index, { source, name: "", focus: "", qty: 1 });
                      }}
                    >
                      <option value="self">Self</option>
                      <option value="coterie">Coterie</option>
                    </select>
                    <select
                      value={rowItem.name ? advValue : ""}
                      disabled={busy}
                      onChange={(event) => {
                        const parsed = parseAdvantageOptionValue(event.target.value);
                        upsertPcRow(index, {
                          source: parsed.source === "coterie" ? "coterie" : viewerKey!,
                          name: parsed.name,
                          focus: parsed.focus,
                          qty: Math.max(1, rowItem.qty || 1),
                        });
                      }}
                    >
                      <AdvantageSelectOptions
                        pcAdvantages={
                          rowItem.source === "coterie" ? coterieAdvantages : pcAdvantages
                        }
                        coterieAdvantages={[]}
                      />
                    </select>
                    <SignedIntInput
                      value={rowItem.qty}
                      disabled={busy || !rowItem.name}
                      onChange={(qty) =>
                        upsertPcRow(index, { qty: Math.max(1, qty) })
                      }
                    />
                    <button
                      type="button"
                      className="project-modal__btn project-modal__btn--danger"
                      disabled={busy}
                      onClick={() => removeRow(index)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                className="project-modal__btn project-modal__btn--gold"
                disabled={busy || !viewerKey}
                onClick={addPcRow}
              >
                + Stake row
              </button>
              {viewerKey && !sourcePaid(rows, viewerKey) ? (
                <p className="companion-muted">You still need to stake at least one dot.</p>
              ) : null}
            </div>
          )}
        </div>
        <footer className="project-modal__actions">
          {canLaunch ? (
            <button
              type="button"
              className="project-modal__btn project-modal__btn--gold"
              disabled={busy}
              onClick={() => void onLaunch()}
            >
              Launch
            </button>
          ) : (
            <span className="companion-muted">
              Launch unlocks when all stake requirements are met.
            </span>
          )}
        </footer>
      </div>
    </div>
  );
}

function ProjectLaunchRoll({
  row,
  snapshot,
  user,
  join,
  busy,
  onBusy,
  onError,
  onClose,
  onDismiss,
  onRefresh,
  onOpenDeck,
}: {
  row: LibrarySession;
  snapshot: ChronicleSnapshot | null;
  user: CompanionUser;
  join: { role: string; token: string };
  busy: boolean;
  onBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onClose: () => void;
  onDismiss: () => void;
  onRefresh: () => Promise<LibrarySession | null>;
  onOpenDeck: (href: string) => void;
}) {
  const draft = row.draft ?? emptyProjectDraft("", row.charKey);
  const allowPlayerActions = isCharacterKey(user) && user === row.charKey;
  const pcSkills = snapshot?.pcs?.[row.charKey]?.skills;
  const skills = V5_SKILLS.map((skill) => {
    const value = pcSkills?.[skill] ?? 0;
    return { skill, value, label: formatSkillLabel(skill) };
  });
  const advantages = snapshot?.advantages?.[row.charKey] ?? [];
  const coterieAdvantages = snapshot?.advantages?.coterie ?? [];
  const skillEntry = skills.find((entry) => entry.skill === draft.launchSkill);
  const launchAdvParsed = parseAdvantageOptionValue(draft.launchAdvantage || "");
  const advPool =
    launchAdvParsed.source === "coterie" ? coterieAdvantages : advantages;
  const adv = advPool.find((entry) => {
    const value = entry.focus ? `${entry.name}|${entry.focus}` : entry.name;
    return value === `${launchAdvParsed.name}${launchAdvParsed.focus ? `|${launchAdvParsed.focus}` : ""}`;
  });
  const skillDots = skillEntry?.value ?? 0;
  const advantageDots = adv?.free ?? 0;
  const difficulty = (draft.difficulty ?? 0) + (draft.retryDifficultyBonus ?? 0);
  const skillName = skillEntry?.label || formatSkillLabel(draft.launchSkill || "etiquette");
  const advName = titleCaseWords(adv?.name || launchAdvParsed.name || "Advantage");
  const advFocus = (adv?.focus || launchAdvParsed.focus || "").trim();
  const advLabel = advFocus
    ? `${launchAdvParsed.source === "coterie" ? "Coterie " : ""}${advName}: ${titleCaseWords(advFocus)}`
    : `${launchAdvParsed.source === "coterie" ? "Coterie " : ""}${advName}`;

  const runAction = async (
    action: "confirm" | "retry" | "abandon" | "complicate",
    outcome: { label: string; margin: number },
  ) => {
    if (busy) return;
    onBusy(true);
    onError(null);
    try {
      const body =
        action === "confirm" || action === "complicate"
          ? { resultLabel: outcome.label, margin: outcome.margin }
          : {};
      const updated = await projectAction(row.id, join.role, join.token, action, body);
      if (action === "complicate" && updated?.deckRoomId) {
        onOpenDeck(deckHref(updated, user));
        return;
      }
      await onRefresh();
      if (action === "retry") onClose();
      else onDismiss();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not update the project.");
    } finally {
      onBusy(false);
    }
  };

  const recordRoll = async (outcome: LaunchRollOutcome) => {
    onBusy(true);
    onError(null);
    try {
      await projectAction(row.id, join.role, join.token, "record-roll", { outcome });
      await onRefresh();
    } catch (reason: unknown) {
      const message = reason instanceof Error ? reason.message : "Could not save the Launch roll.";
      onError(message);
      throw reason instanceof Error ? reason : new Error(message);
    } finally {
      onBusy(false);
    }
  };

  return (
    <LaunchRollOverlay
      title={draft.title || projectLabel(row)}
      skillName={skillName}
      skillDots={skillDots}
      specialty={draft.specialty}
      advLabel={advLabel}
      advantageDots={advantageDots}
      launchModifier={draft.launchModifier || 0}
      difficulty={difficulty}
      busy={busy}
      allowPlayerActions={allowPlayerActions}
      initialOutcome={draft.launchOutcome ?? null}
      onRecordRoll={allowPlayerActions ? (outcome) => recordRoll(outcome) : undefined}
      onConfirm={(outcome) => void runAction("confirm", outcome)}
      onRetry={(outcome) => void runAction("retry", outcome)}
      onAbandon={(outcome) => void runAction("abandon", outcome)}
      onComplicate={(outcome) => void runAction("complicate", outcome)}
      onClose={onClose}
    />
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
  attention = false,
}: {
  cardType:
    | "draft"
    | "submitted"
    | "roll"
    | "stake"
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
  attention?: boolean;
}) {
  const typeClass =
    cardType === "complications-waiting"
      ? "card-type-complications card-type-complications-waiting"
      : `card-type-${cardType}`;
  // Pulse only when this viewer should act — card type alone must not force glow
  // (Ready / player-turn decks are not Storyteller-actionable).
  const pulse = attention;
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
      className={`project-card ${typeClass}${pulse ? " project-card--attention" : ""}${
        ownerColor ? " project-card--owner-tint" : ""
      }`}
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
  onLaunchRoll,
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
  onLaunchRoll: () => void;
}) {
  const [draft, setDraft] = useState<ProjectDraft>(
    () => row.draft ?? emptyProjectDraft("", row.charKey),
  );
  const [editingTitle, setEditingTitle] = useState(false);
  const lockedPlayer = mode !== "draft";
  const stEdit = storyteller && mode === "submitted";
  const canEditTitle = (mode === "draft" && !storyteller) || stEdit;
  const roomy = mode === "draft" || mode === "ready" || stEdit;
  const contributorCount = draft.pcContributors.length + draft.otherContributors.length;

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
  const coterieAdvantages = snapshot?.advantages?.coterie ?? [];
  const hasChronicleLists = Boolean(snapshot && (pcSkills || advantages.length > 0 || snapshot.presentDay));
  const end = endDateFrom(draft);

  const draftFingerprint = (value: ProjectDraft) =>
    JSON.stringify({
      title: value.title,
      notes: value.notes,
      goal: value.goal,
      proposedStake: value.proposedStake,
      proposedTraits: value.proposedTraits,
      proposedRewards: value.proposedRewards,
      launchNotes: value.launchNotes,
    });
  const baselineRef = useRef(draftFingerprint(row.draft ?? emptyProjectDraft("", row.charKey)));

  useEffect(() => {
    baselineRef.current = draftFingerprint(row.draft ?? emptyProjectDraft("", row.charKey));
  }, [row]);

  const draftDirty =
    mode === "draft" && !storyteller && draftFingerprint(draft) !== baselineRef.current;

  const requestClose = () => {
    if (draftDirty && !window.confirm("Close without saving? Unsaved changes will be lost.")) {
      return;
    }
    onClose();
  };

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

  const titleText = draft.title.trim() || projectLabel(row);

  return (
    <div className="project-modal-backdrop" role="presentation">
      <div
        className={[
          "project-modal",
          stEdit ? "project-modal--storyteller" : "",
          roomy ? "project-modal--roomy" : "",
          mode === "ready" && !storyteller ? "project-modal--ready-player" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
      >
        <header className="project-modal__header">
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
          <button type="button" className="project-modal__close" aria-label="Close" onClick={requestClose}>
            ×
          </button>
        </header>

        <div className="project-modal__body">
          {mode === "draft" && !storyteller && draft.reviewNotes.trim() && (
            <aside className="project-modal__review-banner" aria-label="Storyteller review notes">
              <p>{draft.reviewNotes}</p>
            </aside>
          )}
          {stEdit && draft.forReview.trim() && (
            <aside className="project-modal__review-banner" aria-label="Player review notes">
              <p>{draft.forReview}</p>
            </aside>
          )}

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
                  <label className="project-modal__field">
                    <span>Proposed Traits</span>
                    <textarea
                      rows={4}
                      value={draft.proposedTraits}
                      disabled={busy}
                      placeholder="Suggested Advantage + Skill to roll"
                      onChange={(event) => setDraft({ ...draft, proposedTraits: event.target.value })}
                    />
                  </label>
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
            </>
          )}

          {mode === "submitted" && !storyteller && (
            <section className="project-modal__section">
              <p className="project-modal__goal-inline">
                <span className="project-modal__goal-inline-label">Goal:</span>{" "}
                <span className="project-modal__goal-text">{draft.goal || "—"}</span>
              </p>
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
            </section>
          )}

          {mode === "ready" && storyteller && (
            <section className="project-modal__section">
              <ReadySummary draft={draft} end={end} />
            </section>
          )}

          {mode === "ready" && !storyteller && (
            <ReadyLaunchPanel
              draft={draft}
              end={end}
              skills={skills}
              advantages={advantages}
              coterieAdvantages={coterieAdvantages}
              busy={busy}
              onLaunch={onLaunchRoll}
              onForReviewChange={(value) => setDraft({ ...draft, forReview: value })}
            />
          )}

          {stEdit && (
            <>
              <section className="project-modal__section">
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
                <div className="project-modal__row project-modal__row--duration">
                  <label className="project-modal__field project-modal__field--shrink">
                    <span>Duration: Unit</span>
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
                    <span>Start Date</span>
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
                    <span>End Date</span>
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
                    <span>Mod</span>
                    <SignedIntInput
                      value={draft.projectDieModifier}
                      disabled={busy}
                      onChange={(projectDieModifier) =>
                        setDraft({ ...draft, projectDieModifier })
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
                    <span>Diff</span>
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
                      <AdvantageSelectOptions
                        pcAdvantages={advantages}
                        coterieAdvantages={coterieAdvantages}
                      />
                    </select>
                  </label>
                  <label className="project-modal__field project-modal__field--num">
                    <span>Modifier</span>
                    <SignedIntInput
                      value={draft.launchModifier}
                      disabled={busy}
                      onChange={(launchModifier) => setDraft({ ...draft, launchModifier })}
                    />
                  </label>
                </div>
              </section>

              <section className="project-modal__section">
                <h3 className="project-modal__section-title">
                  {contributorCount}{" "}
                  {contributorCount === 1 ? "Contributor" : "Contributors"}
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

        </div>

        <footer className="project-modal__actions">
          {mode === "draft" && !storyteller && (
            <>
              <button
                type="button"
                className="project-modal__btn project-modal__btn--gold"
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
                className="project-modal__btn project-modal__btn--gold"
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
              className="project-modal__btn project-modal__btn--gold"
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
                className="project-modal__btn project-modal__btn--gold"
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
                className="project-modal__btn project-modal__btn--gold"
                disabled={
                  busy ||
                  !approveComplete(draft) ||
                  !launchAdvantageSelected(draft.launchAdvantage, advantages, coterieAdvantages)
                }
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
                className="project-modal__btn project-modal__btn--gold"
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
                className="project-modal__btn project-modal__btn--gold"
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
                className="project-modal__btn project-modal__btn--gold"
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
              className="project-modal__btn project-modal__btn--gold"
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
        </footer>
      </div>
    </div>
  );
}

function LaunchPoolButton({
  busy,
  onLaunch,
  skillName,
  skillDots,
  specialty,
  advLabel,
  advDots,
  mod,
  difficulty,
}: {
  busy: boolean;
  onLaunch: () => void;
  skillName: string;
  skillDots: string;
  specialty: boolean;
  advLabel: string;
  advDots: string;
  mod: number;
  difficulty: number;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fitRef = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const fit = fitRef.current;
    if (!button || !fit) return;

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let orientTimer = 0;

    const measure = () => {
      if (cancelled) return;
      // Reset before measuring so a prior scale does not shrink scrollWidth.
      fit.style.transform = "scaleX(1)";
      void fit.offsetWidth;

      const styles = getComputedStyle(button);
      const padX =
        (Number.parseFloat(styles.paddingLeft) || 0) +
        (Number.parseFloat(styles.paddingRight) || 0);
      const available = Math.max(0, button.clientWidth - padX);
      // Modal/orientation layout can report 0 briefly — wait for the next pass.
      if (available <= 0) return;

      const needed = Math.max(fit.scrollWidth, fit.getBoundingClientRect().width);
      const next = needed > 0 ? Math.min(1, available / needed) : 1;
      const clamped = Number.isFinite(next) ? next : 1;
      // Apply immediately so a skipped React render cannot leave scaleX(1) stuck.
      fit.style.transform = `scaleX(${clamped})`;
      setScale(clamped);
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      raf1 = requestAnimationFrame(() => {
        measure();
        // Second frame catches post-orientation / font-settled layout.
        raf2 = requestAnimationFrame(measure);
      });
    };

    const onOrientationChange = () => {
      window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(scheduleMeasure, 180);
    };

    scheduleMeasure();

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(button);
    observer.observe(fit);
    const modal = button.closest(".project-modal");
    if (modal) observer.observe(modal);

    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("orientationchange", onOrientationChange);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", scheduleMeasure);

    void document.fonts?.ready.then(() => {
      if (!cancelled) scheduleMeasure();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(orientTimer);
      observer.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("orientationchange", onOrientationChange);
      viewport?.removeEventListener("resize", scheduleMeasure);
    };
  }, [skillName, skillDots, specialty, advLabel, advDots, mod, difficulty]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className="project-launch-pool"
      aria-label="Launch"
      disabled={busy}
      onClick={onLaunch}
    >
      <span
        ref={fitRef}
        className="project-launch-pool__fit"
        style={{ transform: `scaleX(${scale})` }}
      >
        <span className="project-launch-trait">{skillName}</span>
        <span className="project-launch-trait-dots">
          {skillDots}
          {specialty ? <span className="project-launch-specialty-dot">•</span> : null}
        </span>
        <span className="project-launch-sign">+</span>
        <span className="project-launch-trait">{advLabel}</span>
        <span className="project-launch-trait-dots">{advDots}</span>
        {mod !== 0 ? (
          <>
            <span className="project-launch-sign">{mod < 0 ? "−" : "+"}</span>
            <span className="project-launch-dice-mod">{Math.abs(mod)}</span>
          </>
        ) : null}
        <span className="project-launch-vs">vs. Difficulty</span>
        <span className="project-launch-difficulty">{difficulty}</span>
      </span>
    </button>
  );
}

function ReadyLaunchPanel({
  draft,
  end: endIn,
  skills,
  advantages,
  coterieAdvantages,
  busy,
  onLaunch,
  onForReviewChange,
}: {
  draft: ProjectDraft;
  end: ReturnType<typeof endDateFrom>;
  skills: readonly { skill: string; value: number; label: string }[];
  advantages: readonly { name: string; focus: string; label: string; free: number }[];
  coterieAdvantages: readonly { name: string; focus: string; label: string; free: number }[];
  busy: boolean;
  onLaunch: () => void;
  onForReviewChange: (value: string) => void;
}) {
  const end = endDateFrom(draft) ?? endIn;
  const skillEntry = skills.find((entry) => entry.skill === draft.launchSkill);
  const skillName = skillEntry?.label || titleCaseWords(draft.launchSkill || "—");
  const skillDots = formatDots(skillEntry?.value ?? 0);

  const launchAdvParsed = parseAdvantageOptionValue(draft.launchAdvantage || "");
  const advPool =
    launchAdvParsed.source === "coterie" ? coterieAdvantages : advantages;
  const adv = advPool.find((entry) => {
    const value = `${entry.name}${entry.focus ? `|${entry.focus}` : ""}`;
    return value === `${launchAdvParsed.name}${launchAdvParsed.focus ? `|${launchAdvParsed.focus}` : ""}`;
  });
  const advName = titleCaseWords(adv?.name || launchAdvParsed.name || "—");
  const advFocus = (adv?.focus || launchAdvParsed.focus || "").trim();
  const advLabel = advFocus
    ? `${launchAdvParsed.source === "coterie" ? "Coterie " : ""}${advName}: ${titleCaseWords(advFocus)}`
    : `${launchAdvParsed.source === "coterie" ? "Coterie " : ""}${advName}`;
  const advDots = formatDots(adv?.free ?? 0);
  const mod = draft.launchModifier || 0;
  const difficulty = (draft.difficulty ?? 0) + (draft.retryDifficultyBonus ?? 0);
  const goalText = draft.goal.trim() || "—";
  const scopeCount = Math.max(0, Math.floor(draft.scope ?? 0));

  return (
    <section className="project-modal__section project-modal__ready-launch">
      <p className="project-ready-goal">{goalText}</p>

      <div className="project-ready-scope-increment">
        <div className="project-ready-scope">
          <span className="project-ready-tiny-label">Scope:</span>
          <div className="project-ready-hexes" aria-label={`Scope ${scopeCount}`}>
            {Array.from({ length: scopeCount }, (_, index) => (
              <span key={index} className="project-ready-hex">
                <img
                  className="project-ready-hex-fill"
                  src="/assets/icons/projects/hex-fill.webp"
                  alt=""
                  draggable={false}
                />
                <img
                  className="project-ready-hex-border"
                  src="/assets/icons/projects/hex-border.webp"
                  alt=""
                  draggable={false}
                />
              </span>
            ))}
          </div>
        </div>
        <div className="project-ready-increment">
          <span className="project-ready-tiny-label">Increment:</span>
          <span className="project-ready-increment-value">
            {formatIncrementLabel(draft.incrementNum, draft.incrementUnit)}
          </span>
        </div>
      </div>

      <div className="project-ready-dates">
        <span className="project-ready-date-start">{formatShortDate(draft.startDate)}</span>
        <span className="project-ready-date-dash" aria-hidden="true">
          —
        </span>
        <span className="project-ready-date-end">{formatShortDate(end)}</span>
      </div>

      <div className="project-ready-rewards">
        <div className="project-ready-rewards-heading">
          <span className="project-ready-rewards-label">Rewards</span>
        </div>
        <p className="project-ready-rewards-text">{draft.rewards.trim() || "—"}</p>
      </div>

      <LaunchPoolButton
        busy={busy}
        onLaunch={onLaunch}
        skillName={skillName}
        skillDots={skillDots}
        specialty={draft.specialty}
        advLabel={advLabel}
        advDots={advDots}
        mod={mod}
        difficulty={difficulty}
      />

      <hr className="project-modal__ready-break" />

      {!draft.isFinalDecision && (
        <textarea
          className="project-modal__ready-review"
          rows={4}
          value={draft.forReview}
          disabled={busy}
          placeholder={
            'Or, if you would like the Storyteller to make any changes to the above, explain why here then “Return”.  You may also “Withdraw” the Project to make changes before submitting it again, or “Abandon” the Project entirely.'
          }
          onChange={(event) => onForReviewChange(event.target.value)}
        />
      )}
    </section>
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
            {formatShortDate(draft.startDate)}
            {" → "}
            {formatShortDate(end)}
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
