import { useCallback, useEffect, useRef, useState } from 'react';
import { INITIAL_APP_STATE } from '../shared/seedData.ts';
import type { AppState, ModerationItem, WsServerEvent } from '../shared/types.ts';

export interface RealtimeStoreResult {
  state: AppState;
  connected: boolean;
  loading: boolean;
  activeOverlayAlert: ModerationItem | null;
  dismissOverlayAlert: () => void;
  refreshState: () => Promise<void>;
}

export function useRealtimeStore(): RealtimeStoreResult {
  const [state, setState] = useState<AppState>(INITIAL_APP_STATE);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [alertQueue, setAlertQueue] = useState<ModerationItem[]>([]);
  const [activeOverlayAlert, setActiveOverlayAlert] = useState<ModerationItem | null>(null);
  const timerRef = useRef<number | null>(null);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = (await res.json()) as AppState;
        setState(data);
      }
    } catch (err) {
      console.error('Failed to fetch initial state:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;

    function connect() {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);

      ws.onopen = () => {
        if (!unmounted) setConnected(true);
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(event.data as string) as WsServerEvent;
          switch (msg.type) {
            case 'state:sync':
              setState(msg.payload);
              setLoading(false);
              break;
            case 'moderation:queued':
              setState((prev) => {
                if (prev.moderationQueue.some((i) => i.id === msg.payload.id)) return prev;
                return {
                  ...prev,
                  moderationQueue: [msg.payload, ...prev.moderationQueue],
                };
              });
              break;
            case 'moderation:updated':
              setState((prev) => ({
                ...prev,
                moderationQueue: prev.moderationQueue.map((i) =>
                  i.id === msg.payload.id ? msg.payload : i,
                ),
              }));
              break;
            case 'alert:trigger':
              setAlertQueue((prev) => [...prev, msg.payload]);
              break;
            case 'chat:message':
              setState((prev) => {
                if (prev.chatMessages.some((m) => m.id === msg.payload.id)) return prev;
                return {
                  ...prev,
                  chatMessages: [...prev.chatMessages, msg.payload].slice(-200),
                };
              });
              break;
            case 'chat:moderated':
              setState((prev) => ({
                ...prev,
                chatMessages: prev.chatMessages.map((m) =>
                  m.id === msg.payload.id
                    ? {
                        ...m,
                        deleted: true,
                        timedOut: msg.payload.action === 'timeout',
                      }
                    : m,
                ),
              }));
              break;
            case 'stats:updated':
              setState((prev) => ({
                ...prev,
                platformStats: msg.payload,
              }));
              break;
          }
        } catch (err) {
          console.error('Invalid WS message:', err);
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimer = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws?.close();
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  // Process alert queue sequentially
  useEffect(() => {
    if (activeOverlayAlert || alertQueue.length === 0) return;

    const nextAlert = alertQueue[0];
    setAlertQueue((prev) => prev.slice(1));
    setActiveOverlayAlert(nextAlert);

    const rule = state.alertRules[nextAlert.type];
    const baseMs = rule?.durationMs ?? 6000;
    const duration =
      nextAlert.type === 'donation' && (nextAlert.amountUsd ?? 0) >= 50
        ? Math.min(12000, baseMs + 2500)
        : baseMs;

    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setActiveOverlayAlert(null);
    }, duration);
  }, [activeOverlayAlert, alertQueue, state.alertRules]);

  const dismissOverlayAlert = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setActiveOverlayAlert(null);
  }, []);

  return {
    state,
    connected,
    loading,
    activeOverlayAlert,
    dismissOverlayAlert,
    refreshState,
  };
}
