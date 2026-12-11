import { useCallback, useEffect, useState, type ReactElement } from "react";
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
 * Offline badge (snapshot mode) plus centered Send when the queue has work and TTS is connected.
 */
export const OfflineChrome = (): ReactElement | null => {
  const mode = useOfflineMode();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [collectCount, setCollectCount] = useState(0);

  useEffect(() => {
    void refreshBridgeAndQueue();
    const loadCollect = () => {
      void fetch("/api/project-collect")
        .then(async (response) => {
          const body = (await response.json()) as { entries?: unknown[] };
          if (response.ok) setCollectCount(body.entries?.length ?? 0);
        })
        .catch(() => undefined);
    };
    loadCollect();
    const timer = window.setInterval(() => {
      void refreshBridgeAndQueue();
      loadCollect();
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const onSend = useCallback(async (): Promise<void> => {
    setSending(true);
    setSendError(null);
    const queue = await refreshOfflineQueue();
    if (queue.ops.length > 0) {
      const result = await flushOfflineQueueLive(queue.ops);
      if (!result.ok) {
        setSending(false);
        setSendError(result.error);
        void refreshOfflineQueue();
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

  const pendingCount = mode.queue.ops.length + collectCount;
  const showSend = mode.bridgeConnected && pendingCount > 0;
  const showBadge = mode.usingSnapshot || pendingCount > 0;

  if (!showSend && !showBadge) {
    return null;
  }

  return (
    <>
      {showBadge && (
        <div className="tts-offline-badge" role="status">
          {mode.usingSnapshot
            ? `Using snapshot${mode.snapshotMeta?.capturedAt ? ` from ${new Date(mode.snapshotMeta.capturedAt).toLocaleString()}` : ""}`
            : "Live from Tabletop Simulator"}
          {pendingCount > 0 ? ` · ${pendingCount} queued` : ""}
        </div>
      )}
      {showSend && (
        <div className="tts-offline-send-backdrop" role="dialog" aria-label="Send queued changes to Tabletop Simulator">
          <div className="tts-offline-send-card">
            <h2>Send queued changes to TTS</h2>
            <p>
              {mode.queue.ops.length > 0
                ? `${mode.queue.ops.length} data edit${mode.queue.ops.length === 1 ? "" : "s"}`
                : null}
              {mode.queue.ops.length > 0 && collectCount > 0 ? " and " : null}
              {collectCount > 0
                ? `${collectCount} companion project${collectCount === 1 ? "" : "s"}`
                : null}
              {" "}waiting. Click Send to write them into the live game.
            </p>
            {sendError && <p className="status error">{sendError}</p>}
            <div className="tts-offline-send-actions">
              <button type="button" className="lock active" disabled={sending || mode.queueBusy} onClick={() => void onSend()}>
                {sending ? "Sending…" : "Send to TTS"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
