export type ComplicationsTarget = {
  readonly color: string;
  readonly rollId: string;
  readonly rollType: string;
  readonly playerLabel: string;
  readonly margin: number;
};

export type CreateRoomResult = {
  readonly roomId: string;
  readonly stUrl: string;
  readonly playerUrl: string;
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .dev/storyteller-dashboard/.env to start web Complications games.`,
    );
  }
  return value;
}

export async function createComplicationsRoom(
  target: ComplicationsTarget,
  charKey: string,
  result?: string,
): Promise<CreateRoomResult> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-host-secret": hostSecret,
    },
    body: JSON.stringify({
      target,
      charKey,
      ...(result ? { result } : {}),
    }),
  });
  const body = (await response.json()) as CreateRoomResult & { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Create room failed (${response.status})`);
  }
  if (!body.roomId || !body.stUrl || !body.playerUrl) {
    throw new Error("Create room response was incomplete.");
  }
  return {
    roomId: body.roomId,
    stUrl: body.stUrl,
    playerUrl: body.playerUrl,
  };
}

export async function fetchComplicationsRoomState(roomId: string): Promise<{
  ended: boolean;
  finalTotal: number | null;
  adjustedMargin: number | null;
  playerLabel: string;
  color: string;
  rollId: string;
  rollType: string;
  originalMargin: number;
  queue: unknown[];
  storytellerPrompts: { cardId?: string; text?: string }[];
}> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const response = await fetch(
    `${apiBase}/parties/game-room/${encodeURIComponent(roomId)}/state`,
  );
  if (!response.ok) {
    throw new Error(`Could not read room ${roomId} (${response.status})`);
  }
  const body = (await response.json()) as {
    ended?: boolean;
    finalTotal?: number | null;
    target?: {
      color?: string;
      rollId?: string;
      rollType?: string;
      playerLabel?: string;
      margin?: number;
    };
    totals?: { adjustedMargin?: number; originalMargin?: number };
    queue?: unknown[];
    storytellerPrompts?: { cardId?: string; text?: string }[];
  };
  return {
    ended: body.ended === true,
    finalTotal: typeof body.finalTotal === "number" ? body.finalTotal : null,
    adjustedMargin:
      typeof body.totals?.adjustedMargin === "number"
        ? body.totals.adjustedMargin
        : null,
    playerLabel: body.target?.playerLabel || "Player",
    color: body.target?.color || "",
    rollId: body.target?.rollId || "",
    rollType: body.target?.rollType || "",
    originalMargin:
      typeof body.target?.margin === "number"
        ? body.target.margin
        : typeof body.totals?.originalMargin === "number"
          ? body.totals.originalMargin
          : 0,
    queue: Array.isArray(body.queue) ? body.queue : [],
    storytellerPrompts: Array.isArray(body.storytellerPrompts) ? body.storytellerPrompts : [],
  };
}

export async function fetchComplicationsRoomResult(roomId: string): Promise<{
  target: ComplicationsTarget;
  finalTotal: number;
  adjustedMargin: number;
  effectsOnly?: boolean;
  queue: { postGame?: { notice?: string } }[];
}> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const response = await fetch(`${apiBase}/parties/game-room/${encodeURIComponent(roomId)}/host-result`, {
    headers: { "x-host-secret": requireEnv("COMPLICATIONS_HOST_SECRET") },
  });
  const result = await response.json() as {
    error?: string;
    target?: ComplicationsTarget;
    finalTotal?: number;
    adjustedMargin?: number;
    effectsOnly?: boolean;
    queue?: { postGame?: { notice?: string } }[];
  };
  if (!response.ok) throw new Error(result.error || `Could not read finished game (${response.status})`);
  if (!result.target || typeof result.finalTotal !== "number" ||
      !Number.isFinite(result.finalTotal) || !Array.isArray(result.queue)) {
    throw new Error("The finished game response was incomplete.");
  }
  return {
    target: result.target,
    finalTotal: result.finalTotal,
    adjustedMargin: typeof result.adjustedMargin === "number" ? result.adjustedMargin : result.target.margin + result.finalTotal,
    effectsOnly: result.effectsOnly === true,
    queue: result.queue,
  };
}

export type FinishedDeckSession = {
  readonly sessionId: string;
  readonly roomId: string;
  readonly charKey: string;
  readonly subject: {
    readonly color?: string;
    readonly rollId?: string;
    readonly playerLabel?: string;
    readonly margin?: number;
  };
  readonly finalTotal: number | null;
};

export function mergeFinished(
  current: readonly FinishedDeckSession[],
  incoming: readonly FinishedDeckSession[],
): FinishedDeckSession[] {
  const byId = new Map(current.map((session) => [session.sessionId, session]));
  for (const session of incoming) byId.set(session.sessionId, session);
  return [...byId.values()];
}

export async function fetchFinishedDeckSessions(): Promise<FinishedDeckSession[]> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/sessions/finished`, {
    headers: { "x-host-secret": hostSecret },
  });
  const body = (await response.json()) as { sessions?: FinishedDeckSession[]; error?: string };
  if (!response.ok) throw new Error(body.error || `Could not read finished games (${response.status})`);
  return body.sessions ?? [];
}

export async function acknowledgeDeckSession(sessionId: string): Promise<void> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/sessions/${encodeURIComponent(sessionId)}/ack`, {
    method: "POST",
    headers: { "x-host-secret": hostSecret },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Could not clear finished game (${response.status})`);
  }
}
