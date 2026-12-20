import {
  CHARACTER_LABEL,
  advantagePoolKey,
  isCharacterKey,
  rowCommitsStake,
  stakeCreditedTo,
  stakeIsCoterie,
  sumStake,
  type CharacterKey,
  type ProjectDraft,
  type ProjectStakeRow,
} from "./sessions";

function advantage(row: ProjectStakeRow): string {
  const name = row.customLabel?.trim() || row.name.trim() || "Stake";
  const focus = row.focus.trim();
  return (stakeIsCoterie(row) ? "Coterie " : "") + name + (focus ? ` (${focus})` : "");
}

/** Resolve only unambiguous losses. The lines are a snapshot, independent of later Stake edits. */
export function applyRushDamage(
  draft: ProjectDraft,
  owner: string,
  rusher: CharacterKey,
  damage: number,
  random: () => number = Math.random,
) {
  const rows = draft.stakeRows.filter(rowCommitsStake).map((row) => ({ ...row }));
  const contributors = new Set([
    owner, rusher, ...draft.pcContributors, ...draft.otherContributors,
    ...draft.lateContributors.pcContributors, ...draft.lateContributors.otherContributors,
    ...Object.keys(draft.requiredStakeMods), ...rows.map((row) => stakeCreditedTo(row, owner)),
  ]);
  const share = Math.floor(damage / contributors.size);
  let remainder = damage % contributors.size;
  const extra = new Set<string>();
  // Each person can take only one remainder dot, including when the owner rushed.
  for (const key of new Set([rusher, owner])) {
    if (!remainder) break;
    extra.add(key);
    remainder--;
  }
  const others = [...contributors].filter((key) => key !== owner && key !== rusher);
  while (remainder > 0) {
    extra.add(others.splice(Math.floor(random() * others.length), 1)[0]!);
    remainder--;
  }

  const removed = new Set<string>();
  const lines: string[] = [];
  for (const key of contributors) {
    const name = isCharacterKey(key) ? CHARACTER_LABEL[key] : key;
    const amount = share + Number(extra.has(key));
    const stake = rows.filter((row) => stakeCreditedTo(row, owner) === key);
    const total = sumStake(stake);
    if (!amount) {
      if (total) lines.push(`${name} takes no damage.`);
      continue;
    }
    if (!total) {
      lines.push(`${name} must absorb ${amount} damage.`);
      continue;
    }
    const choices = new Set(stake.map((row) =>
      advantagePoolKey(row.customLabel || row.name, row.focus, stakeIsCoterie(row))));
    const automatic = amount >= total || choices.size === 1;
    let remaining = amount;
    lines.push(automatic
      ? `${name} absorbed ${Math.min(amount, total)} damage:`
      : `${name} must absorb ${amount} damage, starting with:`);
    for (const row of stake) {
      const lost = automatic ? Math.min(row.qty, remaining) : 0;
      row.qty -= lost;
      remaining -= lost;
      lines.push(`  - ${advantage(row)} ${"•".repeat(row.qty)}${"○".repeat(lost)}`);
    }
    if (automatic && remaining) lines.push(`${name} must absorb ${remaining} more damage to other Backgrounds.`);
    if (key !== owner && amount >= total) removed.add(key);
  }

  const keep = (key: string) => !removed.has(key);
  const requiredStakeMods = { ...draft.requiredStakeMods };
  for (const key of removed) if (isCharacterKey(key)) delete requiredStakeMods[key];
  const next: ProjectDraft = {
    ...draft,
    stakeRows: rows.filter(rowCommitsStake),
    pcContributors: draft.pcContributors.filter(keep),
    otherContributors: draft.otherContributors.filter(keep),
    lateContributors: {
      pcContributors: draft.lateContributors.pcContributors.filter(keep),
      otherContributors: draft.lateContributors.otherContributors.filter(keep),
    },
    requiredStakeMods,
  };
  return { draft: next, lines };
}
