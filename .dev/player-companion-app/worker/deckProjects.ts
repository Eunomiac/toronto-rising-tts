import type { ProjectSnap } from "../src/deck/engine/types";
import { isCharacterKey, normalizeProjectStage, sessionOwnerLabel, type SessionRecord } from "./sessions";

/** Projects a Deck room can name. The launch session is the current project even when it is not Ongoing. */
export function deckProjectsForRoom(
  sessions: readonly SessionRecord[],
  opts: { sessionId: string; rollType: string; current?: ProjectSnap | null },
): ProjectSnap[] {
  const snaps = sessions.flatMap((session) => {
    const current = session.id === opts.sessionId && opts.rollType === "launch";
    if (session.kind !== "project-launch" || !session.draft ||
        (!current && normalizeProjectStage(session.stage) !== "ongoing")) return [];
    return [projectSnap(session, current)];
  });
  const supplied = opts.rollType === "launch" ? suppliedCurrent(opts.sessionId, opts.current) : null;
  if (supplied && !snaps.some((project) => project.id === supplied.id)) snaps.push(supplied);
  return snaps;
}

export function projectSnap(session: SessionRecord, current: boolean): ProjectSnap {
  const draft = session.draft!;
  return {
    id: session.id,
    title: draft.title,
    owner: sessionOwnerLabel(session),
    ownerKey: isCharacterKey(session.charKey) ? session.charKey : (session.npcOwnerKey || "npc"),
    die: draft.projectDie,
    dieMod: draft.projectDieModifier,
    incrementNum: draft.incrementNum,
    incrementUnit: draft.incrementUnit,
    scope: draft.scope,
    current,
  };
}

function suppliedCurrent(sessionId: string, snap: ProjectSnap | null | undefined): ProjectSnap | null {
  if (!snap || snap.id !== sessionId || !snap.title.trim() || !snap.ownerKey || !isCharacterKey(snap.ownerKey)) {
    return null;
  }
  return { ...snap, current: true };
}
