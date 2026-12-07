import {
  addsDuplicateStakeAdvantage, CHARACTER_LABEL, coerceStakeRows, isCharacterKey,
  isProjectContributor, lockedProjectPc, projectCommittedStake, projectContributorStake,
  requiredStake, sourceStakeQty, stakeAdvantageKey,
  type CharacterKey, type ProjectDraft, type ProjectStakeRow,
} from "./sessions";
import { matchLaunchAdvantage, parseAdvantageOptionValue } from "../src/launchRoll";
import type { ChronicleSnapshot } from "../src/chronicleSnapshot";

/** Commit the rolled Advantage once when an ordinary Win enters the Stake phase. */
export function withAutomaticLaunchStake(
  draft: ProjectDraft,
  owner: CharacterKey,
  margin: number,
  advantages?: ChronicleSnapshot["advantages"],
): ProjectDraft {
  const selected = parseAdvantageOptionValue(draft.launchAdvantage);
  if (!selected.name) return draft;
  const source = selected.source === "coterie" ? "coterie" : owner;
  const availableAdvantages = advantages?.[source];
  const recordedFree = (draft.launchOutcome ?? draft.reviewLaunchOutcome)?.pool?.advDots;
  const matchingAdvantage = availableAdvantages && matchLaunchAdvantage(selected, availableAdvantages);
  const free = availableAdvantages ? matchingAdvantage?.free : recordedFree;
  if (free === undefined) return draft;

  const row = { source, name: selected.name, focus: selected.focus, qty: 0 };
  const key = stakeAdvantageKey(row);
  const index = draft.stakeRows.findIndex((candidate) => stakeAdvantageKey(candidate) === key);
  if (draft.stakeRows[index]?.extra) return draft;

  // Leave room for the particular dots the owner and other contributors still have to supply.
  const standardRows = draft.stakeRows.filter((candidate) => !candidate.extra);
  const ownerExtra = draft.requiredStakeMods?.[owner] ?? 0;
  let reserved = Math.max(0, ownerExtra - sourceStakeQty(draft.stakeRows.filter((candidate) => candidate.extra), owner));
  for (const [contributor, required] of projectContributorStake(draft)) {
    if (contributor === source) continue;
    const standard = contributor === owner ? required - ownerExtra : required;
    reserved += Math.max(0, standard - sourceStakeQty(standardRows, contributor));
  }

  const existing = draft.stakeRows[index]?.qty ?? 0;
  const shortfall = Math.max(0, requiredStake(draft, margin) - projectCommittedStake(draft, owner) - reserved);
  row.qty = existing + Math.min(Math.max(0, Math.floor(free) - existing), shortfall);
  const stakeRows = [...draft.stakeRows];
  if (index < 0) stakeRows.push(row);
  else stakeRows[index] = row;
  return { ...draft, stakeRows };
}

function sameStake(a: ProjectStakeRow | undefined, b: ProjectStakeRow | undefined): boolean {
  return a?.qty === b?.qty && a?.extra === b?.extra && a?.customLabel === b?.customLabel;
}

/** Merge only the rows the player edited, even if the board they edited was stale. */
function mergeRows(current: ProjectStakeRow[], previous: ProjectStakeRow[], next: ProjectStakeRow[]) {
  const keys = new Set([...previous, ...next].map(stakeAdvantageKey));
  const changed = new Map<string, ProjectStakeRow[]>();
  for (const key of keys) {
    const before = previous.filter((row) => stakeAdvantageKey(row) === key);
    const after = next.filter((row) => stakeAdvantageKey(row) === key);
    if (before.length !== after.length || before.some((row, index) => !sameStake(row, after[index]))) {
      changed.set(key, after);
    }
  }
  const merged = current.flatMap((row) => {
    const key = stakeAdvantageKey(row);
    const replacement = changed.get(key);
    if (!replacement) return [row];
    if (!replacement.length) return [];
    changed.set(key, []);
    return replacement;
  });
  return [...merged, ...[...changed.values()].flat()];
}

type StakePatchResult = { draft: ProjectDraft } | { error: string };

export function patchProjectStake(
  draft: ProjectDraft,
  owner: CharacterKey,
  patch: Record<string, unknown>,
  canAddNpc: boolean,
  canEditOwnerExtra = false,
): StakePatchResult {
  if (patch.latePc !== undefined) {
    const { key, enabled } = (patch.latePc ?? {}) as { key?: unknown; enabled?: unknown };
    if (typeof key !== "string" || !isCharacterKey(key) || typeof enabled !== "boolean") {
      return { error: "Choose a valid PC contributor." };
    }
    if (key === owner || lockedProjectPc(draft, key)) return { error: "This contributor is required to stake." };
    const pcs = draft.lateContributors.pcContributors.filter((pc) => pc !== key);
    return { draft: {
      ...draft,
      lateContributors: { ...draft.lateContributors, pcContributors: enabled ? [...pcs, key] : pcs },
      stakeRows: enabled ? draft.stakeRows : draft.stakeRows.filter((row) => row.source !== key),
    } };
  }

  if (patch.lateNpc !== undefined) {
    if (!canAddNpc) return { error: "Only the Storyteller can add an NPC contributor." };
    const { name, advantage, qty } = (patch.lateNpc ?? {}) as { name?: unknown; advantage?: unknown; qty?: unknown };
    if (typeof name !== "string" || !name.trim() || typeof advantage !== "string" || !advantage.trim() ||
        typeof qty !== "number" || !Number.isSafeInteger(qty) || qty < 1) {
      return { error: "Enter the NPC's name, an Advantage, and a positive number of dots." };
    }
    const normalized = name.trim().toLowerCase();
    const reserved = ["coterie", ...Object.keys(CHARACTER_LABEL), ...Object.values(CHARACTER_LABEL), ...draft.otherContributors];
    if (reserved.some((existing) => existing.toLowerCase() === normalized)) {
      return { error: "That name already belongs to a PC or a required contributor." };
    }
    const otherContributors = [...draft.lateContributors.otherContributors];
    const source = otherContributors.find((npc) => npc.toLowerCase() === normalized) ?? name.trim();
    if (!otherContributors.includes(source)) otherContributors.push(source);
    return { draft: {
      ...draft,
      lateContributors: { ...draft.lateContributors, otherContributors },
      stakeRows: [...draft.stakeRows.filter((row) => row.source !== source), {
        source, name: "", focus: "", customLabel: advantage.trim(), qty,
      }],
    } };
  }

  if (!Array.isArray(patch.stakeRows)) return { error: "Expected stake rows." };
  const requested = coerceStakeRows(patch.stakeRows);
  const rows = Array.isArray(patch.previousStakeRows)
    ? mergeRows(draft.stakeRows, coerceStakeRows(patch.previousStakeRows), requested)
    : requested;
  if (!canEditOwnerExtra && JSON.stringify(rows.filter((row) => row.extra)) !==
      JSON.stringify(draft.stakeRows.filter((row) => row.extra))) {
    return { error: "Only the owner or Storyteller can change the owner's extra stake." };
  }
  if (addsDuplicateStakeAdvantage(draft.stakeRows, rows)) {
    return { error: "An Advantage can only be staked once per project." };
  }
  const invalid = rows.find((row) => {
    if (row.extra && (row.source !== owner || !draft.requiredStakeMods[owner])) return true;
    if (draft.stakeRows.some((existing) => stakeAdvantageKey(existing) === stakeAdvantageKey(row) && sameStake(existing, row))) return false;
    if (row.source === "coterie" || row.source === owner) return false;
    return isCharacterKey(row.source) ? !isProjectContributor(draft, row.source) :
      !draft.otherContributors.includes(row.source) && !draft.lateContributors.otherContributors.includes(row.source);
  });
  if (invalid) return { error: "This stake must belong to one of the project's contributors." };
  return { draft: { ...draft, stakeRows: rows } };
}
