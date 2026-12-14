/**
 * Author-facing debug project library: one fixture per live lifecycle fork.
 * Used by POST /api/projects/debug-seed — not for production chronicle data.
 */
import {
  CHARACTER_LABEL,
  CHARACTER_SEAT_COLOR,
  DEFAULT_SESSION_CODE,
  emptyProjectDraft,
  projectCommittedStake,
  requiredStake,
  stakeAdvantageKey,
  type CharacterKey,
  type ProjectDraft,
  type ProjectLaunchOutcome,
  type SessionRecord,
  type SessionStage,
} from "./sessions";
import { devChronicleFixture } from "../scripts/dev-chronicle-fixture";
import type { ChroniclePcSlice, ChronicleSnapshot } from "../src/chronicleSnapshot";
import {
  advantageOptionValue,
  buildLaunchPoolSize,
  domainControlLaunchModifier,
  faceForValue,
  projectLaunchPool,
  scoreLaunchRoll,
} from "../src/launchRoll";
import { withAutomaticLaunchStake } from "./projectStake";

export type DebugSeedTokenFactory = {
  stToken: string;
  nextId: () => string;
  nextPlayerToken: () => string;
  nextObserverToken: () => string;
  now?: number;
};

/**
 * Chronicle “today” for debug seeds — keep in sync with
 * `scripts/dev-chronicle-fixture.ts` `presentDay` (Toronto Rising in-game date).
 * Most fixtures start on or before this day so projectDie×increment ends stay future;
 * dedicated samples cover past-due and zero-duration Complete.
 * Start dates must never be after present day (projects cannot start in the future).
 */
export const DEBUG_PRESENT_DAY: NonNullable<ProjectDraft["startDate"]> = {
  year: 2026,
  month: 9,
  day: 22,
};

/** Rotate duration knobs so debug end-date banners are not all identical. */
const DEBUG_DURATIONS: readonly Pick<ProjectDraft, "incrementUnit" | "incrementNum">[] = [
  { incrementUnit: "weeks", incrementNum: 1 },
  { incrementUnit: "weeks", incrementNum: 2 },
  { incrementUnit: "fortnights", incrementNum: 1 },
  { incrementUnit: "months", incrementNum: 1 },
  { incrementUnit: "months", incrementNum: 2 },
  { incrementUnit: "days", incrementNum: 14 },
  { incrementUnit: "seasons", incrementNum: 1 },
  { incrementUnit: "years", incrementNum: 1 },
];

let debugDurationCursor = 0;

function nextDebugDuration(): Pick<ProjectDraft, "incrementUnit" | "incrementNum"> {
  const duration = DEBUG_DURATIONS[debugDurationCursor % DEBUG_DURATIONS.length]!;
  debugDurationCursor += 1;
  return duration;
}

const PREFERRED_ADVANTAGE: Record<CharacterKey, string> = {
  fomorach: "Ally|Legbreaker",
  rashid: "Status|Camarilla",
  lordLucien: "Status|Camarilla",
  aishe: "Influence|City Hall",
  blackCaesar: "Status|Camarilla",
};

const PREFERRED_SKILL: Record<CharacterKey, string> = {
  fomorach: "intimidation",
  rashid: "politics",
  lordLucien: "etiquette",
  aishe: "insight",
  blackCaesar: "awareness",
};

type DebugProjectChronicle = Pick<ChronicleSnapshot, "presentDay" | "advantages"> & {
  pcs: Readonly<Record<string, Pick<ChroniclePcSlice, "skills" | "specialties">>>;
};

/** Shared Approve-complete baseline so mid/late-stage modals are not empty shells. */
function configuredDraft(
  chronicle: DebugProjectChronicle,
  presentDay: NonNullable<ProjectDraft["startDate"]>,
  title: string,
  owner: CharacterKey,
  goal: string,
  extras: Partial<ProjectDraft> = {},
): ProjectDraft {
  const duration = nextDebugDuration();
  const pc = chronicle.pcs[owner];
  const highestRated = Object.entries(pc?.skills ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  const preferred = PREFERRED_SKILL[owner];
  const launchSkill = pc?.skills[preferred] ? preferred : highestRated || preferred;
  const available = chronicle.advantages[owner] ?? [];
  const advantage = available.find((entry) => advantageOptionValue(entry) === PREFERRED_ADVANTAGE[owner] && entry.free > 0)
    ?? available.find((entry) => entry.free > 0) ?? available[0];
  return {
    ...emptyProjectDraft(title, owner),
    goal,
    proposedStake: "Coterie Influence",
    proposedTraits: "Politics + Etiquette",
    proposedRewards: "Major Boon",
    launchNotes: "Debug fixture",
    incrementUnit: duration.incrementUnit,
    incrementNum: duration.incrementNum,
    startDate: { ...presentDay, day: 1 },
    projectDie: 10,
    projectDieModifier: 0,
    scope: 3,
    difficulty: 5,
    launchSkill,
    specialty: pc?.specialties?.some((entry) => entry.skill === launchSkill) ?? false,
    launchAdvantage: advantage ? advantageOptionValue(advantage) : "",
    launchModifier: 1,
    pcContributors: [owner],
    otherContributors: [],
    rewards: "Status 1 among the Camarilla",
    ...extras,
  };
}

function subjectFor(
  owner: CharacterKey,
  margin = 0,
  result?: string,
): SessionRecord["subject"] {
  return {
    rollId: "",
    color: CHARACTER_SEAT_COLOR[owner],
    rollType: "project-launch",
    playerLabel: CHARACTER_LABEL[owner],
    margin,
    ...(result ? { result } : {}),
  };
}

function session(
  tokens: DebugSeedTokenFactory,
  chronicle: DebugProjectChronicle,
  opts: {
    charKey: CharacterKey;
    stage: SessionStage;
    status?: SessionRecord["status"];
    draft: ProjectDraft;
    finalTotal?: number | null;
    subjectResult?: ProjectLaunchOutcome["label"];
    clearedStake?: boolean;
    subjectMargin?: number;
    deckRoomId?: string;
    createdAtOffset?: number;
  },
): SessionRecord {
  let draft = opts.draft;
  let margin = opts.subjectMargin ?? opts.finalTotal ?? 0;
  const launched = opts.stage === "ongoing" || opts.stage === "collected-pending";
  const available = chronicle.advantages[opts.charKey] ?? [];
  let result = launched && !available.some((entry) => entry.free >= 1) ? "Critical Win" : opts.subjectResult;
  if (result) {
    const outcome = fixtureOutcome(chronicle, draft, opts.charKey, result, margin);
    margin = outcome.margin;
    result = outcome.label;
    // Pool launchModifier is effective (ST + Domain Control). Draft stores ST-only so
    // projectLaunchPool does not double-count Domain Control on later reads.
    const effectiveMod = outcome.pool?.launchModifier ?? draft.launchModifier;
    draft = {
      ...draft,
      launchModifier: effectiveMod - domainControlLaunchModifier(draft.launchSkill),
      difficulty: outcome.difficulty - draft.retryDifficultyBonus,
      launchOutcome: opts.stage === "outcome" || opts.stage === "complications" ? outcome : null,
      reviewLaunchOutcome: opts.stage === "outcome" || opts.stage === "complications" ? undefined : outcome,
    };
    if (result === "Win" && opts.stage !== "outcome" && !opts.clearedStake) {
      draft = withAutomaticLaunchStake(draft, opts.charKey, margin, chronicle.advantages);
      if (launched) {
        let remaining = requiredStake(draft, margin) - projectCommittedStake(draft, opts.charKey);
        const used = new Set(draft.stakeRows.map(stakeAdvantageKey));
        for (const { name, focus, free } of available) {
          if (remaining <= 0) break;
          const stake = { source: opts.charKey, name, focus, qty: Math.min(remaining, Math.floor(free)) };
          const key = stakeAdvantageKey(stake);
          if (stake.qty <= 0 || used.has(key)) continue;
          used.add(key);
          draft.stakeRows.push(stake);
          remaining -= stake.qty;
        }
        if (remaining > 0) {
          draft.scope = Math.max(1, (draft.scope ?? 1) - remaining);
        }
      }
    }
  }
  return {
    id: tokens.nextId(),
    charKey: opts.charKey,
    kind: "project-launch",
    stage: opts.stage,
    subject: subjectFor(opts.charKey, margin, result),
    ...(opts.deckRoomId ? { deckRoomId: opts.deckRoomId } : {}),
    draft,
    playerToken: tokens.nextPlayerToken(),
    observerToken: tokens.nextObserverToken(),
    stToken: tokens.stToken,
    status: opts.status ?? "open",
    finalTotal: result ? margin : null,
    createdAt: (tokens.now ?? Date.now()) + (opts.createdAtOffset ?? 0),
  };
}

function fixtureOutcome(
  chronicle: DebugProjectChronicle,
  draft: ProjectDraft,
  owner: CharacterKey,
  label: ProjectLaunchOutcome["label"],
  margin: number,
): ProjectLaunchOutcome {
  const pool = projectLaunchPool(draft, owner, chronicle);
  const critical = label === "Critical Win";
  const calculated = buildLaunchPoolSize({ ...pool, advantageDots: pool.advDots });
  const diceCount = Math.max(critical ? 2 : 1, calculated);
  pool.launchModifier += diceCount - calculated;
  const difficultyTarget = (draft.difficulty ?? 0) + draft.retryDifficultyBonus;
  const minimum = critical ? 4 : 1;
  const maximum = diceCount + (critical ? 2 : 0);
  const successes = label === "Total Failure" ? 0 : Math.min(maximum, Math.max(minimum, difficultyTarget + margin));
  const values = critical ? [10, 10] : [];
  for (let i = 0; i < successes - (critical ? 4 : 0); i += 1) {
    values.push(6 + i % 4);
  }
  while (values.length < diceCount) values.push(1 + values.length % 5);
  const dice = values.map((value) => ({ value, face: faceForValue(value) }));
  const difficulty = Math.max(0, successes - margin);
  return { ...scoreLaunchRoll(dice, difficulty), pool };
}

/**
 * Builds the full debug matrix. Complications fixture has no deckRoomId yet —
 * the seed endpoint stores the projects, then opens the Deck room against that row.
 */
export function buildDebugProjectFixtures(tokens: DebugSeedTokenFactory, live?: DebugProjectChronicle | null): SessionRecord[] {
  const stock = devChronicleFixture(DEFAULT_SESSION_CODE);
  const chronicle = {
    presentDay: live?.presentDay ?? stock.presentDay,
    pcs: { ...stock.pcs, ...live?.pcs },
    advantages: live?.advantages && Object.keys(live.advantages).length ? live.advantages : stock.advantages,
  };
  const presentDay = chronicle.presentDay;
  const earlierMonth = new Date(Date.UTC(presentDay.year, presentDay.month - 5, 1));
  const earlier = { year: earlierMonth.getUTCFullYear(), month: earlierMonth.getUTCMonth() + 1, day: 1 };
  const draftFor = (title: string, owner: CharacterKey, goal: string, extras?: Partial<ProjectDraft>) =>
    configuredDraft(chronicle, presentDay, title, owner, goal, extras);
  const fixture = (opts: Parameters<typeof session>[2]) => session(tokens, chronicle, opts);
  let offset = 0;
  const next = () => {
    offset += 1;
    return offset;
  };

  // Reset so each Load Debug Projects pass gets the same duration variety.
  debugDurationCursor = 0;

  return [
    fixture({
      charKey: "aishe",
      stage: "draft",
      draft: emptyProjectDraft("Empty Draft", "aishe"),
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "aishe",
      stage: "draft",
      draft: {
        ...emptyProjectDraft("Draft Ready", "aishe"),
        goal: "Player can Submit — goal and proposals filled, not yet sent to the Storyteller.",
        proposedStake: "Allies",
        proposedTraits: "Streetwise",
        proposedRewards: "Boons",
        launchNotes: "Tonight if possible",
      },
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "rashid",
      stage: "returned",
      draft: {
        ...emptyProjectDraft("Returned", "rashid"),
        goal: "Storyteller sent this back — RETURNED banner and review notes on the draft.",
        proposedStake: "Contacts",
        reviewNotes: "Clarify the haven site and cut Scope by 1.",
      },
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "fomorach",
      stage: "submitted",
      draft: {
        ...emptyProjectDraft("Submitted Bare", "fomorach"),
        goal: "Awaiting Storyteller config — Approve should stay blocked until Launch fields are filled.",
        proposedStake: "Herd",
        proposedTraits: "Brawl",
        proposedRewards: "Haven",
      },
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "lordLucien",
      stage: "submitted",
      draft: draftFor(
        "Submitted OK",
        "lordLucien",
        "Fully configured Submitted project — Storyteller can Approve to Ready.",
      ),
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "blackCaesar",
      stage: "for-review",
      draft: {
        ...draftFor(
          "For Review",
          "blackCaesar",
          "Player returned from Ready asking for changes — REVIEW attention for the Storyteller.",
        ),
        forReview: "Please drop Difficulty by 1; the specialty should not apply.",
      },
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "aishe",
      stage: "ready",
      draft: {
        ...draftFor(
          "Ready Final",
          "aishe",
          "Ready with Final Decision — player cannot Return for review.",
        ),
        isFinalDecision: true,
      },
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "rashid",
      stage: "ready",
      draft: {
        ...draftFor(
          "Ready +2",
          "rashid",
          "Ready after two Retries — card shows READY! +2 and Diff includes the bonus.",
        ),
        retryDifficultyBonus: 2,
      },
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "aishe",
      stage: "outcome",
      draft: draftFor(
        "Outcome Win",
        "aishe",
        "Launch rolled a Win. Confirm it to move to Stake.",
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "rashid",
      stage: "outcome",
      draft: draftFor(
        "Outcome Crit",
        "rashid",
        "Launch rolled a Critical Win. Confirm it to go straight to Ongoing.",
      ),
      finalTotal: 3,
      subjectMargin: 3,
      subjectResult: "Critical Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "fomorach",
      stage: "outcome",
      draft: draftFor(
        "Outcome Fail",
        "fomorach",
        "Launch rolled a Failure. Retry at +1 Difficulty, Abandon, or Complicate.",
      ),
      finalTotal: -4,
      subjectMargin: -4,
      subjectResult: "Failure",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "lordLucien",
      stage: "outcome",
      draft: draftFor(
        "Outcome Total",
        "lordLucien",
        "Launch rolled Total Failure. The available action is Abandon.",
      ),
      finalTotal: -5,
      subjectMargin: -5,
      subjectResult: "Total Failure",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "aishe",
      stage: "stake",
      draft: draftFor(
        "Stake Solo",
        "aishe",
        "The owner cleared the automatic stake and still needs to stake for Launch.",
      ),
      clearedStake: true,
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "aishe",
      stage: "stake",
      draft: draftFor(
        "Stake Multi",
        "aishe",
        "Aishe has staked, and Rashid still owes a dot.",
        { pcContributors: ["aishe", "rashid"] },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "blackCaesar",
      stage: "stake",
      draft: draftFor(
        "Stake NPC",
        "blackCaesar",
        "The Storyteller can supply the Harpy’s outstanding stake.",
        { otherContributors: ["Prince’s Harpy"] },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "fomorach",
      stage: "stake",
      draft: draftFor(
        "Stake Met",
        "fomorach",
        "The owner’s launch Advantage meets the stake requirement. The Project is ready to launch.",
        { scope: 1 },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "aishe",
      stage: "ongoing",
      draft: draftFor(
        "Ongoing",
        "aishe",
        "Launched Project with a recorded roll and stake.",
        {
          // Start on/before present; end stays in the future so this stays In Progress.
          startDate: { ...presentDay, day: 1 },
          incrementUnit: "months",
          incrementNum: 1,
          projectDie: 10,
          projectDieModifier: 0,
        },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "rashid",
      stage: "ongoing",
      draft: draftFor(
        "Backdated",
        "rashid",
        "Ongoing with an end date already past the chronicle present day — shows under Resolved as Complete.",
        {
          startDate: earlier,
          incrementUnit: "months",
          incrementNum: 1,
          projectDieModifier: -7,
        },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "fomorach",
      stage: "ongoing",
      draft: draftFor(
        "Zero Duration",
        "fomorach",
        "Zero project-die duration; start equals present day — end is today, so Complete immediately.",
        {
          startDate: presentDay,
          incrementUnit: "months",
          incrementNum: 1,
          projectDieModifier: -10,
        },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "rashid",
      stage: "complications",
      draft: draftFor(
        "Complications",
        "rashid",
        "Failed Launch went to Deck of Complications — seed attaches a real room so the card opens playable.",
      ),
      finalTotal: -2,
      subjectMargin: -2,
      subjectResult: "Failure",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "lordLucien",
      stage: "ongoing",
      status: "finished",
      draft: draftFor(
        "Complete",
        "lordLucien",
        "Completed Project with its original Launch roll and stake.",
        { startDate: earlier, incrementUnit: "months", incrementNum: 1, projectDieModifier: -7 },
      ),
      finalTotal: 3,
      subjectMargin: 3,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    fixture({
      charKey: "blackCaesar",
      stage: "abandoned",
      status: "abandoned",
      draft: draftFor(
        "Abandoned",
        "blackCaesar",
        "Abandoned after a failed Launch roll.",
      ),
      subjectMargin: -2,
      subjectResult: "Failure",
      createdAtOffset: next(),
    }),
  ];
}

export const DEBUG_COMPLICATIONS_TITLE = "Complications";

export function replaceProjectSessions(
  list: readonly SessionRecord[],
  projects: readonly SessionRecord[],
): SessionRecord[] {
  return [
    ...list.filter((row) => row.kind !== "project-launch"),
    ...projects,
  ];
}
