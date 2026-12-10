import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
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
import { Platform } from 'react-native';

import { useAuth } from '@/auth';

import { alertsPath, pushProjectId } from './config';
import { notificationsModule, type Notifications } from './notifications';

/** unavailable: not offered (no Expo project, the web, or the Muallim). */
export type PushStatus = 'unavailable' | 'checking' | 'off' | 'on' | 'blocked' | 'failed';

type PushValue = { status: PushStatus; turnOn: () => Promise<void> };

const PushContext = createContext<PushValue>({
  status: 'unavailable',
  turnOn: () => Promise.resolve(),
});

const CHANNEL = 'default';

type Permission = Awaited<ReturnType<Notifications['getPermissionsAsync']>>;

function isGranted(Notifications: Notifications, permission: Permission): boolean {
  return (
    permission.granted ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

/**
 * Phone notifications for parents and students (MU-065). Nothing is asked at start-up: the
 * person turns them on from their Profile. Once allowed, the phone's Expo push token is
 * registered for this account on every sign-in and removed on sign-out. Tapping a
 * notification opens the account's alerts.
 */
export function PushProvider({ children }: { children: ReactNode }) {
  const module = notificationsModule();
  if (!module) {
    return <PushContext.Provider value={UNAVAILABLE}>{children}</PushContext.Provider>;
  }
  return <ActivePushProvider Notifications={module}>{children}</ActivePushProvider>;
}

const UNAVAILABLE: PushValue = { status: 'unavailable', turnOn: () => Promise.resolve() };

function ActivePushProvider({
  children,
  Notifications,
}: {
  children: ReactNode;
  Notifications: Notifications;
}) {
  const { user, request, onSignOut } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const projectId = pushProjectId();
  const role = user?.role ?? null;
  const offered = Boolean(projectId) && (role === 'parent' || role === 'student');
  const [checked, setChecked] = useState<{ user: unknown; status: PushStatus } | null>(null);
  const tokenRef = useRef<string | null>(null);

  const register = useCallback(async () => {
    if (!projectId) {
      return false;
    }
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Muallim',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await request('PUT', '/devices', { body: { token, platform: Platform.OS } });
    tokenRef.current = token;
    return true;
  }, [Notifications, projectId, request]);

  // On sign-in (and a new account object after a password change): register again when
  // already allowed; never ask here.
  useEffect(() => {
    if (!offered) {
      return;
    }
    let cancelled = false;
    const settle = (status: PushStatus) => {
      if (!cancelled) {
        setChecked({ user, status });
      }
    };
    void (async () => {
      try {
        const permission = await Notifications.getPermissionsAsync();
        if (!isGranted(Notifications, permission)) {
          settle(permission.canAskAgain ? 'off' : 'blocked');
          return;
        }
        settle((await register()) ? 'on' : 'failed');
      } catch {
        settle('failed'); // offline, or no push service: the Profile offers to try again
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [Notifications, offered, register, user]);

  // Sign-out: this phone stops getting this account's notifications.
  useEffect(
    () =>
      onSignOut(async (send) => {
        const token = tokenRef.current;
        tokenRef.current = null;
        if (token) {
          await send('POST', '/devices/remove', { body: { token } });
        }
      }),
    [onSignOut],
  );

  // A notification arriving while the app is open: refresh the unread count and lists.
  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      // An online class invitation shows its Join button straight away (MU-069).
      void queryClient.invalidateQueries({ queryKey: ['meetings'] });
    });
    return () => received.remove();
  }, [Notifications, queryClient]);

  // Tapped (also the one that opened the app): show the alerts.
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const path = role ? alertsPath(role) : null;
    if (!last || !path) {
      return;
    }
    Notifications.clearLastNotificationResponse();
    router.push(path);
  }, [Notifications, last, role, router]);

  const turnOn = useCallback(async () => {
    setChecked({ user, status: 'checking' });
    try {
      const permission = await Notifications.requestPermissionsAsync();
      if (!isGranted(Notifications, permission)) {
        setChecked({ user, status: permission.canAskAgain ? 'off' : 'blocked' });
        return;
      }
      setChecked({ user, status: (await register()) ? 'on' : 'failed' });
    } catch {
      setChecked({ user, status: 'failed' });
    }
  }, [Notifications, register, user]);

  const status: PushStatus = !offered
    ? 'unavailable'
    : checked?.user === user
      ? checked.status
      : 'checking';
  const value = useMemo(() => ({ status, turnOn }), [status, turnOn]);
  return <PushContext.Provider value={value}>{children}</PushContext.Provider>;
}

export function usePush(): PushValue {
  return useContext(PushContext);
}
