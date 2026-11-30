import { useCallback, useEffect, useState, type ReactElement } from "react";
import { flushOfflineQueueLive } from "./flushLive.js";
import { refreshBridgeAndQueue, refreshOfflineQueue, useOfflineMode } from "./store.js";

/**
 * Offline badge (snapshot mode) plus centered Send when the queue has work and TTS is connected.
 */
export const OfflineChrome = (): ReactElement | null => {
  const mode = useOfflineMode();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    void refreshBridgeAndQueue();
    const timer = window.setInterval(() => {
      void refreshBridgeAndQueue();
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const onSend = useCallback(async (): Promise<void> => {
    setSending(true);
    setSendError(null);
    const queue = await refreshOfflineQueue();
    const result = await flushOfflineQueueLive(queue.ops);
    setSending(false);
    if (!result.ok) {
      setSendError(result.error);
      void refreshOfflineQueue();
      return;
    }
    void refreshBridgeAndQueue();
  }, []);

  const showSend = mode.bridgeConnected && mode.queue.ops.length > 0;
  const showBadge = mode.usingSnapshot || mode.queue.ops.length > 0;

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
          {mode.queue.ops.length > 0 ? ` · ${mode.queue.ops.length} queued` : ""}
        </div>
      )}
      {showSend && (
        <div className="tts-offline-send-backdrop" role="dialog" aria-label="Send queued changes to Tabletop Simulator">
          <div className="tts-offline-send-card">
            <h2>Send queued changes to TTS</h2>
            <p>
              {mode.queue.ops.length} data edit{mode.queue.ops.length === 1 ? "" : "s"} waiting.
              Click Send to write them into the live game.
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
