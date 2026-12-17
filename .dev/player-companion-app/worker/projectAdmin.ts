/**
 * Storyteller Admin Modal helpers: step-back, NPC create staging, visibility
 * redaction, and undoing finalized Deck-of-Complications project effects.
 */
import type { QueuedEffect } from "../src/deck/engine/types";
import { changeProjectDetails } from "./projectEffectTiming";
import {
  CHARACTER_KEYS,
  coerceStakeMods,
  endDateFrom,
  isCharacterKey,
  isProjectDue,
  markOngoingForSheet,
  normalizeProjectStage,
  projectCommittedStake,
  requiredStake,
  stakeRequirementsMet,
  type CharacterKey,
  type NpcVisibility,
  type ProjectDate,
  type ProjectDraft,
  type ProjectVisibilityMap,
  type SessionRecord,
  type SessionStage,
  NPC_PROJECT_CHAR_KEY,
  emptyVisibilityByPc,
} from "./sessions";

const INCREMENT_UNITS = ["days", "weeks", "fortnights", "months", "seasons", "years", "decades"] as const;

export function isNpcOwnedProject(session: Pick<SessionRecord, "ownerKind" | "charKey">): boolean {
  return session.ownerKind === "npc" || session.charKey === NPC_PROJECT_CHAR_KEY;
}

/** True when ST left-click should open Admin Modal by default. */
export function adminModalIsDefaultStage(session: SessionRecord): boolean {
  if (session.kind !== "project-launch") return false;
  if (session.status === "abandoned" || session.stage === "abandoned") return true;
  if (session.status === "finished") return true;
  const stage = normalizeProjectStage(session.stage);
  return stage === "stake" || stage === "ongoing" || stage === "collected-pending";
}

/**
 * Stake-board PATCH bodies (rows / late PC / late NPC) vs Admin full-draft saves.
 * Admin historically spreads ProjectDraft (includes stakeRows + goal/title). Those must
 * not route through writeProjectStake or Goal/Title never persist on Stake-stage NPCs.
 */
export function isStakeBoardPatch(body: Record<string, unknown>): boolean {
  if (body.draft != null && typeof body.draft === "object" && !Array.isArray(body.draft)) {
    return false;
  }
  // Spread Admin draft: treat as full save, not a stake-board commit.
  if (
    typeof body.goal === "string"
    || typeof body.title === "string"
    || typeof body.rewards === "string"
    || typeof body.launchSkill === "string"
    || typeof body.notes === "string"
  ) {
    return false;
  }
  return body.stakeRows !== undefined
    || body.latePc !== undefined
    || body.lateNpc !== undefined;
}

export function stepBackStage(session: SessionRecord): {
  patch: Partial<SessionRecord>;
  error?: string;
} {
  if (session.kind !== "project-launch") {
    return { patch: {}, error: "Not a project." };
  }
  if (isNpcOwnedProject(session)) {
    const stage = normalizeProjectStage(session.stage);
    if (stage === "stake" || session.status === "abandoned") {
      return { patch: {}, error: "NPC projects cannot step back before Stake." };
    }
  }

  const stage = normalizeProjectStage(session.stage);
  const draft = session.draft;

  if (session.status === "finished" || (draft && stage === "ongoing" && false)) {
    // completed → stake
  }

  if (session.status === "finished") {
    return {
      patch: {
        status: "open",
        stage: "stake",
        finalTotal: session.finalTotal,
      },
    };
  }

  if (session.status === "abandoned" || stage === "abandoned") {
    return {
      patch: {
        status: "open",
        stage: "stake",
      },
    };
  }

  if (stage === "ongoing" || stage === "collected-pending") {
    return { patch: { stage: "stake", status: "open" } };
  }

  if (stage === "stake") {
    // Erase Launch / Complications artifacts → ready
    return {
      patch: {
        stage: "ready",
        status: "open",
        deckRoomId: undefined,
        finalizedDeckQueue: undefined,
        launchBeforeDeck: undefined,
        deckBroadcastAcked: undefined,
        awaitingDeckEffects: undefined,
        draft: draft
          ? {
              ...draft,
              launchOutcome: null,
              reviewLaunchOutcome: undefined,
              retryDifficultyBonus: 0,
            }
          : draft,
        finalTotal: null,
        subject: {
          ...session.subject,
          margin: 0,
          result: undefined,
        },
      },
    };
  }

  if (
    stage === "ready"
    || stage === "roll"
    || stage === "outcome"
    || stage === "complications"
    || stage === "complications-failed"
  ) {
    return {
      patch: {
        stage: "submitted",
        status: "open",
        deckRoomId: undefined,
        finalizedDeckQueue: undefined,
        launchBeforeDeck: undefined,
        deckBroadcastAcked: undefined,
        awaitingDeckEffects: undefined,
        draft: draft
          ? {
              ...draft,
              launchOutcome: null,
              reviewLaunchOutcome: undefined,
              retryDifficultyBonus: 0,
            }
          : draft,
        finalTotal: null,
        subject: {
          ...session.subject,
          margin: 0,
          result: undefined,
        },
      },
    };
  }

  if (stage === "submitted" || stage === "for-review" || stage === "returned") {
    return {
      patch: {
        stage: "draft",
        status: "open",
        draft: draft ? { ...draft, forReview: "", reviewNotes: draft.reviewNotes } : draft,
      },
    };
  }

  if (stage === "draft") {
    return { patch: {}, error: "Already at the earliest phase." };
  }

  return { patch: {}, error: "Cannot step this project back." };
}

function npcLaunchIsCritical(
  draft: ProjectDraft,
  resultLabel?: string | null,
): boolean {
  const label = (resultLabel || draft.launchOutcome?.label || "").trim();
  return draft.launchOutcome?.hasCriticalPair === true || label === "Critical Win";
}

/** True when an NPC Project in Stake is ready to leave Stake (Critical Win or stake met). */
export function npcStakeReadyToAdvance(
  draft: ProjectDraft,
  margin: number,
  resultLabel?: string | null,
): boolean {
  return npcLaunchIsCritical(draft, resultLabel)
    || stakeRequirementsMet(draft, margin, undefined);
}

export function resolveNpcCreateStage(
  draft: ProjectDraft,
  margin: number,
  presentDay: ProjectDate | null | undefined,
): { stage: SessionStage; status: SessionRecord["status"]; finalTotal: number | null } {
  // Critical Win skips Stake entirely (same as post-Complications Critical Win routing).
  if (!npcStakeReadyToAdvance(draft, margin, draft.launchOutcome?.label)) {
    return { stage: "stake", status: "open", finalTotal: margin };
  }
  if (isProjectDue(draft, presentDay)) {
    return { stage: "ongoing", status: "finished", finalTotal: margin };
  }
  return { stage: "ongoing", status: "open", finalTotal: margin };
}

/**
 * When Storyteller Admin finishes stake for an NPC Project that already has a
 * launch result, promote Stake → Ongoing (NPC projects never use the PC Launch button).
 */
export function npcAdminAdvanceFromStake(
  session: SessionRecord,
  draft: ProjectDraft,
  opts: { margin: number; resultLabel?: string | null; presentDay?: ProjectDate | null },
): Partial<SessionRecord> | null {
  if (!isNpcOwnedProject(session)) return null;
  const stage = normalizeProjectStage(session.stage);
  if (stage !== "stake" && stage !== "storyteller-finish") return null;
  const resultLabel = opts.resultLabel
    || session.subject.result
    || draft.launchOutcome?.label
    || null;
  if (!resultLabel) return null;
  if (!npcStakeReadyToAdvance(draft, opts.margin, resultLabel)) return null;
  if (isProjectDue(draft, opts.presentDay ?? null)) {
    return { stage: "ongoing", status: "finished", finalTotal: opts.margin, deckBroadcastAcked: false };
  }
  return { ...markOngoingForSheet(), finalTotal: opts.margin, deckBroadcastAcked: false };
}

export function coerceVisibilityMap(raw: unknown): ProjectVisibilityMap {
  const next = emptyVisibilityByPc();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return next;
  const row = raw as Record<string, unknown>;
  for (const key of CHARACTER_KEYS) {
    const value = row[key];
    if (value === "HIDDEN" || value === "PARTIAL" || value === "VISIBLE") {
      next[key] = value;
    }
  }
  return next;
}

/** Player-facing visibility for an NPC project (PC projects are always fully visible to entitled viewers). */
export function visibilityForPc(
  session: SessionRecord,
  pc: CharacterKey,
): NpcVisibility {
  if (!isNpcOwnedProject(session)) return "VISIBLE";
  return session.visibilityByPc?.[pc] ?? "HIDDEN";
}

export { redactDraftForPartial } from "./sessions";

export function inverseChangeProjectDetails(
  draft: ProjectDraft,
  effect: Parameters<typeof changeProjectDetails>[1],
  presentDay?: ProjectDate | null,
): ProjectDraft {
  switch (effect.op) {
    case "addDie":
      return { ...draft, projectDieModifier: (draft.projectDieModifier ?? 0) - (effect.amount ?? 0) };
    case "halveDie": {
      // Approximate inverse: double remaining toward prior die by reversing the stored delta is unsafe;
      // re-apply opposite of what changeProjectDetails would do from a reconstruct — best-effort:
      // store amount was computed at apply time; without snapshot, restore by adding back floor(remaining).
      const remaining = Math.max(0, draft.projectDie + (draft.projectDieModifier ?? 0));
      const delta = remaining; // cannot perfectly invert; leave notice path to caller if needed
      return { ...draft, projectDieModifier: (draft.projectDieModifier ?? 0) + Math.max(0, Math.floor(delta)) };
    }
    case "stepUnit": {
      const position = draft.incrementUnit ? INCREMENT_UNITS.indexOf(draft.incrementUnit) : -1;
      return position >= 0 && position < INCREMENT_UNITS.length - 1
        ? { ...draft, incrementUnit: INCREMENT_UNITS[position + 1]! }
        : draft;
    }
    case "multiplyIncrement": {
      const amount = effect.amount ?? 1;
      if (!amount || amount === 0) return draft;
      return { ...draft, incrementNum: Math.max(1, Math.floor(draft.incrementNum / amount)) };
    }
    case "reduceScope":
      return draft.scope == null ? draft : { ...draft, scope: draft.scope + 1 };
    case "halveScope":
      // Cannot perfectly invert floor(scope/2); leave scope unchanged and let ST notice.
      return draft;
    default:
      return draft;
  }
}

export function removeQueuedEffect(
  session: SessionRecord,
  effectId: string,
  presentDay?: ProjectDate | null,
): { session: SessionRecord; error?: string } {
  const stored = session.finalizedDeckQueue;
  if (!stored?.queue?.length) {
    return { session, error: "No finalized effects queue on this project." };
  }
  const index = stored.queue.findIndex((entry) => entry.id === effectId);
  if (index < 0) {
    return { session, error: "Effect not found in the queue." };
  }
  const entry = stored.queue[index]!;
  const queue = stored.queue.filter((_, i) => i !== index);
  let draft = session.draft ? { ...session.draft, requiredStakeMods: coerceStakeMods(session.draft.requiredStakeMods) } : undefined;
  const projectEffect = entry.postGame?.project;
  if (draft && projectEffect && projectEffect.id === session.id) {
    if (projectEffect.op === "addStake") {
      const additions = coerceStakeMods(projectEffect.additions);
      for (const key of CHARACTER_KEYS) {
        if (!additions[key]) continue;
        const next = (draft.requiredStakeMods[key] ?? 0) - additions[key]!;
        if (next <= 0) delete draft.requiredStakeMods[key];
        else draft.requiredStakeMods[key] = next;
      }
    } else {
      draft = inverseChangeProjectDetails(draft, projectEffect, presentDay);
    }
  }
  return {
    session: {
      ...session,
      draft,
      finalizedDeckQueue: queue.length ? { ...stored, queue } : undefined,
    },
  };
}

export function adminReplaceSession(
  current: SessionRecord,
  incoming: Partial<SessionRecord> & { draft?: ProjectDraft },
): { session: SessionRecord; error?: string } {
  if (incoming.id && incoming.id !== current.id) {
    return { session: current, error: "Cannot change project id." };
  }
  const next: SessionRecord = {
    ...current,
    ...incoming,
    id: current.id,
    playerToken: current.playerToken,
    observerToken: current.observerToken,
    stToken: current.stToken,
    createdAt: current.createdAt,
  };
  if (incoming.draft) next.draft = incoming.draft;
  if (incoming.visibilityByPc) next.visibilityByPc = coerceVisibilityMap(incoming.visibilityByPc);
  if (incoming.partialPresentation !== undefined) {
    next.partialPresentation = incoming.partialPresentation;
  }
  if (incoming.ownerKind === "npc" || incoming.ownerKind === "pc") next.ownerKind = incoming.ownerKind;
  return { session: next };
}

export function npcCreateMargin(draft: ProjectDraft, explicitMargin: number): number {
  return Number.isFinite(explicitMargin) ? Math.trunc(explicitMargin) : 0;
}

export function npcRequiredStakePreview(draft: ProjectDraft, margin: number): number {
  return requiredStake(draft, margin);
}

export function npcCommittedStakePreview(draft: ProjectDraft): number {
  return projectCommittedStake(draft, undefined);
}
