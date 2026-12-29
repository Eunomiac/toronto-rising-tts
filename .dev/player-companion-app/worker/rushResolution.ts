import {
  applyRushDieBonus,
  applyRushSuccess,
  launchWasCriticalWin,
  resolveRushKind,
  rushDieBonus,
  rushUnlockFor,
  type RushAttempt,
  type RushDieRoll,
} from "../src/rushRoll";
import { applyRushDamage } from "./rushDamage";
import { createStorytellerNotice } from "./storytellerNotices";
import {
  broadcastType,
  type BroadcastType,
  CHARACTER_LABEL,
  CHARACTER_SEAT_COLOR,
  endDateFrom,
  formatProjectShortDate,
  isCharacterKey,
  isCompletedProject,
  remainingProjectDie,
  sessionOwnerLabel,
  type CharacterKey,
  type ProjectBroadcastEvent,
  type ProjectDate,
  type SessionRecord,
} from "./sessions";

function rusherLabel(key: CharacterKey): string {
  return CHARACTER_LABEL[key] ?? key;
}

function noticeText(session: SessionRecord, attempt: RushAttempt, stakeLines: string[]): string | null {
  const rusher = rusherLabel(attempt.rusherKey);
  const title = session.draft?.title || session.draft?.goal || "Project";
  const owner = sessionOwnerLabel(session);
  if (attempt.kind === "failWin" || attempt.kind === "failCritical") {
    const outcome = attempt.collapsed ? " The Project collapsed and is now Abandoned."
      : attempt.kind === "failCritical" ? " The Critical Win protects the Project from collapse." : "";
    return [
      `${rusher} failed to Rush ${owner}'s '${title}' Project for ${Math.abs(attempt.delta ?? 0)} damage.${outcome}`,
      ...stakeLines,
      "○ marks lost Stake. Apply Background losses on the character sheets.",
    ].join("\n");
  }
  if (attempt.kind === "advance") {
    return `${rusher} Rushed ${owner}'s '${title}' Project. Project Resolution Advanced from ${formatProjectShortDate(attempt.originalEndDate)} to ${formatProjectShortDate(attempt.newEndDate)}.`;
  }
  if (attempt.kind === "complete") {
    return `${rusher} Rushed ${owner}'s '${title}' Project to completion on ${formatProjectShortDate(attempt.completedOn)}.`;
  }
  return null;
}

function broadcastFor(
  session: SessionRecord,
  attempt: RushAttempt,
  stakeLines: string[],
): ProjectBroadcastEvent | null {
  const draft = session.draft;
  if (!draft || !attempt.kind || attempt.kind === "tie") return null;
  const title = draft.title.trim() || draft.goal.trim() || "Project";
  const ownerLabel = sessionOwnerLabel(session);
  const base = {
    id: `${session.id}:${attempt.kind}:${Date.now()}`,
    sessionId: session.id,
    ownerKey: session.charKey,
    rusherKey: attempt.rusherKey,
    rusherLabel: rusherLabel(attempt.rusherKey),
    ownerLabel,
    title,
    rewards: draft.rewards,
    createdAt: Date.now(),
  };
  if (attempt.kind === "failWin" || attempt.kind === "failCritical") {
    return {
      ...base,
      kind: "rushFailure",
      delta: attempt.delta ?? 0,
      stakeLines,
    };
  }
  if (attempt.kind === "advance") {
    return {
      ...base,
      kind: "rushAdvance",
      originalDie: attempt.originalDie ?? 0,
      newDie: attempt.newDie ?? 0,
      originalEndDateLabel: formatProjectShortDate(attempt.originalEndDate),
      newEndDateLabel: formatProjectShortDate(attempt.newEndDate),
    };
  }
  return {
    ...base,
    kind: "rushCompleted",
    completedOnLabel: formatProjectShortDate(attempt.completedOn),
  };
}

export function canActorRush(session: SessionRecord, actor: string): boolean {
  if (session.kind !== "project-launch" || session.status !== "open") return false;
  if (session.stage !== "ongoing") return false;
  if (!session.draft) return false;
  if (actor === session.charKey) return true;
  return Boolean(rushUnlockFor(session.draft, actor));
}

export function recordRushGoal(
  session: SessionRecord,
  actor: CharacterKey,
  goal: RushDieRoll,
): SessionRecord {
  const draft = session.draft;
  if (!draft) return session;
  return {
    ...session,
    draft: {
      ...draft,
      rushAttempt: {
        rusherKey: actor,
        modifier: 0,
        confirmed: false,
        goal,
        die: null,
        delta: null,
        kind: null,
        originalEndDate: endDateFrom(draft),
        newEndDate: null,
        originalDie: null,
        newDie: null,
        completedOn: null,
      },
    },
  };
}

/** Live chronicle day wins. Local debug may fall back to the offline fixture day. */
export function resolveRushPresentDay(
  chronicleDay: ProjectDate | null | undefined,
  localFallback: ProjectDate | null | undefined,
): ProjectDate | null {
  return chronicleDay ?? localFallback ?? null;
}

export function recordRushDie(
  session: SessionRecord,
  die: RushDieRoll,
  presentDay: ProjectDate,
  random: () => number = Math.random,
): SessionRecord {
  const draft = session.draft;
  const attempt = draft?.rushAttempt;
  if (!draft || !attempt?.goal || attempt.die) return session;
  const scoredDie = applyRushDieBonus(die, rushDieBonus(draft));
  const delta = attempt.goal.successes - scoredDie.successes;
  const critical = launchWasCriticalWin(draft, session.subject.result);
  let nextDraft = draft;
  let originalDie = remainingProjectDie(draft, presentDay);
  let newDie = originalDie;
  let originalEndDate = endDateFrom(draft);
  let newEndDate = originalEndDate;
  let completedOn: ProjectDate | null = null;
  let stakeLines: string[] = [];
  let collapsed = false;
  if (delta < 0) {
    const owner = isCharacterKey(session.charKey) ? session.charKey : sessionOwnerLabel(session);
    const damage = applyRushDamage(draft, owner, attempt.rusherKey, -delta, random);
    nextDraft = damage.draft;
    stakeLines = damage.lines;
    collapsed = !critical && nextDraft.stakeRows.length === 0;
    if (collapsed) stakeLines.push("Project Collapsed!");
  } else if (delta > 0) {
    const applied = applyRushSuccess(draft, delta, presentDay);
    nextDraft = applied.draft;
    originalDie = applied.originalDie;
    newDie = applied.newDie;
    originalEndDate = applied.originalEndDate;
    newEndDate = applied.newEndDate;
    if (applied.completed) completedOn = presentDay;
  }
  const kind = resolveRushKind(delta, critical, newDie);
  const settled: RushAttempt = {
    ...attempt,
    die: scoredDie,
    delta,
    kind,
    ...(collapsed ? { collapsed: true } : {}),
    originalEndDate,
    newEndDate,
    originalDie,
    newDie,
    completedOn,
  };
  const nextSession: SessionRecord = {
    ...session,
    ...(collapsed ? { stage: "abandoned", status: "abandoned" } : {}),
    draft: { ...nextDraft, rushAttempt: settled },
  };
  const notices = [noticeText(nextSession, settled, stakeLines)];
  if (kind === "advance" && draft.endDateOverride) {
    notices.push(`The Rush cleared the manual end date of ${formatProjectShortDate(draft.endDateOverride)} for '${draft.title || draft.goal}'. The new calculated end date is ${formatProjectShortDate(newEndDate)}.`);
  }
  const event = broadcastFor(nextSession, settled, stakeLines);
  for (const [index, text] of notices.entries()) {
    if (!text) continue;
    const created = createStorytellerNotice(nextSession, {
      id: `${event?.id}:notice:${index}`,
      literal: true,
      text,
    }, [nextSession]);
    if (created) nextSession.storytellerNotices = [...(nextSession.storytellerNotices ?? []), created];
  }
  if (event) {
    nextSession.pendingBroadcasts = [...(session.pendingBroadcasts ?? []), event];
  }
  return nextSession;
}

export function confirmRush(session: SessionRecord): SessionRecord {
  const draft = session.draft;
  const attempt = draft?.rushAttempt;
  if (!draft || !attempt?.kind) return session;
  if (attempt.confirmed) return session;
  const unlocks = (draft.rushUnlocks ?? []).filter((row) => row.player !== attempt.rusherKey);
  return {
    ...session,
    draft: {
      ...draft,
      rushUnlocks: unlocks,
      rushDieBonus: rushDieBonus(draft) + (attempt.collapsed ? 0 : 1),
      rushAttempt: { ...attempt, confirmed: true },
    },
  };
}

export function completionBroadcastEvent(session: SessionRecord, presentDay: ProjectDate | null): ProjectBroadcastEvent | null {
  const draft = session.draft;
  if (!draft) return null;
  const end = endDateFrom(draft);
  return {
    id: `${session.id}:completed`,
    kind: "completed",
    sessionId: session.id,
    ownerKey: session.charKey,
    ownerLabel: sessionOwnerLabel(session),
    title: draft.title.trim() || draft.goal.trim() || "Project",
    rewards: draft.rewards,
    completedOnLabel: formatProjectShortDate(draft.endDateOverride ?? end ?? presentDay),
    createdAt: Date.now(),
  };
}

export type PendingProjectBroadcastCard = ProjectBroadcastEvent & {
  broadcastType: BroadcastType;
  cardId: string;
  charKey: string;
  color: string;
  playerLabel: string;
  label: string;
  roomId: string;
  rollId: string;
};

export function pendingProjectBroadcastEvents(
  list: readonly SessionRecord[],
  presentDay?: ProjectDate | null,
): PendingProjectBroadcastCard[] {
  const cards: PendingProjectBroadcastCard[] = [];
  for (const session of list) {
    if (session.kind !== "project-launch") continue;
    const color = isCharacterKey(session.charKey)
      ? CHARACTER_SEAT_COLOR[session.charKey]
      : (session.subject.color || "Black");
    const queued = session.pendingBroadcasts ?? [];
    const rushedComplete = queued.some((row) => row.kind === "rushCompleted");
    for (const event of queued) {
      cards.push({
        ...event,
        broadcastType: broadcastType(session.broadcastType),
        cardId: event.id,
        charKey: session.charKey,
        color,
        playerLabel: event.ownerLabel,
        label: event.title,
        roomId: event.id,
        rollId: event.id,
      });
    }
    if (
      presentDay
      && isCompletedProject(session, presentDay)
      && !rushedComplete
    ) {
      const completion = completionBroadcastEvent(session, presentDay);
      if (completion) {
        cards.push({
          ...completion,
          broadcastType: broadcastType(session.broadcastType),
          cardId: completion.id,
          charKey: session.charKey,
          color,
          playerLabel: completion.ownerLabel,
          label: completion.title,
          roomId: completion.id,
          rollId: completion.id,
        });
      }
    }
  }
  return cards;
}
