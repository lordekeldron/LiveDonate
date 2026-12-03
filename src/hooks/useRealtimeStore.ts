import { useCallback, useEffect, useRef, useState } from 'react';
import { INITIAL_APP_STATE } from '../shared/seedData.ts';
import type {
  AlertEventType,
  AlertRuleConfig,
  AppState,
  ModerationItem,
  WsServerEvent,
} from '../shared/types.ts';

export interface RealtimeStoreOptions {
  mode: 'streamer' | 'overlay' | 'tip';
  authToken?: string | null;
  overlayToken?: string;
}

export interface RealtimeStoreResult {
  state: AppState;
  connected: boolean;
  loading: boolean;
  activeOverlayAlert: ModerationItem | null;
  dismissOverlayAlert: () => void;
  refreshState: () => Promise<void>;
}

export function useRealtimeStore({
  mode,
  authToken,
  overlayToken,
}: RealtimeStoreOptions): RealtimeStoreResult {
  const [state, setState] = useState<AppState>(INITIAL_APP_STATE);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [alertQueue, setAlertQueue] = useState<ModerationItem[]>([]);
  const [activeOverlayAlert, setActiveOverlayAlert] = useState<ModerationItem | null>(null);
  const timerRef = useRef<number | null>(null);

  const refreshState = useCallback(async () => {
    if (mode === 'tip') {
      setLoading(false);
      return;
    }
    if (mode === 'streamer' && !authToken) {
      setLoading(false);
      return;
    }

    try {
      if (mode === 'overlay') {
        const token = overlayToken || INITIAL_APP_STATE.wallet.streamlabsOverlayToken;
        const res = await fetch(`/api/public/overlay-state?token=${encodeURIComponent(token)}`);
        if (res.ok) {
          const data = (await res.json()) as {
            alertRules: Record<AlertEventType, AlertRuleConfig>;
          };
          setState((prev) => ({ ...prev, alertRules: data.alertRules }));
        }
        return;
      }

      const res = await fetch('/api/state', {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.ok) {
        const data = (await res.json()) as AppState;
        setState(data);
      }
    } catch (err) {
      console.error('Failed to fetch initial state:', err);
    } finally {
      setLoading(false);
    }
  }, [mode, authToken, overlayToken]);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    if (mode === 'tip') return;
    if (mode === 'streamer' && !authToken) {
      setConnected(false);
      return;
    }

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;

    function connect() {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const tokenParam =
        mode === 'overlay'
          ? overlayToken || INITIAL_APP_STATE.wallet.streamlabsOverlayToken
          : authToken || '';
      const wsUrl = `${proto}//${window.location.host}/ws?role=${mode}&token=${encodeURIComponent(tokenParam)}`;
      ws = new WebSocket(wsUrl);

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
            case 'overlay:sync':
              setState((prev) => ({
                ...prev,
                alertRules: msg.payload.alertRules,
              }));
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
  }, [mode, authToken, overlayToken]);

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
