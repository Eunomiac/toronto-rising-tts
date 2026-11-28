export const CHARACTER_KEYS = [
  "aishe",
  "blackCaesar",
  "fomorach",
  "lordLucien",
  "rashid",
] as const;

export type CharacterKey = (typeof CHARACTER_KEYS)[number];

export type TableRollSubject = {
  rollId: string;
  color: string;
  rollType: string;
  playerLabel: string;
  margin: number;
  result?: string;
};

export type SessionRecord = {
  id: string;
  charKey: CharacterKey;
  kind: "table-roll";
  stage: "complications";
  subject: TableRollSubject;
  deckRoomId: string;
  playerToken: string;
  observerToken: string;
  stToken: string;
  status: "open" | "finished";
  finalTotal: number | null;
  createdAt: number;
};

export type PublicSession = {
  id: string;
  charKey: CharacterKey;
  kind: "table-roll";
  stage: "complications";
  subject: TableRollSubject;
  deckRoomId: string;
  status: "open" | "finished";
  finalTotal: number | null;
  join: { role: "player" | "observer"; token: string };
};

export function isCharacterKey(value: string): value is CharacterKey {
  return (CHARACTER_KEYS as readonly string[]).includes(value);
}

export function addSession(list: readonly SessionRecord[], session: SessionRecord): SessionRecord[] {
  return [...list, session];
}

export function finishSession(
  list: readonly SessionRecord[],
  sessionId: string,
  finalTotal: number | null,
): SessionRecord[] {
  return list.map((session) =>
    session.id === sessionId
      ? { ...session, status: "finished", finalTotal }
      : session,
  );
}

export function removeSession(list: readonly SessionRecord[], sessionId: string): SessionRecord[] {
  return list.filter((session) => session.id !== sessionId);
}

/** Owner sees open and finished games. Everyone else sees other characters' open games only. */
export function publicSessions(list: readonly SessionRecord[], asKey: CharacterKey): PublicSession[] {
  return list.flatMap((session) => {
    const own = session.charKey === asKey;
    if (!own && session.status !== "open") return [];
    return [{
      id: session.id,
      charKey: session.charKey,
      kind: session.kind,
      stage: session.stage,
      subject: session.subject,
      deckRoomId: session.deckRoomId,
      status: session.status,
      finalTotal: session.finalTotal,
      join: own
        ? { role: "player" as const, token: session.playerToken }
        : { role: "observer" as const, token: session.observerToken },
    }];
  });
}

export function finishedSessions(list: readonly SessionRecord[]) {
  return list
    .filter((session) => session.status === "finished")
    .map((session) => ({
      sessionId: session.id,
      roomId: session.deckRoomId,
      charKey: session.charKey,
      kind: session.kind,
      subject: session.subject,
      finalTotal: session.finalTotal,
    }));
}
