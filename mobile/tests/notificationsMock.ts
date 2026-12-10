/**
 * expo-notifications for tests (MU-065). Tests set the phone's permission, see the token,
 * and simulate a notification arriving or being tapped.
 */
import { useSyncExternalStore } from 'react';

type Permission = { granted: boolean; canAskAgain: boolean; status: string };

const state = {
  permission: { granted: false, canAskAgain: true, status: 'undetermined' } as Permission,
  /** What the person answers when asked. */
  answer: { granted: true, canAskAgain: true, status: 'granted' } as Permission,
  token: 'ExponentPushToken[test-phone-0001]',
  last: null as { notification: unknown; actionIdentifier: string } | null,
};
const received = new Set<() => void>();
const lastListeners = new Set<() => void>();

export function setPermission(granted: boolean, canAskAgain = true): void {
  state.permission = { granted, canAskAgain, status: granted ? 'granted' : 'denied' };
}

export function answerWith(granted: boolean, canAskAgain = true): void {
  state.answer = { granted, canAskAgain, status: granted ? 'granted' : 'denied' };
}

export function receiveNotification(): void {
  received.forEach((listener) => listener());
}

export function tapNotification(): void {
  state.last = { notification: {}, actionIdentifier: 'expo.modules.notifications.actions.DEFAULT' };
  lastListeners.forEach((listener) => listener());
}

export function resetNotifications(): void {
  state.permission = { granted: false, canAskAgain: true, status: 'undetermined' };
  state.answer = { granted: true, canAskAgain: true, status: 'granted' };
  state.last = null;
  received.clear();
  lastListeners.clear();
  Object.values(notificationsModule).forEach((value) => {
    if (typeof value === 'function' && 'mockClear' in value) {
      (value as jest.Mock).mockClear();
    }
  });
}

export const notificationsModule = {
  __esModule: true,
  AndroidImportance: { HIGH: 4 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ ...state.permission })),
  requestPermissionsAsync: jest.fn(() => {
    state.permission = { ...state.answer };
    return Promise.resolve({ ...state.answer });
  }),
  getExpoPushTokenAsync: jest.fn(() => Promise.resolve({ type: 'expo', data: state.token })),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  addNotificationReceivedListener: jest.fn((listener: () => void) => {
    received.add(listener);
    return { remove: () => received.delete(listener) };
  }),
  useLastNotificationResponse: () =>
    useSyncExternalStore(
      (listener) => {
        lastListeners.add(listener);
        return () => lastListeners.delete(listener);
      },
      () => state.last,
    ),
  clearLastNotificationResponse: jest.fn(() => {
    state.last = null;
  }),
};
