import type { ServerResponse } from "node:http";

/**
 * One relayed TTS push event (Lua tagged `print` → gateway route tag → here → SSE).
 * `reload` is synthesized by the server when TTS loads a game. `at` is the server receive time
 * (epoch ms), stamped on publish; the clock topic extrapolates from it.
 */
export type TtsPushEvent = {
  readonly topic: string;
  readonly color?: string;
  readonly data?: unknown;
  readonly at?: number;
};

const HEARTBEAT_MS = 25_000;

const cacheKey = (event: TtsPushEvent): string => `${event.topic}:${event.color ?? ""}`;

/**
 * Pull a dashboard push out of one TTS console line. Gateway mode strips `<@DASHBOARD@>` before
 * delivery; direct mode does not have a router, so this parser accepts and strips the prefix itself.
 * Ordinary console lines and malformed or unsupported envelopes return undefined.
 */
export const parseDashboardPrint = (message: string): TtsPushEvent | undefined => {
  const routePrefix = "<@DASHBOARD@>";
  const encoded = message.startsWith(routePrefix) ? message.slice(routePrefix.length) : message;
  let parsed: unknown;
  try {
    parsed = JSON.parse(encoded) as unknown;
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return undefined;
  }
  const row = parsed as Record<string, unknown>;
  if (row.type !== "dashboard" || row.v !== 1 || typeof row.topic !== "string" || row.topic === "") {
    return undefined;
  }
  return {
    topic: row.topic,
    ...(typeof row.color === "string" ? { color: row.color } : {}),
    ...(row.data !== undefined ? { data: row.data } : {})
  };
};

/**
 * Fans TTS push events out to browser tabs over Server-Sent Events. Keeps the latest event per
 * topic/color so a tab that (re)connects is replayed the current state. A game load clears the
 * cache and tells every tab to refetch.
 */
export class TtsEventHub {
  private readonly clients = new Set<ServerResponse>();
  private readonly latest = new Map<string, TtsPushEvent>();
  private readonly listeners = new Set<(event: TtsPushEvent) => void>();

  /** Server-side side effects (Player Map pin relay, …). Returns an unsubscribe function. */
  addListener(listener: (event: TtsPushEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  publish(event: TtsPushEvent, now: number = Date.now()): void {
    const stamped: TtsPushEvent = { ...event, at: now };
    this.latest.set(cacheKey(stamped), stamped);
    this.broadcast(stamped);
    for (const listener of this.listeners) {
      listener(stamped);
    }
  }

  gameLoading(): void {
    this.latest.clear();
    const event: TtsPushEvent = { topic: "reload" };
    this.broadcast(event);
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  /** Cached events in arrival order (for replay and tests). */
  cached(): readonly TtsPushEvent[] {
    return [...this.latest.values()];
  }

  subscribe(response: ServerResponse): void {
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    });
    response.write(": connected\n\n");
    for (const event of this.latest.values()) {
      response.write(frame(event));
    }
    this.clients.add(response);
    const heartbeat = setInterval(() => {
      response.write(": ping\n\n");
    }, HEARTBEAT_MS);
    response.on("close", () => {
      clearInterval(heartbeat);
      this.clients.delete(response);
    });
  }

  private broadcast(event: TtsPushEvent): void {
    const text = frame(event);
    for (const client of this.clients) {
      client.write(text);
    }
  }
}

const frame = (event: TtsPushEvent): string => `data: ${JSON.stringify(event)}\n\n`;

export const ttsEventHub = new TtsEventHub();
