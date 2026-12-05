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
  compareProjectDates,
  createProject,
  deckHref,
  deleteStorytellerNotice,
  emptyProjectDraft,
  endDateFrom,
  fetchLibrary,
  hubHref,
  isProjectContributor,
  isProjectDue,
  ongoingProgressFilled,
  patchProject,
  projectAction,
  projectDashboardTitle,
  projectLabel,
  projectSection,
  requiredStake,
  seedDebugProjects,
  sourcePaid,
  stakeNeedsAttention,
  stakeRequirementsMet,
  sumStake,
  V5_SKILLS,
  type LibrarySession,
  type ProjectDraft,
  type ProjectStakeRow,
  type StorytellerNotice,
} from "./sessions";
import {
  fetchChronicleSnapshot,
  type ChronicleAdvantage,
  type ChroniclePcSlice,
  type ChroniclePresentDay,
  type ChronicleSnapshot,
} from "./chronicleSnapshot";
import { DebugNotesSlot } from "#debug-notes";
import { ComplicationsFailedModal } from "./ComplicationsFailedModal";
import { LaunchRollOverlay } from "./LaunchRollOverlay";
import type { LaunchRollOutcome } from "./launchRoll";
import { stakeAdvantageKey } from "../worker/sessions";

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

const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function ordinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

function formatShortDate(
  day: { year: number; month: number; day: number } | null | undefined,
): string {
  if (!day) return "—";
  const month = SHORT_MONTHS[Math.max(0, Math.min(11, day.month - 1))] ?? "—";
  return `${month} ${day.day}, ${day.year}`;
}

/** Long-form in-game date for the Project Dashboard footer (e.g. September 22nd, 2026). */
function formatLongOrdinalDate(
  day: { year: number; month: number; day: number } | null | undefined,
): string | null {
  if (!day) return null;
  const month = LONG_MONTHS[Math.max(0, Math.min(11, day.month - 1))];
  if (!month) return null;
  return `${month} ${ordinalDay(day.day)}, ${day.year}`;
}

/** Ensure each line of Rewards text starts with a bullet once any content exists. */
function withLineBullets(value: string): string {
  if (!value.trim()) return value.trim() === "" ? "" : value;
  return value
    .split("\n")
    .map((line) => {
      if (line.startsWith("• ")) return line;
      if (line.startsWith("•")) return `• ${line.slice(1).replace(/^\s*/, "")}`;
      return `• ${line}`;
    })
    .join("\n");
}

type AdvantageCategory = "background" | "merit";

function advantageCategoryOf(entry: ChronicleAdvantage): AdvantageCategory | null {
  const raw = entry.category;
  if (!raw || typeof raw !== "string") return null;
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  if (lower === "merits" || lower.includes("merit")) return "merit";
  if (lower === "backgrounds" || lower.includes("background")) return "background";
  return "background";
}

function skillSpecialtiesFor(
  pc:
    | {
        specialties?:
          | readonly { skill: string; name: string }[]
          | Readonly<Record<string, readonly string[] | string>>;
      }
    | null
    | undefined,
  skill: string,
): string[] {
  const raw = pc?.specialties;
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter((row) => typeof row === "object" && row && (row as { skill?: string }).skill === skill)
      .map((row) => String((row as { name: string }).name).trim())
      .filter(Boolean);
  }
  const bySkill = (raw as Record<string, readonly string[] | string>)[skill];
  if (Array.isArray(bySkill)) return bySkill.map(String).map((part) => part.trim()).filter(Boolean);
  if (typeof bySkill === "string" && bySkill.trim()) return [bySkill.trim()];
  return [];
}

function skillOptionStyle(value: number): { color: string; fontStyle?: "italic"; textTransform?: "uppercase" } {
  if (value >= 4) return { color: "#FFFFFF", textTransform: "uppercase" };
  if (value === 3) return { color: "#FFFFFF" };
  if (value >= 1) return { color: "#AAAAAA" };
  return { color: "#777777", fontStyle: "italic" };
}

function advantageOptionClass(
  source: "pc" | "coterie",
  category: AdvantageCategory | null,
): string {
  if (!category) return source === "coterie" ? "project-advantage-option--coterie" : "";
  if (source === "coterie") {
    return category === "merit"
      ? "project-advantage-option--coterie-merit"
      : "project-advantage-option--coterie-bg";
  }
  return category === "merit"
    ? "project-advantage-option--pc-merit"
    : "project-advantage-option--pc-bg";
}

function sortAdvantagesForSelect(
  entries: readonly ChronicleAdvantage[],
): ChronicleAdvantage[] {
  const rank = (entry: ChronicleAdvantage) => {
    const cat = advantageCategoryOf(entry);
    if (cat === "merit") return 1;
    if (cat === "background") return 0;
    return 0;
  };
  return [...entries].sort((a, b) => {
    const byCat = rank(a) - rank(b);
    if (byCat !== 0) return byCat;
    return (a.label || a.name).localeCompare(b.label || b.name);
  });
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

function stakeRowDisplayLabel(row: ProjectStakeRow): string {
  if (row.customLabel !== undefined) {
    const custom = row.customLabel.trim();
    if (custom) return custom;
  }
  const name = titleCaseWords(row.name.trim() || "—");
  const focus = row.focus.trim();
  return focus ? `${name}: ${titleCaseWords(focus)}` : name;
}

function resolveStakeAdvantageFree(
  row: ProjectStakeRow,
  pcAdvantages: readonly ChronicleAdvantage[],
  coterieAdvantages: readonly ChronicleAdvantage[],
): number | null {
  const pool = row.source === "coterie" ? coterieAdvantages : pcAdvantages;
  const focus = row.focus.trim();
  const entry = pool.find(
    (adv) => adv.name === row.name && (adv.focus || "").trim() === focus,
  );
  return entry ? Math.max(0, Math.floor(entry.free)) : null;
}

function StakeDotLine({
  qty,
  max,
  coterie = false,
  disabled = false,
  interactive = true,
  onSetQty,
}: {
  qty: number;
  max: number;
  coterie?: boolean;
  disabled?: boolean;
  interactive?: boolean;
  /** Whole row is the hit target: each tap adds one (capped at max). */
  onSetQty?: (qty: number) => void;
}) {
  const count = Math.max(1, Math.floor(max));
  const filled = Math.max(0, Math.floor(qty));
  const dots = Array.from({ length: count }, (_, index) => {
    const value = index + 1;
    return (
      <span
        key={value}
        className={`project-stake-dot${value <= filled ? " is-filled" : ""}`}
        aria-hidden="true"
      />
    );
  });
  const className = `project-stake-dots${coterie ? " project-stake-dots--coterie" : ""}${
    interactive && onSetQty ? " project-stake-dots--interactive" : ""
  }`;
  if (!interactive || !onSetQty) {
    return (
      <div className={className} role="group" aria-label={`${filled} of ${count}`}>
        {dots}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={className}
      disabled={disabled || filled >= count}
      aria-label={`Add one stake dot (${filled} of ${count})`}
      onClick={() => onSetQty(Math.min(filled + 1, count))}
    >
      {dots}
    </button>
  );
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
      <span className={`project-stake-row__paid${paid ? "" : " is-needed"}`}>
        {paid ? "Paid" : "Needs 1+"}
      </span>
    </div>
  );
}

/** Controlled integer field that allows typing `-` / incomplete negatives. */
function SignedIntInput({
  value,
  disabled,
  onChange,
  min,
}: {
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
  min?: number;
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(String(value));

  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);

  const clamp = (next: number) =>
    min !== undefined ? Math.max(min, next) : next;

  const commit = (raw: string) => {
    if (raw.trim() === "" || raw === "-" || raw === "+") {
      const next = clamp(0);
      onChange(next);
      setText(String(next));
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      setText(String(value));
      return;
    }
    const next = clamp(Math.trunc(n));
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
          if (Number.isFinite(n)) onChange(clamp(Math.trunc(n)));
        }
      }}
      onWheel={(event) => {
        if (disabled) return;
        event.preventDefault();
        const delta = event.deltaY < 0 ? 1 : -1;
        const base =
          focused && (text.trim() === "" || text === "-" || text === "+")
            ? 0
            : focused && /^-?\d+$/.test(text.trim())
              ? Number(text.trim())
              : value;
        const next = clamp(Math.trunc(base) + delta);
        onChange(next);
        if (focused) setText(String(next));
      }}
    />
  );
}

/** Native number field with wheel increment (empty acts as 0). */
function WheelNumberInput({
  value,
  disabled,
  min,
  onChange,
}: {
  value: number | null;
  disabled?: boolean;
  min?: number;
  onChange: (next: number | null) => void;
}) {
  const clamp = (next: number) =>
    min !== undefined ? Math.max(min, next) : next;

  return (
    <input
      type="number"
      min={min}
      disabled={disabled}
      value={value ?? ""}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === "") {
          onChange(null);
          return;
        }
        onChange(clamp(Number(raw) || 0));
      }}
      onWheel={(event) => {
        if (disabled) return;
        event.preventDefault();
        const delta = event.deltaY < 0 ? 1 : -1;
        const base = value == null || !Number.isFinite(value) ? 0 : value;
        onChange(clamp(base + delta));
      }}
    />
  );
}

function toDateIso(value: { year: number; month: number; day: number }): string {
  return `${value.year}-${String(value.month).padStart(2, "0")}-${String(value.day).padStart(2, "0")}`;
}

/** Calendar-only start date: shows "Sep. 30, 2026"; click opens the native picker (no free typing). */
function StartDatePicker({
  value,
  disabled,
  maxDate,
  onChange,
}: {
  value: { year: number; month: number; day: number } | null;
  disabled?: boolean;
  /** Chronicle present day — projects cannot start after today. */
  maxDate?: { year: number; month: number; day: number } | null;
  onChange: (next: { year: number; month: number; day: number } | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const iso = value ? toDateIso(value) : "";
  const maxIso = maxDate ? toDateIso(maxDate) : undefined;

  const openPicker = () => {
    const el = inputRef.current;
    if (!el || disabled) return;
    try {
      el.showPicker?.();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <div className="project-modal__date-picker">
      <button
        type="button"
        className="project-modal__date-display"
        disabled={disabled}
        onClick={openPicker}
      >
        {formatShortDate(value)}
      </button>
      <input
        ref={inputRef}
        type="date"
        className="project-modal__date-native"
        disabled={disabled}
        value={iso}
        max={maxIso}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const raw = event.target.value;
          if (!raw) {
            onChange(null);
            return;
          }
          const [year, month, day] = raw.split("-").map(Number);
          let next = { year: year!, month: month!, day: day! };
          if (maxDate && compareProjectDates(next, maxDate) > 0) {
            next = { ...maxDate };
          }
          onChange(next);
        }}
      />
    </div>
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
 * Open Complications decks are player-owned (no ST pause) — sort after ST-actionable work.
 */
function storytellerActionRank(row: LibrarySession): number {
  if (row.status === "abandoned" || row.stage === "abandoned") return 80;
  if (row.status === "finished") return 70;
  const stage = row.stage;
  const isComplications =
    Boolean(row.deckRoomId) &&
    (row.kind === "table-roll" || stage === "complications");
  if (isComplications) return 15;
  if (row.kind !== "project-launch") return 90;
  if (stage === "for-review") return 0;
  if (stage === "submitted") return 1;
  if (stage === "complications-failed") return 7;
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
  presentDay?: ChroniclePresentDay | null,
): {
  cardType:
    | "draft"
    | "submitted"
    | "roll"
    | "stake"
    | "ongoing"
    | "complications"
    | "complications-waiting"
    | "complications-failed"
    | "complete"
    | "abandoned";
  banner: string;
  icon: string;
  attention: boolean;
  retryBonus?: number;
  progress?: number;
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
      banner: "READY!",
      icon: "/assets/icons/projects/project-roll.svg",
      // Ready / Launch is the player's turn — not Storyteller-actionable.
      attention: !storyteller,
      retryBonus: bonus > 0 ? bonus : undefined,
    };
  }
  if (row.status === "open" && row.stage === "complications-failed") {
    return {
      cardType: "complications-failed",
      banner: "FAILURE",
      icon: "/assets/icons/projects/project-roll.svg",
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
    // End date on/before present day → show as Complete (die slots fully resolved).
    if (isProjectDue(row.draft, presentDay)) {
      return {
        cardType: "complete",
        banner: "COMPLETE",
        icon: "/assets/icons/projects/project-complete.svg",
        attention: false,
      };
    }
    return {
      cardType: "ongoing",
      banner: "",
      icon: "/assets/icons/projects/project-ongoing.svg",
      attention: false,
      progress: ongoingProgressFilled(
        row.draft ?? emptyProjectDraft("", row.charKey),
        presentDay,
      ),
    };
  }
  if (row.status === "open" && row.stage === "complications" && row.deckRoomId) {
    return {
      cardType: "complications",
      banner: "COMPLICATIONS",
      icon: "/assets/icons/projects/project-complications.svg",
      // Open decks are player-owned — glow for the player, not the Storyteller.
      attention: !storyteller,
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
  tone = "danger",
}: {
  label: string;
  onComplete: () => void;
  disabled?: boolean;
  /** Danger (Delete/Abandon) or gold (Withdraw) click-to-fill. */
  tone?: "danger" | "gold";
}) {
  const [holding, setHolding] = useState(false);
  const [nudge, setNudge] = useState(false);
  const completedRef = useRef(false);
  const complete = useRef(onComplete);
  complete.current = onComplete;
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!holding) return;
    completedRef.current = false;
    const timer = window.setTimeout(() => {
      completedRef.current = true;
      setHolding(false);
      setNudge(false);
      complete.current();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [holding]);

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

  const toneClass =
    tone === "gold"
      ? "project-modal__btn project-modal__btn--hold-gold hold-btn hold-btn--gold"
      : "project-modal__btn project-modal__btn--danger hold-btn";

  const start = () => {
    const width = buttonRef.current?.offsetWidth;
    if (width) buttonRef.current?.style.setProperty("--hold-btn-width", `${width}px`);
    setNudge(false);
    setHolding(true);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={[toneClass, holding ? "holding" : "", nudge ? "nudge" : ""]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        start();
      }}
      onPointerUp={releaseEarly}
      onPointerCancel={releaseEarly}
      onPointerLeave={releaseEarly}
      onLostPointerCapture={releaseEarly}
      onBlur={releaseEarly}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!disabled && !event.repeat) start();
      }}
      onKeyUp={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        releaseEarly();
      }}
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

function noticePlayerName(player: CharacterKey) {
  return ST_STRIP_CHARACTERS.find((character) => character.key === player)?.label ?? characterLabel(player);
}

function StorytellerNoticeModal({ notice, row, token, openProject, close, deleted }: {
  notice: StorytellerNotice;
  row: LibrarySession;
  token: string;
  openProject: () => void;
  close: () => void;
  deleted: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteStorytellerNotice(notice.project, token, notice.id);
      deleted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete the notice.");
      setDeleting(false);
    }
  }

  return (
    <dialog ref={dialog} className="project-modal project-notice-dialog" aria-labelledby="storyteller-notice-player"
      onCancel={(event) => { event.preventDefault(); if (!deleting) close(); }}>
      <header className="project-modal__header">
        <h2 id="storyteller-notice-player">{noticePlayerName(notice.player)}</h2>
        <button type="button" className="project-modal__close" aria-label="Close" autoFocus
          disabled={deleting} onClick={close}>×</button>
      </header>
      <div className="project-modal__body">
        <p className="project-notice-dialog__text">{notice.notice}</p>
        <a href={hubHref(STORYTELLER_KEY, { focus: row.id, char: row.charKey })}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (!deleting) openProject();
          }}>{projectLabel(row)}</a>
        {error && <p className="banner error" role="alert">{error}</p>}
        <div className="project-modal__actions">
          <HoldButton label="Delete" onComplete={() => void remove()} disabled={deleting} />
        </div>
      </div>
    </dialog>
  );
}

type ModalMode =
  | "draft"
  | "submitted"
  | "ready"
  | "launch-roll"
  | "stake"
  | "ongoing"
  | "complications-failed"
  | "deck-result"
  | null;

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
  isDisabled,
}: {
  pcAdvantages: readonly ChronicleAdvantage[];
  coterieAdvantages: readonly ChronicleAdvantage[];
  isDisabled?: (value: string) => boolean;
}) {
  const sortedPc = sortAdvantagesForSelect(pcAdvantages);
  const sortedCoterie = sortAdvantagesForSelect(coterieAdvantages);
  const hasCategories =
    sortedPc.some((entry) => advantageCategoryOf(entry) != null) ||
    sortedCoterie.some((entry) => advantageCategoryOf(entry) != null);

  const ordered: { entry: ChronicleAdvantage; source: "pc" | "coterie" }[] = [];
  if (hasCategories) {
    const pushByCat = (source: "pc" | "coterie", cat: AdvantageCategory) => {
      const list = source === "pc" ? sortedPc : sortedCoterie;
      for (const entry of list) {
        if (advantageCategoryOf(entry) === cat) ordered.push({ entry, source });
      }
    };
    // Backgrounds (PC → coterie), then Merits (PC → coterie); uncategorized ride with backgrounds.
    pushByCat("pc", "background");
    for (const entry of sortedPc) {
      if (advantageCategoryOf(entry) == null) ordered.push({ entry, source: "pc" });
    }
    pushByCat("coterie", "background");
    for (const entry of sortedCoterie) {
      if (advantageCategoryOf(entry) == null) ordered.push({ entry, source: "coterie" });
    }
    pushByCat("pc", "merit");
    pushByCat("coterie", "merit");
  } else {
    for (const entry of sortedPc) ordered.push({ entry, source: "pc" });
    for (const entry of sortedCoterie) ordered.push({ entry, source: "coterie" });
  }

  return (
    <>
      <option value="">—</option>
      {ordered.map(({ entry, source }) => {
        const value = advantageOptionValue(entry, source === "coterie");
        const cat = advantageCategoryOf(entry);
        const label =
          source === "coterie"
            ? `Coterie: ${entry.label || entry.name} (${entry.free})`
            : `${entry.label || entry.name} (${entry.free})`;
        return (
          <option
            key={`${source}:${value}`}
            value={value}
            disabled={isDisabled?.(value)}
            className={advantageOptionClass(source, cat)}
          >
            {label}
          </option>
        );
      })}
    </>
  );
}

export function ProjectDashboard({
  user,
  focusId,
  deckResultId,
  viewChar,
  stToken,
  onOpen,
  onMutated,
}: {
  user: CompanionUser;
  focusId: string | null;
  deckResultId?: string | null;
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
  const [noticeId, setNoticeId] = useState<string | null>(null);
  const reloadVersion = useRef(0);

  const listAs: CompanionUser = storyteller ? "storyteller" : user;

  const reload = useCallback(async () => {
    const version = ++reloadVersion.current;
    const list = await fetchLibrary(listAs);
    if (reloadVersion.current === version) setRows(list);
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
        const targetId = deckResultId || focusId;
        if (targetId) {
          const hit = list.find((row) => row.id === targetId);
          if (deckResultId) {
            if (hit?.kind === "project-launch" && !storyteller && hit.charKey === user &&
              (hit.stage === "complications-failed" || hit.stage === "stake" || hit.stage === "ongoing" || hit.stage === "storyteller-finish")) {
              setActive(hit);
              setModal("deck-result");
            }
            return;
          }
          if (hit?.kind === "project-launch") {
            setActive(hit);
            if (storyteller && isCharacterKey(hit.charKey)) setBoardChar(hit.charKey);
            // Post-Complications handoff from Stop / auto-seal.
            if (hit.stage === "complications-failed") {
              setModal("complications-failed");
            } else if (hit.stage === "stake" || hit.stage === "storyteller-finish") {
              setModal("stake");
            } else if (hit.stage === "ongoing") {
              setModal("ongoing");
            } else if (storyteller) {
              if (hit.draft?.launchOutcome) {
                setModal("launch-roll");
              } else if (hit.stage === "ready" || hit.stage === "roll") {
                setModal("ready");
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
            } else if (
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
          }
        }
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : "Could not load.");
      });
    return () => {
      alive = false;
    };
  }, [reload, focusId, deckResultId, storyteller, user]);

  useEffect(() => {
    if (!storyteller) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void reload().catch(() => {});
    };
    const timer = window.setInterval(refresh, 8000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [storyteller, reload]);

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
        const rank = storytellerActionRank(a) - storytellerActionRank(b);
        if (rank !== 0) return rank;
        return projectLabel(a).localeCompare(projectLabel(b));
      });
  }, [overview, projects]);

  const sortForStorytellerAction = (list: LibrarySession[]) => {
    if (!storyteller) return list;
    return [...list].sort((a, b) => {
      const rank = storytellerActionRank(a) - storytellerActionRank(b);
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
  const presentDay = snapshot?.presentDay ?? null;
  const inProgress = sortForStorytellerAction(
    projects.filter((row) => {
      const stage = row.stage;
      if (row.status !== "open") return false;
      if (stage === "complications-failed") return true;
      if (stage === "stake" || stage === "storyteller-finish") return true;
      if (stage === "ongoing" || stage === "collected-pending") {
        // Due projects move to the Resolved COMPLETE band for display.
        return !isProjectDue(row.draft, presentDay);
      }
      return false;
    }),
  );
  const completed = projects.filter(
    (row) =>
      row.status === "finished" ||
      (row.status === "open" &&
        (row.stage === "ongoing" || row.stage === "collected-pending") &&
        isProjectDue(row.draft, presentDay)),
  );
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

  const joinFor = (row: LibrarySession) => {
    if (storyteller) {
      return { role: "storyteller" as const, token: stToken || row.join.token };
    }
    return row.join;
  };

  const openProject = (row: LibrarySession) => {
    setActive(row);
    const sec = projectSection(row);
    if (row.stage === "complications-failed") {
      setModal("complications-failed");
      return;
    }
    if (row.stage === "stake" || row.stage === "storyteller-finish") {
      setModal("stake");
      return;
    }
    if (row.stage === "ongoing") {
      setModal("ongoing");
      return;
    }
    // Storyteller: settled outcome → ST launch-roll controls; otherwise Ready (never roll for them).
    if (storyteller) {
      if (row.draft?.launchOutcome) {
        setModal("launch-roll");
        return;
      }
      if (row.stage === "ready" || row.stage === "roll") {
        setModal("ready");
        return;
      }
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
  const showResolvedSection = !overview && (completed.length > 0 || abandoned.length > 0);
  const notices = storyteller ? (rows ?? []).flatMap((row) =>
    (row.storytellerNotices ?? []).map((notice) => ({ row, notice })))
    .sort((a, b) => b.notice.createdAt - a.notice.createdAt) : [];
  const openNotice = notices.find(({ notice }) => notice.id === noticeId);

  return (
    <main
      className={`companion-library project-dashboard${storyteller ? " has-st-strip" : ""}${
        overview ? " project-dashboard--overview" : ""
      }`}
      data-note-surface="project-dashboard"
    >
      {notices.length > 0 && (
        <aside className="project-notices" aria-label="Storyteller notices" data-note-surface="project-storyteller-notices">
          {notices.map(({ notice }) => (
            <button key={notice.id} type="button" className="project-notice-toast"
              aria-label={`Notice for ${noticePlayerName(notice.player)}: ${notice.notice}`}
              onClick={() => setNoticeId(notice.id)}>
              <span className="project-notice-toast__mark" aria-hidden="true">!</span>
              <span className="project-notice-toast__text">{notice.notice}</span>
            </button>
          ))}
        </aside>
      )}
      {openNotice && (
        <StorytellerNoticeModal key={openNotice.notice.id}
          notice={openNotice.notice} row={openNotice.row} token={openNotice.row.join.token}
          close={() => setNoticeId(null)}
          openProject={() => {
            setNoticeId(null);
            setBoardChar(openNotice.row.charKey);
            openProject(openNotice.row);
          }}
          deleted={() => {
            ++reloadVersion.current;
            setRows((current) => current?.map((row) => row.id === openNotice.row.id
              ? { ...row, storytellerNotices: row.storytellerNotices?.filter((notice) => notice.id !== openNotice.notice.id) }
              : row) ?? null);
            setNoticeId(null);
          }}
        />
      )}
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
              const props = cardPropsForProject(row, user, presentDay);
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
                  progress={props.cardType === "ongoing" ? props.progress : undefined}
                  endDate={props.cardType === "ongoing" ? formatEndDate(row) : null}
                  retryBonus={props.retryBonus}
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
              const props = cardPropsForProject(row, user, presentDay);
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
            data-note-surface="project-modal-prompt"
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
              const props = cardPropsForProject(row, user, presentDay);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={props.cardType}
                  banner={props.banner}
                  icon={props.icon}
                  attention={props.attention}
                  title={projectLabel(row)}
                  retryBonus={props.retryBonus}
                  ownerColor={characterSeatHex(row.charKey)}
                  onClick={() => openProject(row)}
                />
              );
            })}
            {ownDecks.map((row) => (
                <ProjectCard
                  key={row.id}
                  cardType="complications"
                  banner="COMPLICATIONS"
                  icon="/assets/icons/projects/project-complications.svg"
                  attention={!storyteller}
                  title={
                    row.kind === "project-launch"
                      ? projectLabel(row)
                      : row.subject.playerLabel || "Complications"
                  }
                  ownerColor={characterSeatHex(row.charKey)}
                  onClick={() => onOpen(deckHref(row, user))}
                />
            ))}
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
              const props = cardPropsForProject(row, user, presentDay);
              return (
                <ProjectCard
                  key={row.id}
                  cardType={props.cardType}
                  banner={props.banner}
                  icon={props.icon}
                  attention={props.attention}
                  title={projectLabel(row)}
                  progress={props.cardType === "ongoing" ? props.progress : undefined}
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

      {(() => {
        const longDate = formatLongOrdinalDate(snapshot?.presentDay);
        if (!longDate) return null;
        return (
          <footer className="project-dashboard-ingame-date" aria-label="In-game date">
            <span className="project-dashboard-ingame-date__label">In-Game Date:</span>
            <span className="project-dashboard-ingame-date__value">{longDate}</span>
          </footer>
        );
      })()}

      {active &&
        modal &&
        modal !== "launch-roll" &&
        modal !== "stake" &&
        modal !== "ongoing" &&
        modal !== "deck-result" &&
        modal !== "complications-failed" && (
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

      {active && modal === "deck-result" && (
        <ProjectDeckResult row={active} onClose={() => {
          setModal(null);
          setActive(null);
          window.history.replaceState(null, "", hubHref(user));
        }} onContinue={() => {
          window.history.replaceState(null, "", hubHref(user));
          setModal(active.stage === "complications-failed" ? "complications-failed" : active.stage === "ongoing" ? "ongoing" : "stake");
        }} />
      )}

      {active && modal === "complications-failed" && (
        <ComplicationsFailedModal
          title={projectLabel(active)}
          margin={
            typeof active.finalTotal === "number" && Number.isFinite(active.finalTotal)
              ? active.finalTotal
              : active.subject.margin || 0
          }
          busy={busy}
          onClose={() => {
            setModal(null);
            setActive(null);
          }}
          onAbandon={() => {
            void (async () => {
              if (busy) return;
              setBusy(true);
              setError(null);
              try {
                const join = joinFor(active);
                await projectAction(active.id, join.role, join.token, "abandon");
                const list = await reload();
                localStorage.setItem(DIRTY_KEY(String(user)), fingerprint(list));
                onMutated();
                setModal(null);
                setActive(null);
              } catch (reason: unknown) {
                setError(reason instanceof Error ? reason.message : "Could not abandon the project.");
              } finally {
                setBusy(false);
              }
            })();
          }}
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
            data-note-surface="project-modal-ongoing"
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

      <DebugNotesSlot />
    </main>
  );
}

function ProjectDeckResult({ row, onClose, onContinue }: {
  row: LibrarySession;
  onClose: () => void;
  onContinue: () => void;
}) {
  const outcome = row.draft?.launchOutcome;
  const margin = row.subject.margin ?? 0;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="project-modal project-modal--deck-result" aria-labelledby="project-deck-result-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="project-modal__header">
        <h2 id="project-deck-result-title">Launch Roll Results</h2>
        <button type="button" className="project-modal__close" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <div className="project-modal__body">
        <p>{projectLabel(row)}</p>
        {outcome && <p>{outcome.successes} successes · Difficulty {outcome.difficulty} · Original margin {outcome.margin}</p>}
        <p>{row.subject.result} · Final margin {margin >= 0 ? `+${margin}` : margin}</p>
      </div>
      <footer className="project-modal__actions">
        <button type="button" className="project-modal__btn project-modal__btn--gold" onClick={onContinue}>Continue</button>
      </footer>
    </dialog>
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
  const [selectValue, setSelectValue] = useState("");
  useEffect(() => {
    setRows([...(row.draft?.stakeRows ?? [])]);
  }, [row.draft?.stakeRows]);
  const required = requiredStake(draft, margin);
  const paid = sumStake(rows);
  const canLaunch = stakeRequirementsMet({ ...draft, stakeRows: rows }, margin);
  const scopeHexes = Math.max(0, Math.floor(Number(draft.scope) || 0));
  const viewerKey = storyteller ? null : isCharacterKey(user) ? user : null;
  const pcAdvantages = viewerKey ? snapshot?.advantages?.[viewerKey] ?? [] : [];
  const coterieAdvantages = snapshot?.advantages?.coterie ?? [];
  const resultLabel = String(row.subject.result || "Win").trim() || "Win";
  const resultLine = `${resultLabel.toUpperCase()} ${margin >= 0 ? `+${margin}` : String(margin)}`;
  const goalText = draft.goal.trim() || "—";
  const ownerKey = row.charKey;
  // Owner stakes in the editor above — never count them as a "contributor" here.
  const otherPcKeys = draft.pcContributors
    .filter(isCharacterKey)
    .filter((key) => key !== ownerKey);
  const allContributorsPaid =
    otherPcKeys.every((key) => sourcePaid(rows, key)) &&
    draft.otherContributors.every((contributor) => sourcePaid(rows, contributor));

  const saveRows = async (next: ProjectStakeRow[]) => {
    setRows(next);
    onBusy(true);
    onError(null);
    try {
      await patchProject(row.id, join.role, join.token, { stakeRows: next });
      await onRefresh();
    } catch (reason: unknown) {
      setRows(rows);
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
      qty: 0,
    };
    next[index] = { ...current, ...patch };
    void saveRows(next);
  };

  const removeRow = (index: number) => {
    void saveRows(rows.filter((_, i) => i !== index));
  };

  /** X clears qty to 0; X again on an empty row removes it. */
  const clearOrRemoveRow = (index: number) => {
    const current = rows[index];
    if (!current) return;
    if (current.qty > 0) {
      upsertPcRow(index, { qty: 0 });
      return;
    }
    removeRow(index);
  };

  const usedAdvantages = new Set(rows.map(stakeAdvantageKey));
  const advantageRow = (value: string) => {
    const parsed = parseAdvantageOptionValue(value);
    return { ...parsed, source: parsed.source === "coterie" ? "coterie" : viewerKey || row.charKey, qty: 0 };
  };
  const advantageAlreadyUsed = (value: string) => usedAdvantages.has(stakeAdvantageKey(advantageRow(value)));
  const addAdvantageRow = (value: string) => {
    setSelectValue("");
    if (!viewerKey || !value || busy || advantageAlreadyUsed(value)) return;
    void saveRows([...rows, advantageRow(value)]);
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

  const contributorEntries: {
    key: string;
    label: string;
    kind: "pc" | "other";
    paid: boolean;
    stakes: ProjectStakeRow[];
  }[] = [
    ...otherPcKeys.map((key) => ({
      key,
      label: characterLabel(key),
      kind: "pc" as const,
      paid: sourcePaid(rows, key),
      stakes: rows.filter((stake) => stake.source === key && stake.qty >= 1),
    })),
    ...draft.otherContributors
      .map((name) => name.trim())
      .filter(Boolean)
      .map((label) => ({
        key: `other:${label}`,
        label,
        kind: "other" as const,
        paid: sourcePaid(rows, label),
        stakes: rows.filter((stake) => stake.source === label && stake.qty >= 1),
      })),
  ];

  return (
    <div className="project-modal-backdrop" role="presentation">
      <div
        className="project-modal project-modal--roomy project-modal--stake"
        data-note-surface="project-modal-stake"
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
          <p className="project-ready-goal">{goalText}</p>

          <div className="project-stake-hexes" aria-label={`Scope ${scopeHexes}`}>
            {Array.from({ length: scopeHexes }, (_, index) => (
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

          <p className="project-stake-result">{resultLine}</p>

          <div className="project-stake-meter" aria-label="Stake totals">
            <div className="project-ready-rewards-heading"><span className="project-ready-rewards-label">Stake</span></div>
            <div className="project-stake-meter__row">
              <span className="project-stake-meter__min-label">Minimum Required:</span>
              <span className="project-stake-meter__min-value">{required}</span>
              <span className="project-stake-meter__committed-label">Committed:</span>
              <span className="project-stake-meter__committed-value">{paid}</span>
            </div>
          </div>

          {!storyteller && viewerKey ? (
            <div className="project-stake-editor">
              {viewerRows.map(({ rowItem, index }) => {
                const free = resolveStakeAdvantageFree(
                  rowItem,
                  pcAdvantages,
                  coterieAdvantages,
                );
                // Show available free dots (at least one empty slot so a 0-qty row is visible).
                const maxDots =
                  free != null ? Math.max(free, rowItem.qty, 1) : Math.max(rowItem.qty, 1);
                const coterie = rowItem.source === "coterie";
                return (
                  <div key={`${rowItem.source}:${rowItem.name}:${rowItem.focus}:${index}`} className={`project-stake-commit-row ${rowItem.qty > 0 ? "has-stake" : "is-empty"}`}>
                    <span
                      className={`project-stake-commit-row__label${coterie ? " is-coterie" : ""}`}
                    >
                      {stakeRowDisplayLabel(rowItem)}
                    </span>
                    <StakeDotLine
                      qty={rowItem.qty}
                      max={maxDots}
                      coterie={coterie}
                      disabled={busy || (free != null && free <= 0 && rowItem.qty <= 0)}
                      onSetQty={(qty) => {
                        const capped =
                          free != null ? Math.min(Math.max(0, qty), free) : Math.max(0, qty);
                        upsertPcRow(index, { qty: capped });
                      }}
                    />
                    <button
                      type="button"
                      className="project-stake-commit-row__clear"
                      disabled={busy}
                      aria-label={rowItem.qty > 0 ? "Clear stake quantity" : "Remove stake row"}
                      onClick={() => clearOrRemoveRow(index)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
              <select
                className="project-stake-select"
                value={selectValue}
                disabled={busy}
                aria-label="Add advantage stake"
                onChange={(event) => {
                  const value = event.target.value;
                  setSelectValue(value);
                  if (value) addAdvantageRow(value);
                }}
              >
                <AdvantageSelectOptions
                  pcAdvantages={pcAdvantages}
                  coterieAdvantages={coterieAdvantages}
                  isDisabled={advantageAlreadyUsed}
                />
              </select>
            </div>
          ) : null}

          {storyteller && draft.otherContributors.length > 0 ? (
            <div className="project-stake-editor project-stake-editor--storyteller">
              {draft.otherContributors.map((contributor) => {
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
          ) : null}

          {contributorEntries.length > 0 ? (
            <div className="project-stake-contributors">
              <div className="project-stake-contributors__header">
                <span className="project-stake-contributors__heading">Contributors:</span>
                {!allContributorsPaid && <p className="project-stake-warning">All contributors must stake at least once.</p>}
              </div>
              <ul className="project-stake-contributors__list">
                {contributorEntries.map((entry) => (
                  <li key={entry.key} className="project-stake-contributors__item">
                    <span
                      className={
                        entry.kind === "pc"
                          ? "project-stake-contributors__name project-stake-contributors__name--pc"
                          : "project-stake-contributors__name project-stake-contributors__name--other"
                      }
                    >
                      {entry.label}:
                    </span>
                    {!entry.paid ? (
                      <span
                        className="project-stake-contributors__empty"
                        aria-label="Has not staked yet"
                      />
                    ) : (
                      <span className="project-stake-contributors__stakes">
                        {entry.stakes.map((stake, stakeIndex) => (
                          <span
                            key={`${stake.name}:${stake.focus}:${stakeIndex}`}
                            className="project-stake-contributors__stake"
                          >
                            <span className="project-stake-contributors__stake-label">
                              {stakeRowDisplayLabel(stake)}
                            </span>
                            <StakeDotLine
                              qty={stake.qty}
                              max={Math.max(stake.qty, 1)}
                              coterie={stake.source === "coterie"}
                              interactive={false}
                            />
                          </span>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

        </div>
        <footer className="project-modal__actions">
          {canLaunch ? (
            <button
              type="button"
              className="project-modal__btn project-modal__btn--gold project-stake-launch"
              disabled={busy}
              onClick={() => void onLaunch()}
            >
              Launch
            </button>
          ) : null}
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
  const storytellerControls =
    isStoryteller(user) && !allowPlayerActions && draft.launchOutcome != null;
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
  const draftDifficulty = draft.difficulty ?? 0;
  const retryDifficultyBonus = draft.retryDifficultyBonus ?? 0;
  const difficulty = draftDifficulty + retryDifficultyBonus;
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

  const stResetRoll = async () => {
    if (busy) return;
    onBusy(true);
    onError(null);
    try {
      await projectAction(row.id, join.role, join.token, "st-reset-roll");
      await onRefresh();
      onClose();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not reset the Launch roll.");
    } finally {
      onBusy(false);
    }
  };

  const stSetOutcome = async (payload: {
    outcome: LaunchRollOutcome;
    difficulty: number;
    retryDifficultyBonus: number;
  }) => {
    if (busy) return;
    onBusy(true);
    onError(null);
    try {
      await projectAction(row.id, join.role, join.token, "st-set-outcome", {
        outcome: payload.outcome,
        difficulty: payload.difficulty,
        retryDifficultyBonus: payload.retryDifficultyBonus,
      });
      await onRefresh();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not update the Launch outcome.");
      throw reason instanceof Error ? reason : new Error(String(reason));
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
      draftDifficulty={draftDifficulty}
      retryDifficultyBonus={retryDifficultyBonus}
      busy={busy}
      allowPlayerActions={allowPlayerActions}
      storytellerControls={storytellerControls}
      initialOutcome={draft.launchOutcome ?? null}
      onRecordRoll={allowPlayerActions ? (outcome) => recordRoll(outcome) : undefined}
      onConfirm={(outcome) => void runAction("confirm", outcome)}
      onRetry={(outcome) => void runAction("retry", outcome)}
      onAbandon={(outcome) => void runAction("abandon", outcome)}
      onComplicate={(outcome) => void runAction("complicate", outcome)}
      onClose={onClose}
      onStReset={storytellerControls ? () => stResetRoll() : undefined}
      onStSetOutcome={storytellerControls ? (payload) => stSetOutcome(payload) : undefined}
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
  retryBonus,
}: {
  cardType:
    | "draft"
    | "submitted"
    | "roll"
    | "stake"
    | "complications"
    | "complications-waiting"
    | "complications-failed"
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
  retryBonus?: number;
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
  const showRetry = Boolean(retryBonus && retryBonus > 0);
  return (
    <button
      type="button"
      className={`project-card ${typeClass}${pulse ? " project-card--attention" : ""}${
        ownerColor ? " project-card--owner-tint" : ""
      }${showRetry ? " project-card--retry-bonus" : ""}`}
      style={Object.keys(style).length > 0 ? style : undefined}
      onClick={onClick}
    >
      <span className="project-card-top-banner">{banner}</span>
      <span className="project-card-icon-wrap">
        <img src={icon} alt="" />
        {showRetry ? (
          <span className="project-card-retry-badge" aria-label={`Difficulty +${retryBonus}`}>
            +{retryBonus} Diff
          </span>
        ) : null}
      </span>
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
  const [goalPulse, setGoalPulse] = useState(false);
  const [otherContributorsText, setOtherContributorsText] = useState(() =>
    (row.draft ?? emptyProjectDraft("", row.charKey)).otherContributors.join(", "),
  );
  const stEdit = storyteller && mode === "submitted";
  const canEditTitle = (mode === "draft" && !storyteller) || stEdit;
  const roomy = mode === "draft" || mode === "ready" || stEdit;
  const contributorCount = draft.pcContributors.length + draft.otherContributors.length;

  useEffect(() => {
    let next = row.draft ?? emptyProjectDraft("", row.charKey);
    const day = snapshot?.presentDay;
    // ST submitted form: default Start to the chronicle present-day clock when unset.
    // Never keep a start after present day — projects cannot begin in the future.
    if (stEdit && day) {
      if (!next.startDate) {
        next = {
          ...next,
          startDate: { year: day.year, month: day.month, day: day.day },
        };
      } else if (compareProjectDates(next.startDate, day) > 0) {
        next = {
          ...next,
          startDate: { year: day.year, month: day.month, day: day.day },
        };
      }
    }
    setDraft(next);
    setOtherContributorsText(next.otherContributors.join(", "));
    setEditingTitle(false);
    setGoalPulse(false);
  }, [row, stEdit, snapshot?.presentDay?.year, snapshot?.presentDay?.month, snapshot?.presentDay?.day]);

  // If the chronicle snapshot arrives after the modal is already open, fill / clamp Start.
  useEffect(() => {
    if (!stEdit || !snapshot?.presentDay) return;
    const day = snapshot.presentDay;
    setDraft((current) => {
      if (!current.startDate) {
        return {
          ...current,
          startDate: { year: day.year, month: day.month, day: day.day },
        };
      }
      if (compareProjectDates(current.startDate, day) > 0) {
        return {
          ...current,
          startDate: { year: day.year, month: day.month, day: day.day },
        };
      }
      return current;
    });
  }, [stEdit, snapshot?.presentDay?.year, snapshot?.presentDay?.month, snapshot?.presentDay?.day]);

  const pcSlice = snapshot?.pcs?.[row.charKey];
  const pcSkills = pcSlice?.skills;
  const skills = [...V5_SKILLS]
    .map((skill) => {
      const value = pcSkills?.[skill] ?? 0;
      // Optional specialties degrade gracefully when the snapshot omits them.
      const specialties = skillSpecialtiesFor(pcSlice, skill);
      return { skill, value, label: formatSkillLabel(skill), specialties };
    })
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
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
          mode === "ready" ? "project-modal--ready-player" : "",
          mode === "ready" && storyteller ? "project-modal--ready-st" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        data-note-surface={`project-modal-${mode}`}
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
            <aside
              className="project-modal__review-banner project-modal__review-banner--pulse"
              aria-label="Storyteller review notes"
            >
              <p>{draft.reviewNotes}</p>
            </aside>
          )}
          {stEdit && draft.forReview.trim() && (
            <aside
              className="project-modal__review-banner project-modal__review-banner--pulse"
              aria-label="Player review notes"
            >
              <p>{draft.forReview}</p>
            </aside>
          )}

          {stEdit && (
            <section className="project-modal__section">
              <label className="project-modal__field project-modal__field--goal-ready">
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
                    placeholder='Use this section to draft ideas or incomplete plans, anything you like. (The Storyteller is not shown with these.) You can "SAVE" this Project at any time; it will remain in your "Draft Projects" section, where you can return to it later.'
                    onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                  />
                </label>
              </section>
              <section className="project-modal__section">
                <label
                  className={[
                    "project-modal__field project-modal__field--goal",
                    draft.goal.trim() ? "" : "project-modal__field--required",
                    goalPulse ? "project-modal__field--goal-pulse" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span>Goal</span>
                  <input
                    type="text"
                    value={draft.goal}
                    disabled={busy}
                    placeholder="REQUIRED: What is the Goal of this Project?"
                    onAnimationEnd={(event) => {
                      if (event.animationName.includes("goal-pulse-once")) setGoalPulse(false);
                    }}
                    onChange={(event) => setDraft({ ...draft, goal: event.target.value })}
                  />
                </label>
              </section>
              <section className="project-modal__section">
                <div className="project-modal__row project-modal__row--3">
                  <label className="project-modal__field">
                    <span>Proposed Traits</span>
                    <textarea
                      rows={4}
                      value={draft.proposedTraits}
                      disabled={busy}
                      placeholder="(Optional) Suggest which Skill + Advantage should form the Launch roll."
                      onChange={(event) => setDraft({ ...draft, proposedTraits: event.target.value })}
                    />
                  </label>
                  <label className="project-modal__field">
                    <span>Proposed Stake</span>
                    <textarea
                      rows={4}
                      value={draft.proposedStake}
                      disabled={busy}
                      placeholder="(Optional) Describe other Advantages you (or the coterie) possesses that might be used to meet the required stake, if the Launch roll Advantage is insufficient."
                      onChange={(event) => setDraft({ ...draft, proposedStake: event.target.value })}
                    />
                  </label>
                  <label className="project-modal__field">
                    <span>Proposed Rewards</span>
                    <textarea
                      rows={4}
                      value={draft.proposedRewards}
                      disabled={busy}
                      placeholder="(Optional) Suggest how the Project Goal might be translated into mechanical benefits, such as new Advantages."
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
                    placeholder={`Describe anything that might affect the Launch roll or Project stake:
• Whether you intend to start this Project during a Memoriam.
• If you are taking advantage of any relevant Site or District Aspects.
• If others (PCs or NPCs) have agreed to assist you with this Project.
• Any other relevant details the Storyteller should know about.`}
                    onChange={(event) => setDraft({ ...draft, launchNotes: event.target.value })}
                  />
                </label>
              </section>
            </>
          )}

          {mode === "submitted" && !storyteller && (
            <section className="project-modal__section">
              <p className="project-ready-goal">{draft.goal || "—"}</p>
              {(draft.proposedStake || draft.proposedTraits || draft.proposedRewards) && (
                <div className="project-modal__proposals-plain">
                  <div>
                    <span>Proposed Traits</span>
                    <p>{draft.proposedTraits || "—"}</p>
                  </div>
                  <div>
                    <span>Proposed Stake</span>
                    <p>{draft.proposedStake || "—"}</p>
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

          {mode === "ready" && (
            <ReadyLaunchPanel
              draft={draft}
              ownerKey={row.charKey}
              end={end}
              skills={skills}
              advantages={advantages}
              coterieAdvantages={coterieAdvantages}
              busy={busy}
              interactive={!storyteller}
              showReview={!storyteller}
              onLaunch={onLaunchRoll}
              onForReviewChange={(value) => setDraft({ ...draft, forReview: value })}
            />
          )}

          {stEdit && (
            <>
              <section className="project-modal__section">
                <div className="project-modal__proposals-plain">
                  <div>
                    <span>Proposed Traits</span>
                    <p>{draft.proposedTraits || "—"}</p>
                  </div>
                  <div>
                    <span>Proposed Stake</span>
                    <p>{draft.proposedStake || "—"}</p>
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
                    <WheelNumberInput
                      min={1}
                      value={draft.incrementNum}
                      disabled={busy}
                      onChange={(next) =>
                        setDraft({
                          ...draft,
                          incrementNum: Math.max(1, next ?? 0),
                        })
                      }
                    />
                  </label>
                  <label className="project-modal__field project-modal__field--shrink">
                    <span>Start Date</span>
                    <StartDatePicker
                      value={draft.startDate}
                      disabled={busy}
                      maxDate={snapshot?.presentDay ?? null}
                      onChange={(startDate) => setDraft({ ...draft, startDate })}
                    />
                  </label>
                  <div className="project-modal__plain project-modal__plain--compact">
                    <span>End Date</span>
                    <p>{formatShortDate(end)}</p>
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
                    <WheelNumberInput
                      value={draft.scope}
                      disabled={busy}
                      onChange={(scope) =>
                        setDraft({
                          ...draft,
                          scope,
                          difficulty: scope === null ? draft.difficulty : scope + 2,
                        })
                      }
                    />
                  </label>
                  <label className="project-modal__field project-modal__field--num">
                    <span>Diff</span>
                    <WheelNumberInput
                      value={draft.difficulty}
                      disabled={busy}
                      onChange={(difficulty) => setDraft({ ...draft, difficulty })}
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
                      {skills.map(({ skill, value, label, specialties }) => {
                        const specialtySuffix =
                          specialties.length > 0
                            ? ` (${specialties.join(", ")})`
                            : "";
                        return (
                          <option
                            key={skill}
                            value={skill}
                            style={skillOptionStyle(value)}
                          >
                            {value >= 4 ? label.toUpperCase() : label} ({value})
                            {specialtySuffix}
                          </option>
                        );
                      })}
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
                    value={otherContributorsText}
                    disabled={busy}
                    aria-label="Other contributors"
                    placeholder="Other Contributors (spaces and commas OK)"
                    onChange={(event) => {
                      const text = event.target.value;
                      setOtherContributorsText(text);
                      setDraft({
                        ...draft,
                        otherContributors: text
                          .split(",")
                          .map((part) => part.trim())
                          .filter(Boolean),
                      });
                    }}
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
                      onChange={(event) =>
                        setDraft({ ...draft, rewards: withLineBullets(event.target.value) })
                      }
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
                disabled={busy}
                onClick={() => {
                  if (!draft.goal.trim()) {
                    setGoalPulse(false);
                    window.requestAnimationFrame(() => setGoalPulse(true));
                    return;
                  }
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
                  });
                }}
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
            <HoldButton
              label="Withdraw"
              tone="gold"
              disabled={busy}
              onComplete={() =>
                void run(async () => {
                  await projectAction(row.id, join.role, join.token, "withdraw");
                  onClose();
                })
              }
            />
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
              <HoldButton
                label="Withdraw"
                tone="gold"
                disabled={busy}
                onComplete={() =>
                  void run(async () => {
                    await projectAction(row.id, join.role, join.token, "withdraw");
                    onClose();
                  })
                }
              />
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
            <HoldButton
              label="Withdraw"
              tone="gold"
              disabled={busy}
              onComplete={() =>
                void run(async () => {
                  await projectAction(row.id, join.role, join.token, "withdraw");
                  onClose();
                })
              }
            />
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

function ReadyContributorsStrip({
  draft,
  ownerKey,
}: {
  draft: ProjectDraft;
  ownerKey: CharacterKey;
}) {
  const pcs = draft.pcContributors
    .filter(isCharacterKey)
    .filter((key) => key !== ownerKey)
    .map((key) => ({ key, label: characterLabel(key), kind: "pc" as const }));
  const npcs = draft.otherContributors
    .map((name) => name.trim())
    .filter(Boolean)
    .map((label, index) => ({ key: `npc:${index}:${label}`, label, kind: "npc" as const }));
  const people = [...pcs, ...npcs];
  if (people.length === 0) return null;

  return (
    <div className="project-ready-contributors">
      <span className="project-ready-tiny-label">Contributing:</span>
      {people.map((person, index) => (
        <span key={person.key} className="project-ready-contributors__item">
          {index > 0 ? (
            <span className="contributor-divider" aria-hidden="true">
              ◆
            </span>
          ) : null}
          <span
            className={
              person.kind === "npc" ? "contributor contributor-npc" : "contributor contributor-pc"
            }
          >
            {person.label}
          </span>
        </span>
      ))}
    </div>
  );
}

function ReadyLaunchPanel({
  draft,
  ownerKey,
  end: endIn,
  skills,
  advantages,
  coterieAdvantages,
  busy,
  interactive = true,
  showReview = true,
  onLaunch,
  onForReviewChange,
}: {
  draft: ProjectDraft;
  ownerKey: CharacterKey;
  end: ReturnType<typeof endDateFrom>;
  skills: readonly { skill: string; value: number; label: string }[];
  advantages: readonly { name: string; focus: string; label: string; free: number }[];
  coterieAdvantages: readonly { name: string; focus: string; label: string; free: number }[];
  busy: boolean;
  /** Player can click Launch; Storyteller sees a non-interactive pool strip. */
  interactive?: boolean;
  showReview?: boolean;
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

      <ReadyContributorsStrip draft={draft} ownerKey={ownerKey} />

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

      {interactive ? (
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
      ) : (
        <div className="project-launch-pool project-launch-pool--static" aria-label="Launch pool">
          <span className="project-launch-pool__fit">
            <span className="project-launch-trait">{skillName}</span>
            <span className="project-launch-trait-dots">
              {skillDots}
              {draft.specialty ? <span className="project-launch-specialty-dot">•</span> : null}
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
        </div>
      )}

      {showReview && !draft.isFinalDecision ? (
        <>
          <hr className="project-modal__ready-break" />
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
        </>
      ) : null}
    </section>
  );
}

export function readProjectDirty(user: CompanionUser, rows: LibrarySession[]): boolean {
  const fp = fingerprint(rows);
  if (!fp) return false;
  const baseline = localStorage.getItem(DIRTY_KEY(String(user)));
  return baseline !== fp;
}

export {hubHref};
