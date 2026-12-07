'use client';

import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useEffect, useRef, useState } from 'react';
import type { ParcelTrackingUpdate, PortalParcelUpdate } from '@/types/tracking';

export type ParcelWebSocketStatus = 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';

const WEBSOCKET_ENDPOINT =
  process.env.NEXT_PUBLIC_WEBSOCKET_URL || 'http://localhost:8080/ws-swiftdrop';

/**
 * Generic STOMP topic subscription hook for role portals (Admin, Courier, Merchant)
 * and live tracking feeds.
 *
 * - Connects lazily only when {@code topic} is non-empty.
 * - Coalesces rapid message bursts (e.g., merchant bulk uploads) via {@code debounceMs}.
 * - Automatically reconnects on socket drops and cleans up timers/subscriptions on unmount.
 */
export function useStompTopic<T = PortalParcelUpdate>(
  topic: string | null | undefined,
  onMessage: (payload: T) => void,
  debounceMs = 300
): ParcelWebSocketStatus {
  const normalizedTopic = topic?.trim() ?? '';
  const [status, setStatus] = useState<ParcelWebSocketStatus>(() =>
    normalizedTopic ? 'RECONNECTING' : 'DISCONNECTED'
  );
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!normalizedTopic) {
      queueMicrotask(() => setStatus('DISCONNECTED'));
      return;
    }

    let subscription: StompSubscription | undefined;
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;
    let isActive = true;
    let isConnected = false;

    queueMicrotask(() => {
      if (isActive && !isConnected) {
        setStatus('RECONNECTING');
      }
    });

    const client = new Client({
      webSocketFactory: () => new SockJS(WEBSOCKET_ENDPOINT),
      reconnectDelay: 5000,
      onConnect: () => {
        if (!isActive) {
          return;
        }
        isConnected = true;

        subscription = client.subscribe(normalizedTopic, (message: IMessage) => {
          try {
            const payload = JSON.parse(message.body) as T;
            if (debounceMs > 0) {
              if (debounceTimer !== undefined) {
                clearTimeout(debounceTimer);
              }
              debounceTimer = setTimeout(() => {
                debounceTimer = undefined;
                if (isActive) {
                  onMessageRef.current(payload);
                }
              }, debounceMs);
            } else {
              onMessageRef.current(payload);
            }
          } catch (error) {
            console.error('Unable to parse STOMP topic message.', error);
          }
        });
        setStatus('CONNECTED');
      },
      onDisconnect: () => {
        isConnected = false;
        if (isActive) {
          setStatus('DISCONNECTED');
        }
      },
      onWebSocketClose: () => {
        isConnected = false;
        if (isActive) {
          setStatus('RECONNECTING');
        }
      },
      onStompError: () => {
        isConnected = false;
        if (isActive) {
          setStatus('RECONNECTING');
        }
      },
    });

    client.activate();

    return () => {
      isActive = false;
      if (debounceTimer !== undefined) {
        clearTimeout(debounceTimer);
      }
      subscription?.unsubscribe();
      void client.deactivate();
    };
  }, [normalizedTopic, debounceMs]);

  return status;
}

export function useParcelWebSocket(
  trackingNumber: string,
  onUpdate: (update: ParcelTrackingUpdate) => void
): ParcelWebSocketStatus {
  const [status, setStatus] = useState<ParcelWebSocketStatus>(() =>
    trackingNumber.trim() ? 'RECONNECTING' : 'DISCONNECTED'
  );
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    const normalizedTrackingNumber = trackingNumber.trim();
    if (!normalizedTrackingNumber) {
      queueMicrotask(() => setStatus('DISCONNECTED'));
      return;
    }

    let subscription: StompSubscription | undefined;
    let isActive = true;

    const client = new Client({
      webSocketFactory: () => new SockJS(WEBSOCKET_ENDPOINT),
      reconnectDelay: 5000,
      onConnect: () => {
        if (!isActive) {
          return;
        }

        subscription = client.subscribe(
          `/topic/parcels/${encodeURIComponent(normalizedTrackingNumber)}`,
          (message: IMessage) => {
            try {
              const update = JSON.parse(message.body) as ParcelTrackingUpdate;
              onUpdateRef.current(update);
            } catch (error) {
              console.error('Unable to parse parcel tracking update.', error);
            }
          }
        );
        setStatus('CONNECTED');
      },
      onDisconnect: () => {
        if (isActive) {
          setStatus('DISCONNECTED');
        }
      },
      onWebSocketClose: () => {
        if (isActive) {
          setStatus('RECONNECTING');
        }
      },
      onStompError: () => {
        if (isActive) {
          setStatus('RECONNECTING');
        }
      },
    });

    client.activate();

    return () => {
      isActive = false;
      subscription?.unsubscribe();
      void client.deactivate();
    };
  }, [trackingNumber]);

  return status;
}
