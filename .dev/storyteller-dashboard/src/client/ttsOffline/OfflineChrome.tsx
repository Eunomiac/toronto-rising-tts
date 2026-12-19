import { useCallback, useEffect, useState, type ReactElement } from "react";
import { subscribeTtsEvents } from "../ttsEvents.js";
import { flushOfflineQueueLive } from "./flushLive.js";
import { refreshBridgeAndQueue, refreshOfflineQueue, useOfflineMode } from "./store.js";

type CollectFlushBody = {
  readonly applied?: number;
  readonly remaining?: number;
  readonly errors?: readonly string[];
  readonly queue?: { readonly entries?: readonly unknown[] };
  readonly error?: string;
};

const flushCollectedProjects = async (): Promise<{ remaining: number; error?: string }> => {
  const response = await fetch("/api/project-collect/flush", { method: "POST" });
  const body = (await response.json()) as CollectFlushBody;
  if (!response.ok) {
    return { remaining: 0, error: body.error || "Could not write collected projects." };
  }
  if (body.errors?.length) {
    return {
      remaining: body.remaining ?? body.queue?.entries?.length ?? 0,
      error: body.errors.join("\n"),
    };
  }
  return { remaining: body.remaining ?? body.queue?.entries?.length ?? 0 };
};

/**
 * Offline badge plus a non-blocking Send card when the queue has work and TTS is live.
 * Never covers the whole Dashboard — the app stays usable with TTS closed.
 */
export const OfflineChrome = (): ReactElement | null => {
  const mode = useOfflineMode();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [collectCount, setCollectCount] = useState(0);
  const [deferred, setDeferred] = useState(false);

  useEffect(() => {
    const loadCollect = () => {
      void fetch("/api/project-collect")
        .then(async (response) => {
          const body = (await response.json()) as { entries?: unknown[] };
          if (response.ok) setCollectCount(body.entries?.length ?? 0);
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
    setCollectCount(collect.remaining);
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
      setCollectCount(collect.remaining);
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
        <div className="tts-offline-badge" role="status">
          {mode.usingSnapshot
            ? `Using snapshot${mode.snapshotMeta?.capturedAt ? ` from ${new Date(mode.snapshotMeta.capturedAt).toLocaleString()}` : ""}`
            : (mode.bridgeConnected ? "Live from Tabletop Simulator" : "Tabletop Simulator offline")}
          {pendingCount + collectCount > 0 ? ` · ${pendingCount + collectCount} queued` : ""}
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
