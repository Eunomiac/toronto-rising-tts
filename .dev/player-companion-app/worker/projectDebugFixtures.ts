/**
 * Author-facing debug project library: one fixture per live lifecycle fork.
 * Used by POST /api/projects/debug-seed — not for production chronicle data.
 */
import {
  CHARACTER_LABEL,
  CHARACTER_SEAT_COLOR,
  emptyProjectDraft,
  type CharacterKey,
  type ProjectDraft,
  type ProjectLaunchOutcome,
  type SessionRecord,
  type SessionStage,
} from "./sessions";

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

/** Default start for configured fixtures (before present, never after). */
const START: ProjectDraft["startDate"] = { year: 2026, month: 9, day: 1 };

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

/**
 * First real Advantage option per owner — mirrors scripts/dev-chronicle-fixture ADVANTAGES
 * so the Storyteller Advantage select is not blank on Approve / Launch Roll.
 */
export const DEBUG_OWNER_LAUNCH_ADVANTAGE: Record<CharacterKey, string> = {
  fomorach: "Haven",
  rashid: "Contacts|Street",
  lordLucien: "Status|Camarilla",
  aishe: "Influence|City Hall",
  blackCaesar: "Influence|Docks",
};

/** Shared Approve-complete baseline so mid/late-stage modals are not empty shells. */
export function configuredDraft(
  title: string,
  owner: CharacterKey,
  goal: string,
  extras: Partial<ProjectDraft> = {},
): ProjectDraft {
  const duration = nextDebugDuration();
  return {
    ...emptyProjectDraft(title, owner),
    goal,
    proposedStake: "Coterie Influence",
    proposedTraits: "Politics + Etiquette",
    proposedRewards: "Major Boon",
    launchNotes: "Debug fixture",
    incrementUnit: duration.incrementUnit,
    incrementNum: duration.incrementNum,
    startDate: START,
    projectDie: 10,
    projectDieModifier: 0,
    scope: 3,
    difficulty: 5,
    launchSkill: "politics",
    specialty: true,
    launchAdvantage: DEBUG_OWNER_LAUNCH_ADVANTAGE[owner],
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
  opts: {
    charKey: CharacterKey;
    stage: SessionStage;
    status?: SessionRecord["status"];
    draft: ProjectDraft;
    finalTotal?: number | null;
    subjectResult?: string;
    subjectMargin?: number;
    deckRoomId?: string;
    createdAtOffset?: number;
  },
): SessionRecord {
  const margin = opts.subjectMargin ?? opts.finalTotal ?? 0;
  return {
    id: tokens.nextId(),
    charKey: opts.charKey,
    kind: "project-launch",
    stage: opts.stage,
    subject: subjectFor(opts.charKey, margin, opts.subjectResult),
    ...(opts.deckRoomId ? { deckRoomId: opts.deckRoomId } : {}),
    draft: opts.draft,
    playerToken: tokens.nextPlayerToken(),
    observerToken: tokens.nextObserverToken(),
    stToken: tokens.stToken,
    status: opts.status ?? "open",
    finalTotal: opts.finalTotal ?? null,
    createdAt: (tokens.now ?? Date.now()) + (opts.createdAtOffset ?? 0),
  };
}

export function outcomeWin(): ProjectLaunchOutcome {
  return {
    dice: [
      { value: 8, face: "success" },
      { value: 7, face: "success" },
      { value: 6, face: "success" },
      { value: 9, face: "success" },
      { value: 4, face: "blank" },
    ],
    pairedCrit: [false, false, false, false, false],
    poolSize: 5,
    difficulty: 3,
    successes: 4,
    tens: 0,
    margin: 1,
    label: "Win",
    hasCriticalPair: false,
  };
}

export function outcomeCrit(): ProjectLaunchOutcome {
  return {
    dice: [
      { value: 10, face: "crit" },
      { value: 10, face: "crit" },
      { value: 8, face: "success" },
      { value: 3, face: "blank" },
    ],
    pairedCrit: [true, true, false, false],
    poolSize: 4,
    difficulty: 3,
    successes: 6,
    tens: 2,
    margin: 3,
    label: "Critical Win",
    hasCriticalPair: true,
  };
}

export function outcomeFail(): ProjectLaunchOutcome {
  return {
    dice: [
      { value: 8, face: "success" },
      { value: 5, face: "blank" },
      { value: 4, face: "blank" },
      { value: 2, face: "blank" },
    ],
    pairedCrit: [false, false, false, false],
    poolSize: 4,
    difficulty: 5,
    successes: 1,
    tens: 0,
    margin: -4,
    label: "Failure",
    hasCriticalPair: false,
  };
}

export function outcomeTotalFail(): ProjectLaunchOutcome {
  return {
    dice: [
      { value: 3, face: "blank" },
      { value: 2, face: "blank" },
      { value: 1, face: "blank" },
    ],
    pairedCrit: [false, false, false],
    poolSize: 3,
    difficulty: 5,
    successes: 0,
    tens: 0,
    margin: -5,
    label: "Total Failure",
    hasCriticalPair: false,
  };
}

/**
 * Builds the full debug matrix. Complications fixture has no deckRoomId yet —
 * the seed endpoint fills it after GameRoom init (match by title "Complications").
 */
export function buildDebugProjectFixtures(tokens: DebugSeedTokenFactory): SessionRecord[] {
  let offset = 0;
  const next = () => {
    offset += 1;
    return offset;
  };

  // Reset so each Load Debug Projects pass gets the same duration variety.
  debugDurationCursor = 0;

  return [
    session(tokens, {
      charKey: "aishe",
      stage: "draft",
      draft: emptyProjectDraft("Empty Draft", "aishe"),
      createdAtOffset: next(),
    }),
    session(tokens, {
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
    session(tokens, {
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
    session(tokens, {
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
    session(tokens, {
      charKey: "lordLucien",
      stage: "submitted",
      draft: configuredDraft(
        "Submitted OK",
        "lordLucien",
        "Fully configured Submitted project — Storyteller can Approve to Ready.",
      ),
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "blackCaesar",
      stage: "for-review",
      draft: {
        ...configuredDraft(
          "For Review",
          "blackCaesar",
          "Player returned from Ready asking for changes — REVIEW attention for the Storyteller.",
        ),
        forReview: "Please drop Difficulty by 1; the specialty should not apply.",
      },
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "aishe",
      stage: "ready",
      draft: {
        ...configuredDraft(
          "Ready Final",
          "aishe",
          "Ready with Final Decision — player cannot Return for review.",
        ),
        isFinalDecision: true,
      },
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "rashid",
      stage: "ready",
      draft: {
        ...configuredDraft(
          "Ready +2",
          "rashid",
          "Ready after two Retries — card shows READY! +2 and Diff includes the bonus.",
        ),
        retryDifficultyBonus: 2,
      },
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "aishe",
      stage: "outcome",
      draft: {
        ...configuredDraft(
          "Outcome Win",
          "aishe",
          "Launch rolled a Win — reopen theater; Confirm should move to Stake.",
        ),
        launchOutcome: outcomeWin(),
      },
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "rashid",
      stage: "outcome",
      draft: {
        ...configuredDraft(
          "Outcome Crit",
          "rashid",
          "Launch rolled a Critical Win — Confirm should skip Stake and go straight to Ongoing.",
        ),
        launchOutcome: outcomeCrit(),
      },
      finalTotal: 3,
      subjectMargin: 3,
      subjectResult: "Critical Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "fomorach",
      stage: "outcome",
      draft: {
        ...configuredDraft(
          "Outcome Fail",
          "fomorach",
          "Launch rolled a Failure — Retry +1, Abandon, or Complicate.",
        ),
        launchOutcome: outcomeFail(),
      },
      finalTotal: -4,
      subjectMargin: -4,
      subjectResult: "Failure",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "lordLucien",
      stage: "outcome",
      draft: {
        ...configuredDraft(
          "Outcome Total",
          "lordLucien",
          "Launch rolled Total Failure — only Abandon is offered.",
        ),
        launchOutcome: outcomeTotalFail(),
      },
      finalTotal: -5,
      subjectMargin: -5,
      subjectResult: "Total Failure",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "aishe",
      stage: "stake",
      draft: {
        ...configuredDraft(
          "Stake Solo",
          "aishe",
          "Stake phase, owner alone, nothing paid yet — Launch locked; owner attention.",
        ),
        stakeRows: [],
      },
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "aishe",
      stage: "stake",
      draft: {
        ...configuredDraft(
          "Stake Multi",
          "aishe",
          "Two PC contributors; owner paid, Rashid unpaid — contributor glow on Rashid’s board.",
          {
            pcContributors: ["aishe", "rashid"],
            stakeRows: [
              { source: "aishe", name: "Allies", focus: "", qty: 3 },
            ],
          },
        ),
      },
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "blackCaesar",
      stage: "stake",
      draft: {
        ...configuredDraft(
          "Stake NPC",
          "blackCaesar",
          "Comma-delimited other contributor unpaid — Storyteller attention for NPC stake.",
          {
            otherContributors: ["Prince’s Harpy"],
            stakeRows: [
              { source: "blackCaesar", name: "Influence", focus: "City Hall", qty: 3 },
            ],
          },
        ),
      },
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "fomorach",
      stage: "stake",
      draft: {
        ...configuredDraft(
          "Stake Met",
          "fomorach",
          "Stake requirements fully met — any viewer should see Launch → Ongoing.",
          {
            stakeRows: [
              { source: "fomorach", name: "Herd", focus: "", qty: 4 },
            ],
          },
        ),
      },
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "aishe",
      stage: "ongoing",
      draft: configuredDraft(
        "Ongoing",
        "aishe",
        "Post-stake Ongoing card — end-date banner and progress chrome only (no further mechanics yet).",
        {
          // Start on/before present; end stays in the future so this stays In Progress.
          startDate: { year: 2026, month: 9, day: 1 },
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
    session(tokens, {
      charKey: "rashid",
      stage: "ongoing",
      draft: configuredDraft(
        "Backdated",
        "rashid",
        "Ongoing with an end date already past the chronicle present day — shows under Resolved as Complete.",
        {
          startDate: { year: 2026, month: 6, day: 1 },
          incrementUnit: "months",
          incrementNum: 1,
          projectDie: 3,
          projectDieModifier: 0,
        },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "fomorach",
      stage: "ongoing",
      draft: configuredDraft(
        "Zero Duration",
        "fomorach",
        "Zero project-die duration; start equals present day — end is today, so Complete immediately.",
        {
          startDate: { ...DEBUG_PRESENT_DAY },
          incrementUnit: "months",
          incrementNum: 1,
          projectDie: 0,
          projectDieModifier: 0,
        },
      ),
      finalTotal: 1,
      subjectMargin: 1,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "rashid",
      stage: "complications",
      draft: configuredDraft(
        "Complications",
        "rashid",
        "Failed Launch went to Deck of Complications — seed attaches a real room so the card opens playable.",
      ),
      finalTotal: -2,
      subjectMargin: -2,
      subjectResult: "Failure",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "lordLucien",
      stage: "collected-pending",
      status: "finished",
      draft: configuredDraft(
        "Complete",
        "lordLucien",
        "Finished sample for the Resolved COMPLETE band (not from Critical Win — those go Ongoing).",
      ),
      finalTotal: 3,
      subjectMargin: 3,
      subjectResult: "Win",
      createdAtOffset: next(),
    }),
    session(tokens, {
      charKey: "blackCaesar",
      stage: "abandoned",
      status: "abandoned",
      draft: configuredDraft(
        "Abandoned",
        "blackCaesar",
        "Abandoned mid-flow — appears under Resolved as ABANDONED.",
      ),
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
