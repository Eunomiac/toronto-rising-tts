/**
 * Storyteller overview board sections (pin 39).
 */

import { isCharacterKey } from "./identity";
import { endDateFrom, isCompletedProject, type LibrarySession } from "./sessions";
import { isNpcLibrarySession } from "./storytellerAdminTypes";
import { compareProjectDates, normalizeProjectStage, type ProjectDate } from "../worker/sessions";

function isNpcRow(row: LibrarySession): boolean {
  return isNpcLibrarySession(row) || row.charKey === "npc";
}

/** Stake phase counts as Active when an NPC (non-PC) is contributing. */
export function stakeHasNpcContributor(row: LibrarySession): boolean {
  const draft = row.draft;
  if (!draft) return false;
  if (draft.otherContributors.some((name) => name.trim())) return true;
  return (draft.stakeRows ?? []).some((stake) => {
    const source = stake.source.trim();
    if (!source || source === "coterie") return false;
    return !isCharacterKey(source);
  });
}

/** Active PC Projects: submitted / for-review / complications, or stake with an NPC contributor. */
export function isActivePcOverviewProject(row: LibrarySession): boolean {
  if (row.kind !== "project-launch") return false;
  if (isNpcRow(row)) return false;
  if (row.status === "abandoned") return false;
  const stage = normalizeProjectStage(row.stage);
  if (stage === "submitted" || stage === "for-review" || stage === "complications") return true;
  if (stage === "stake" || stage === "storyteller-finish") return stakeHasNpcContributor(row);
  return false;
}

function daysBetween(a: ProjectDate, b: ProjectDate): number {
  const aUtc = Date.UTC(a.year, a.month - 1, a.day);
  const bUtc = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((aUtc - bUtc) / (24 * 60 * 60 * 1000));
}

/** Finished ongoing stays on the Ongoing strip until end date is more than 14 days before present. */
export function finishedOngoingWithinTwoWeeks(
  row: LibrarySession,
  presentDay: ProjectDate | null | undefined,
): boolean {
  if (row.status !== "finished") return false;
  const stage = normalizeProjectStage(row.stage);
  if (stage !== "ongoing") return false;
  if (!presentDay || !row.draft) return false;
  const end = endDateFrom(row.draft);
  if (!end) return false;
  return daysBetween(presentDay, end) <= 14;
}

/**
 * Ongoing PC Projects: open+ongoing, plus finished+ongoing whose end date is still
 * within two weeks of the in-game present (including future ends).
 */
export function isOngoingPcOverviewProject(
  row: LibrarySession,
  presentDay: ProjectDate | null | undefined,
): boolean {
  if (row.kind !== "project-launch") return false;
  if (isNpcRow(row)) return false;
  if (row.status === "abandoned") return false;
  const stage = normalizeProjectStage(row.stage);
  if (stage !== "ongoing") return false;
  if (row.status === "open") return true;
  return finishedOngoingWithinTwoWeeks(row, presentDay);
}

export function isNpcOverviewProject(row: LibrarySession): boolean {
  return row.kind === "project-launch" && isNpcRow(row) && row.status !== "abandoned";
}

export function sortActiveBySeniority(list: readonly LibrarySession[]): LibrarySession[] {
  return [...list].sort((a, b) => {
    const aAt = a.stageEnteredAt ?? a.createdAt ?? 0;
    const bAt = b.stageEnteredAt ?? b.createdAt ?? 0;
    if (aAt !== bAt) return aAt - bAt;
    return a.id.localeCompare(b.id);
  });
}

export function sortOngoingByEndDate(
  list: readonly LibrarySession[],
  presentDay?: ProjectDate | null,
): LibrarySession[] {
  return [...list].sort((a, b) => {
    const aDone = isCompletedProject(a, presentDay) ? 1 : 0;
    const bDone = isCompletedProject(b, presentDay) ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    const aEnd = a.draft ? endDateFrom(a.draft) : null;
    const bEnd = b.draft ? endDateFrom(b.draft) : null;
    if (aEnd && bEnd) {
      const cmp = compareProjectDates(aEnd, bEnd);
      if (cmp !== 0) return cmp;
    } else if (aEnd && !bEnd) return -1;
    else if (!aEnd && bEnd) return 1;
    return (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id);
  });
}

/** Stable NPC strip: creation order only (stage changes must not reshuffle). */
export function sortNpcByCreation(list: readonly LibrarySession[]): LibrarySession[] {
  return [...list].sort((a, b) => {
    const cmp = (a.createdAt ?? 0) - (b.createdAt ?? 0);
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });
}

export function partitionStorytellerOverview(
  projects: readonly LibrarySession[],
  presentDay: ProjectDate | null | undefined,
): {
  active: LibrarySession[];
  ongoing: LibrarySession[];
  npc: LibrarySession[];
} {
  const active = sortActiveBySeniority(projects.filter(isActivePcOverviewProject));
  const ongoing = sortOngoingByEndDate(
    projects.filter((row) => isOngoingPcOverviewProject(row, presentDay)),
    presentDay,
  );
  const npc = sortNpcByCreation(projects.filter(isNpcOverviewProject));
  return { active, ongoing, npc };
}
