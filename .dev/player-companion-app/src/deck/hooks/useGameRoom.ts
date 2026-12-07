import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PartySocket } from "partysocket";
import type { ClientRole } from "../engine/types";
import { useDeckPresentation } from "./useDeckPresentation";
import type { ClientMessage, DeckHelper, DeckHelperResult, GameIntent, ServerMessage } from "../protocol";

export function useGameRoom(roomId: string, role: ClientRole, token: string) {
  const { view, present, reset, isPlaying, wait } = useDeckPresentation();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<PartySocket | null>(null);
  const pendingHelpers = useRef(new Map<string, {
    resolve: (result: DeckHelperResult | undefined) => void;
    reject: (error: Error) => void;
  }>());

  const host = useMemo(() => {
    const envHost = import.meta.env.VITE_PARTY_HOST as string | undefined;
    if (envHost) return envHost;
    return window.location.host;
  }, []);

  useEffect(() => {
    if (!roomId || !token || !role) return;
    setError(null);
    const socket = new PartySocket({
      host,
      party: "game-room",
      room: roomId,
      query: { role, token },
    });
    socketRef.current = socket;

    socket.addEventListener("open", () => setConnected(true));
    const helpers = pendingHelpers.current;
    const closeHelpers = () => {
      for (const pending of helpers.values()) pending.reject(new Error("The game room disconnected."));
      helpers.clear();
    };
    socket.addEventListener("close", () => {
      setConnected(false);
      reset();
      closeHelpers();
    });
    socket.addEventListener("message", (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as ServerMessage;
        if (msg.type === "deck-helper-result") {
          const pending = helpers.get(msg.id);
          helpers.delete(msg.id);
          if (msg.error) pending?.reject(new Error(msg.error));
          else if (pending) void wait().then(() => pending.resolve(msg.result));
          return;
        }
        if (msg.type === "error") {
          setError(msg.message);
          return;
        }
        if (msg.type === "state" || msg.type === "ended") {
          void present(msg.view, msg.steps);
          if (msg.sessionId) setSessionId(msg.sessionId);
          setError(null);
        }
      } catch {
        setError("Could not read a message from the game server.");
      }
    });

    return () => {
      closeHelpers();
      reset();
      socket.close();
      socketRef.current = null;
    };
  }, [host, roomId, role, token, present, reset, wait]);

  const sendIntent = useCallback((intent: GameIntent) => {
    if (isPlaying()) return;
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setError("Not connected to the game room.");
      return;
    }
    const msg: ClientMessage = { type: "intent", intent };
    setError(null);
    socket.send(JSON.stringify(msg));
  }, [isPlaying]);

  const runHelper = useCallback((helper: DeckHelper) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("Connect to a local player room before calling a deck helper."));
    }
    const id = crypto.randomUUID();
    return new Promise<DeckHelperResult | undefined>((resolve, reject) => {
      pendingHelpers.current.set(id, { resolve, reject });
      try {
        const msg: ClientMessage = { type: "deck-helper", id, helper };
        socket.send(JSON.stringify(msg));
      } catch (reason) {
        pendingHelpers.current.delete(id);
        reject(reason);
      }
    });
  }, []);

  return { view, sessionId, error, connected, sendIntent, runHelper };
}
