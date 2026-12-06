/**
 * Pushes the companion chronicle snapshot (Merger U7a).
 * Auth: Dashboard `COMPLICATIONS_HOST_SECRET` sent as `x-host-secret`
 * (must match the companion Worker's `HOST_SECRET`).
 * Builds from offline disk snapshots (live reads persist there first).
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildChronicleSnapshot, type ChronicleSnapshot } from "../shared/chronicleSnapshot.js";
import { parseCompulsions, stripJsonComments, type Compulsions } from "../shared/compulsionText.js";
import type { TtsOfflineStore } from "./ttsOfflineStore.js";

export type ChroniclePushConfig = {
  readonly endpointBase: string;
  readonly sessionCode: string;
  readonly hostSecret: string;
  readonly fetchImpl?: typeof fetch;
};

const dashboardRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const compulsionsPath = path.join(dashboardRoot, "data", "compulsions.jsonc");

let lastPayload = "";
let cachedCompulsions: Compulsions | null = null;

async function loadCompulsions(): Promise<Compulsions> {
  if (cachedCompulsions) return cachedCompulsions;
  try {
    const text = await readFile(compulsionsPath, "utf8");
    cachedCompulsions = parseCompulsions(JSON.parse(stripJsonComments(text)));
    return cachedCompulsions;
  } catch {
    return { cards: {}, names: {}, clans: {} };
  }
}

function worldPresentDay(world: unknown): unknown {
  if (!world || typeof world !== "object" || Array.isArray(world)) return undefined;
  const clock = (world as { clock?: unknown }).clock;
  if (!clock || typeof clock !== "object" || Array.isArray(clock)) return undefined;
  return (clock as { presentDay?: unknown }).presentDay;
}

export function worldSessionNum(world: unknown): number | undefined {
  const phase = (world as { phase?: { sessionNum?: unknown } } | null)?.phase;
  const value = phase?.sessionNum;
  return typeof value === "number" && Number.isSafeInteger(value) ? value : undefined;
}

/** Single live companion chronicle/pin bucket — not configurable per table. */
export const CHRONICLE_SESSION_CODE = "tts-tr";

export function chroniclePushConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ChroniclePushConfig | null {
  const endpointBase = (env.COMPLICATIONS_API_URL ?? env.PLAYER_MAP_ENDPOINT)?.trim();
  const hostSecret = env.COMPLICATIONS_HOST_SECRET?.trim();
  if (!endpointBase || !hostSecret) return null;
  return { endpointBase, sessionCode: CHRONICLE_SESSION_CODE, hostSecret };
}

export async function buildChronicleFromOfflineStore(
  store: TtsOfflineStore,
  config: Pick<ChroniclePushConfig, "sessionCode">,
  source: "live" | "offline",
): Promise<ChronicleSnapshot | null> {
  const bundle = await store.readSnapshots();
  if (!bundle.pcs || !bundle.projects) return null;
  const compulsions = await loadCompulsions();
  return buildChronicleSnapshot({
    sessionCode: config.sessionCode,
    source,
    projects: bundle.projects,
    pcs: bundle.pcs,
    compulsions,
    worldPresentDay: worldPresentDay(bundle.world),
    worldSessionNum: worldSessionNum(bundle.world),
  });
}

export async function pushChronicleSnapshot(
  config: ChroniclePushConfig,
  snapshot: ChronicleSnapshot,
): Promise<{ ok: boolean; skipped?: boolean; status?: number; error?: string }> {
  const body = JSON.stringify(snapshot);
  if (body === lastPayload) return { ok: true, skipped: true };
  const url = `${config.endpointBase.replace(/\/$/, "")}/api/session/${encodeURIComponent(config.sessionCode)}/chronicle`;
  const fetchImpl = config.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-host-secret": config.hostSecret,
      },
      body,
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: string };
      return { ok: false, status: response.status, error: payload.error ?? `HTTP ${response.status}` };
    }
    lastPayload = body;
    return { ok: true, status: response.status };
  } catch (error: unknown) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** After pcs/projects disk writes, push if both snapshots exist and env is configured. */
export async function maybePushChronicleFromStore(
  store: TtsOfflineStore,
  config: ChroniclePushConfig | null,
  source: "live" | "offline" = "live",
): Promise<void> {
  if (!config) return;
  try {
    const snapshot = await buildChronicleFromOfflineStore(store, config, source);
    if (!snapshot) return;
    const result = await pushChronicleSnapshot(config, snapshot);
    if (!result.ok) {
      console.warn("[chronicle-snapshot]", result.error ?? `push failed (${result.status ?? "?"})`);
    }
  } catch (error: unknown) {
    console.warn(
      "[chronicle-snapshot]",
      error instanceof Error ? error.message : "Could not publish chronicle snapshot",
    );
  }
}
