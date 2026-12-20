import type { QueuedProjectChange } from "../src/deck/engine/queueRules";
import { compareProjectDates, endDateFrom, remainingProjectDie, type ProjectDate, type ProjectDraft } from "./sessions";

const INCREMENT_UNITS = ["days", "weeks", "fortnights", "months", "seasons", "years", "decades"] as const;
const MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."];
type ProjectChange = Exclude<QueuedProjectChange, { op: "addStake" }>;

export function changeProjectDetails(draft: ProjectDraft, effect: ProjectChange, presentDay?: ProjectDate | null): ProjectDraft {
  switch (effect.op) {
    case "addDie":
      return { ...draft, projectDieModifier: (draft.projectDieModifier ?? 0) + (effect.amount ?? 0) };
    case "halveDie": {
      const remaining = remainingProjectDie(draft, presentDay);
      const delta = Math.floor(remaining / 2) - remaining;
      return { ...draft, projectDieModifier: (draft.projectDieModifier ?? 0) + delta };
    }
    case "stepUnit": {
      const position = draft.incrementUnit ? INCREMENT_UNITS.indexOf(draft.incrementUnit) : -1;
      return position > 0 ? { ...draft, incrementUnit: INCREMENT_UNITS[position - 1]! } : draft;
    }
    case "multiplyIncrement":
      return { ...draft, incrementNum: draft.incrementNum * (effect.amount ?? 1) };
    case "reduceScope":
    case "halveScope": {
      if (draft.scope == null) return draft;
      const next = effect.op === "reduceScope" ? draft.scope - 1 : Math.floor(draft.scope / 2);
      return next >= 1 ? { ...draft, scope: next } : draft;
    }
    case "unlockRush":
      return draft;
  }
}

function dateLabel(date: ProjectDate): string {
  return `${MONTHS[date.month - 1]} ${date.day}, ${date.year}`;
}

export function projectTimingBroadcast(
  before: ProjectDraft,
  after: ProjectDraft,
  effect: ProjectChange,
  actor: string,
  owner: string,
  existing?: string,
): string | undefined {
  const title = `${actor === owner ? "their" : `${owner}'s`} '${before.title || before.goal || "Untitled"}' Project`;
  if (effect.op === "reduceScope" || effect.op === "halveScope") {
    return before.scope === after.scope ? undefined
      : `${actor} reduced the Scope of ${title} from ${before.scope} to ${after.scope}. The Storyteller will revise the rewards.`;
  }
  const previousEnd = endDateFrom(before);
  const nextEnd = endDateFrom(after);
  const rush = effect.followUp === "rush";
  if (!previousEnd || !nextEnd) return rush ? `${actor} prepares to Rush ${title}.` : existing;
  const movement = compareProjectDates(nextEnd, previousEnd);
  if (movement === 0) return rush ? `${actor} prepares to Rush ${title}.` : undefined;
  return `${actor} ${movement > 0 ? "delayed" : "advanced"} ${title} from ${dateLabel(previousEnd)} to ${dateLabel(nextEnd)}${rush ? " and prepares to Rush it" : ""}.`;
}
