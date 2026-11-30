import type { CharacterKey, CompanionUser } from "./identity";

export type LibrarySession = {
  id: string;
  charKey: CharacterKey;
  kind: "table-roll";
  stage: "complications";
  subject: {
    rollId: string;
    color: string;
    rollType: string;
    playerLabel: string;
    margin: number;
    result?: string;
  };
  deckRoomId: string;
  status: "open" | "finished";
  finalTotal: number | null;
  join: { role: "player" | "observer" | "storyteller"; token: string };
};

export async function fetchLibrary(asKey: CompanionUser): Promise<LibrarySession[]> {
  const response = await fetch(`/api/sessions?as=${encodeURIComponent(asKey)}`);
  if (!response.ok) throw new Error("Could not load games.");
  const body = (await response.json()) as { sessions?: LibrarySession[] };
  return body.sessions ?? [];
}

export function waitingOnPlayer(state: { mode?: string; ended?: boolean } | null): boolean {
  return state?.ended !== true && state?.mode === "stop";
}

export async function roomNeedsPlayer(roomId: string): Promise<boolean> {
  const response = await fetch(`/parties/game-room/${encodeURIComponent(roomId)}/state`);
  if (!response.ok) return false;
  const body = (await response.json()) as { mode?: string; ended?: boolean };
  return waitingOnPlayer(body);
}
