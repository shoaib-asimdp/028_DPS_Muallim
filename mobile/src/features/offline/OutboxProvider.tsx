import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/auth';
import { readOffline, writeOffline } from '@/services/offlineStorage';

import { addItem, outcomeOf, refusalText, type NewOutboxItem, type OutboxItem } from './outbox';

type OutboxValue = {
  items: OutboxItem[];
  /** False while the phone reports no connection. */
  online: boolean;
  sending: boolean;
  /** Keep a save on the phone; resolves once it is stored. */
  enqueue: (item: NewOutboxItem) => Promise<void>;
  /** Send waiting saves now (also done on reconnecting and when the app opens). */
  sendNow: () => Promise<void>;
  discard: (id: string) => Promise<void>;
};

const OutboxContext = createContext<OutboxValue | null>(null);
const STORE = 'outbox';

/**
 * The outbox (MU-064): Today saves made without a connection, kept on the phone per account
 * and sent in the order they were made. A save the server refuses stays with its reason until
 * the Muallim discards it; connection trouble and server faults just stop until next time.
 */
export function OutboxProvider({ children }: { children: ReactNode }) {
  const { user, request } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  // Stored with its account, so another account's list is never shown, even for a moment.
  const [list, setList] = useState<{ owner: string | null; items: OutboxItem[] }>({
    owner: null,
    items: [],
  });
  const items = useMemo(() => (list.owner === userId ? list.items : []), [list, userId]);
  const [online, setOnline] = useState(true);
  const [sending, setSending] = useState(false);
  const itemsRef = useRef<OutboxItem[]>([]);
  const userRef = useRef<string | null>(userId);
  const sendingRef = useRef(false);

  const commit = useCallback(
    async (owner: string, change: (current: OutboxItem[]) => OutboxItem[]) => {
      if (userRef.current !== owner) {
        return; // signed out meanwhile: the outbox is gone
      }
      const next = change(itemsRef.current);
      itemsRef.current = next;
      setList({ owner, items: next });
      await writeOffline(owner, STORE, next);
    },
    [],
  );

  const send = useCallback(async () => {
    const owner = userRef.current;
    if (!owner || sendingRef.current) {
      return;
    }
    sendingRef.current = true;
    setSending(true);
    try {
      for (;;) {
        const next = itemsRef.current.find((item) => !item.error);
        if (!next || userRef.current !== owner) {
          break;
        }
        try {
          if (next.kind === 'attendance') {
            await request('PUT', `/attendance?date=${next.date}`, {
              body: { records: next.records },
            });
          } else {
            await request('POST', '/progress/bulk', { body: { entries: next.entries } });
          }
          await commit(owner, (current) => current.filter((item) => item.id !== next.id));
          for (const key of [
            next.kind === 'attendance' ? 'attendance' : 'progress',
            'dashboard',
            'report',
          ]) {
            void queryClient.invalidateQueries({ queryKey: [key] });
          }
        } catch (error) {
          if (outcomeOf(error) === 'stop') {
            break;
          }
          const reason = refusalText(error);
          await commit(owner, (current) =>
            current.map((item) => (item.id === next.id ? { ...item, error: reason } : item)),
          );
        }
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [commit, queryClient, request]);

  // Load this account's outbox; nothing of another account is ever shown or sent.
  useEffect(() => {
    userRef.current = userId;
    itemsRef.current = [];
    if (!userId) {
      return;
    }
    let cancelled = false;
    void readOffline<OutboxItem[]>(userId, STORE).then((stored) => {
      if (cancelled || userRef.current !== userId) {
        return;
      }
      // Keep anything saved while the stored list was loading.
      itemsRef.current = [...(stored ?? []), ...itemsRef.current];
      setList({ owner: userId, items: itemsRef.current });
      if (itemsRef.current.length) {
        void send();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, send]);

  // Send when the connection comes back and when the app returns to the front.
  useEffect(() => {
    let wasOnline = true;
    const stopNet = NetInfo.addEventListener((state) => {
      const isOnline = state.isConnected !== false && state.isInternetReachable !== false;
      setOnline(isOnline);
      if (isOnline && !wasOnline) {
        void queryClient.invalidateQueries({ queryKey: ['attendance', 'day'] });
        void send();
      }
      wasOnline = isOnline;
    });
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void send();
      }
    });
    return () => {
      stopNet();
      app.remove();
    };
  }, [queryClient, send]);

  const enqueue = useCallback(
    async (item: NewOutboxItem) => {
      const owner = userRef.current;
      if (!owner) {
        throw new Error('Not signed in');
      }
      await commit(owner, (current) => addItem(current, item, randomUUID(), new Date()));
    },
    [commit],
  );

  const discard = useCallback(
    async (id: string) => {
      const owner = userRef.current;
      if (owner) {
        await commit(owner, (current) => current.filter((item) => item.id !== id));
      }
    },
    [commit],
  );

  const value = useMemo<OutboxValue>(
    () => ({ items, online, sending, enqueue, sendNow: send, discard }),
    [items, online, sending, enqueue, send, discard],
  );
  return <OutboxContext.Provider value={value}>{children}</OutboxContext.Provider>;
}

export function useOutbox(): OutboxValue {
  const value = useContext(OutboxContext);
  if (!value) {
    throw new Error('useOutbox must be used inside OutboxProvider');
  }
  return value;
}
