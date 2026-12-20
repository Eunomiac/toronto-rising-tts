import { useCallback, useEffect, useState, type ReactElement } from "react";
import { subscribeTtsEvents } from "../ttsEvents.js";
import type { ProjectCollectQueueEntry } from "../../shared/projectCollect";
import {
  collectQueueDetail,
  liveBadgeText,
  offlineQueueDetail
} from "./badgeCopy.js";
import { flushOfflineQueueLive } from "./flushLive.js";
import { refreshBridgeAndQueue, refreshOfflineQueue, useOfflineMode } from "./store.js";

type CollectFlushBody = {
  readonly applied?: number;
  readonly remaining?: number;
  readonly errors?: readonly string[];
  readonly queue?: { readonly entries?: readonly ProjectCollectQueueEntry[] };
  readonly error?: string;
};

const flushCollectedProjects = async (): Promise<{
  remaining: number;
  entries?: readonly ProjectCollectQueueEntry[];
  error?: string;
}> => {
  const response = await fetch("/api/project-collect/flush", { method: "POST" });
  const body = (await response.json()) as CollectFlushBody;
  if (!response.ok) {
    return { remaining: -1, error: body.error || "Could not write collected projects." };
  }
  const entries = body.queue?.entries;
  const remaining = body.remaining ?? entries?.length ?? 0;
  if (body.errors?.length) {
    return {
      remaining,
      entries,
      error: body.errors.join("\n"),
    };
  }
  return { remaining, entries };
};

/**
 * Offline badge plus a non-blocking Send card when the queue has work and TTS is live.
 * Never covers the whole Dashboard — the app stays usable with TTS closed.
 */
export const OfflineChrome = (): ReactElement | null => {
  const mode = useOfflineMode();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [collectEntries, setCollectEntries] = useState<readonly ProjectCollectQueueEntry[]>([]);
  const [deferred, setDeferred] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const collectCount = collectEntries.length;

  useEffect(() => {
    const loadCollect = () => {
      void fetch("/api/project-collect")
        .then(async (response) => {
          const body = (await response.json()) as { entries?: readonly ProjectCollectQueueEntry[] };
          if (response.ok) setCollectEntries(body.entries ?? []);
        })
        .catch(() => undefined);
    };
    const refresh = () => {
      void refreshBridgeAndQueue();
      loadCollect();
    };
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    // No timer poll of the TTS bridge — remount / focus / Send / TTS reload only.
    const unsubscribe = subscribeTtsEvents((event) => {
      if (event.topic === "reload" || event.topic === "projects") refresh();
    });
    return () => {
      window.removeEventListener("focus", onFocus);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!mode.bridgeConnected || (mode.queue.ops.length + collectCount) === 0) {
      setDeferred(false);
      setSendError(null);
    }
  }, [mode.bridgeConnected, mode.queue.ops.length, collectCount]);

  const onSend = useCallback(async (): Promise<void> => {
    setSending(true);
    setSendError(null);
    const queue = await refreshOfflineQueue();
    if (queue.ops.length > 0) {
      const result = await flushOfflineQueueLive(queue.ops);
      if (!result.ok) {
        setSending(false);
        setSendError(result.error);
        void refreshBridgeAndQueue();
        return;
      }
    }
    const collect = await flushCollectedProjects();
    if (collect.entries) setCollectEntries(collect.entries);
    if (collect.error) {
      setSending(false);
      setSendError(collect.error);
      void refreshBridgeAndQueue();
      return;
    }
    setSending(false);
    void refreshBridgeAndQueue();
  }, []);

  useEffect(() => {
    if (!mode.bridgeConnected || collectCount === 0 || sending) return;
    void flushCollectedProjects().then((collect) => {
      if (collect.entries) setCollectEntries(collect.entries);
      if (collect.error) setSendError(collect.error);
    });
  }, [mode.bridgeConnected, collectCount, sending]);

  const pendingCount = mode.queue.ops.length;
  const showSend = mode.bridgeConnected && pendingCount > 0 && !deferred;
  const showBadge = mode.usingSnapshot || pendingCount > 0 || collectCount > 0;

  if (!showSend && !showBadge) {
    return null;
  }

  return (
    <>
      {showBadge && (
        <div
          className={`tts-offline-badge${pendingCount + collectCount > 0 ? " queued" : ""}`}
          role="status"
        >
          {pendingCount + collectCount > 0 ? (
            <button
              type="button"
              className="tts-offline-badge-toggle"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((open) => !open)}
            >
              {mode.usingSnapshot
                ? `Using snapshot${mode.snapshotMeta?.capturedAt ? ` from ${new Date(mode.snapshotMeta.capturedAt).toLocaleString()}` : ""} · ${liveBadgeText(mode.bridgeConnected, collectCount, pendingCount).replace(/^.*? · /, "")}`
                : liveBadgeText(mode.bridgeConnected, collectCount, pendingCount)}
            </button>
          ) : (
            mode.usingSnapshot
              ? `Using snapshot${mode.snapshotMeta?.capturedAt ? ` from ${new Date(mode.snapshotMeta.capturedAt).toLocaleString()}` : ""}`
              : liveBadgeText(mode.bridgeConnected, collectCount, pendingCount)
          )}
          {detailsOpen && pendingCount + collectCount > 0 && (
            <div className="tts-offline-badge-detail">
              <p>
                Companion Projects wait here until the Dashboard can write them onto the table.
                Dashboard edits wait here until you Send them.
              </p>
              <ul>
                {collectEntries.map((entry) => (
                  <li key={entry.sessionId}>{collectQueueDetail(entry)}</li>
                ))}
                {mode.queue.ops.map((op) => (
                  <li key={op.id}>{offlineQueueDetail(op)}</li>
                ))}
              </ul>
              {sendError && <p className="status error">{sendError}</p>}
            </div>
          )}
        </div>
      )}
      {showSend && (
        <div className="tts-offline-send-panel" role="region" aria-label="Send queued changes to Tabletop Simulator">
          <h2>Send queued changes to TTS</h2>
          <p>
            {mode.queue.ops.length} data edit{mode.queue.ops.length === 1 ? "" : "s"} waiting. Send when you are ready — the Dashboard stays usable either way.
          </p>
          {sendError && <p className="status error">{sendError}</p>}
          <div className="tts-offline-send-actions">
            <button
              type="button"
              className="lab-btn"
              disabled={sending || mode.queueBusy}
              onClick={() => {
                setDeferred(true);
                setSendError(null);
              }}
            >
              Later
            </button>
            <button type="button" className="lock active" disabled={sending || mode.queueBusy} onClick={() => void onSend()}>
              {sending ? "Sending…" : "Send to TTS"}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
