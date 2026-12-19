import {
  acknowledgeDeckSession,
  fetchFinishedDeckSessions,
  mergeFinished,
  type FinishedDeckSession,
} from "./complicationsWeb.js";
import {
  ingestProjectCollectNotice,
  reconcileProjectMirrorsWithTts,
  syncPendingProjectCollects,
} from "./projectCollectFeed.js";
import {
  listEffectsAppliedSessionIds,
  releaseCompanionSheetMirror,
  setBroadcastSaveCacheListener,
} from "./projectDeckBroadcastWeb.js";
import {
  normalizeCompanionCollectPayload,
  type CompanionCollectPayload,
} from "../shared/projectCollect.js";

let finished: FinishedDeckSession[] = [];
let started = false;
const releasedSheetSessions = new Set<string>();

/** TTS save says Broadcast already ran — release Companion sheet-sync and catch up mirrors. */
async function releaseSheetsForKnownBroadcasts(): Promise<void> {
  let releasedAny = false;
  for (const sessionId of listEffectsAppliedSessionIds()) {
    if (releasedSheetSessions.has(sessionId)) continue;
    try {
      await releaseCompanionSheetMirror(sessionId);
      releasedSheetSessions.add(sessionId);
      releasedAny = true;
    } catch (error: unknown) {
      console.error(error instanceof Error ? error.message : String(error));
    }
  }
  if (releasedAny) {
    await syncPendingProjectCollects({ tryLiveWrite: true });
  }
}

/** Broadcast map arrived (connect / game load / Broadcast click): release, then re-check TTS mirrors. */
async function onBroadcastSaveCacheChanged(): Promise<void> {
  await releaseSheetsForKnownBroadcasts();
  const { errors } = await reconcileProjectMirrorsWithTts(new Set(listEffectsAppliedSessionIds()));
  for (const error of errors) console.error(`[dashboard] Project mirror reconcile: ${error}`);
}

export function listFinishedDeckSessions(): readonly FinishedDeckSession[] {
  return finished;
}

export function dropFinishedDeckSession(sessionId: string) {
  finished = finished.filter((session) => session.sessionId !== sessionId);
}

export async function checkFinishedDeckSessions(): Promise<readonly FinishedDeckSession[]> {
  const incoming = await fetchFinishedDeckSessions();
  finished = mergeFinished(finished, incoming);
  void syncPendingProjectCollects({ tryLiveWrite: true }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
  });
  return finished;
}

export function startComplicationsFeed() {
  if (started) return;
  const apiBase = process.env.COMPLICATIONS_API_URL?.trim();
  const secret = process.env.COMPLICATIONS_HOST_SECRET?.trim();
  if (!apiBase || !secret) return;
  started = true;
  setBroadcastSaveCacheListener(() => {
    void onBroadcastSaveCacheChanged().catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
    });
  });
  void checkFinishedDeckSessions().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
  });
  void releaseSheetsForKnownBroadcasts().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
  });
  void syncPendingProjectCollects({ tryLiveWrite: true }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
  });
  connect(apiBase, secret);
}

function connect(apiBase: string, secret: string) {
  const url = new URL("/api/host", apiBase);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("secret", secret);
  const socket = new WebSocket(url);
  socket.addEventListener("message", (event) => {
    try {
      const notice = JSON.parse(String(event.data)) as (
        | (FinishedDeckSession & { type?: string })
        | (CompanionCollectPayload & { type?: string })
      );
      if (
        (notice.type === "project-sheet-sync" || notice.type === "project-collect")
        && notice.sessionId
      ) {
        const payload = normalizeCompanionCollectPayload(
          notice.type === "project-collect" && !("action" in notice)
            ? { ...notice, action: "upsert" }
            : notice,
        );
        if (payload) {
          void ingestProjectCollectNotice(payload).catch((error: unknown) => {
            console.error(error instanceof Error ? error.message : String(error));
          });
        }
        return;
      }
      if (notice.type !== "finished" || !notice.sessionId) return;
      finished = mergeFinished(finished, [notice as FinishedDeckSession]);
    } catch {
      // A bad notice is recovered by Check for finished games.
    }
  });
  socket.addEventListener("close", () => {
    setTimeout(() => connect(apiBase, secret), 3000);
  });
  socket.addEventListener("error", () => {
    socket.close();
  });
}

export async function acknowledgeAppliedDeck(sessionId: string): Promise<void> {
  await acknowledgeDeckSession(sessionId);
  dropFinishedDeckSession(sessionId);
}
