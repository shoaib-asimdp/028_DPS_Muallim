import { requireOptionalNativeModule } from 'expo';
import type * as NotificationsModule from 'expo-notifications';

export type Notifications = typeof NotificationsModule;

let loaded: Notifications | null | undefined;

/**
 * expo-notifications, or null when this app build lacks its native modules (some Expo Go
 * builds have no ExpoApplication). Loading it then would stop the whole app at start-up,
 * so push is simply not offered instead.
 */
export function notificationsModule(): Notifications | null {
  if (loaded === undefined) {
    // Checked first: loading it and catching the error still shows the error in development.
    if (!requireOptionalNativeModule('ExpoApplication')) {
      loaded = null;
      return loaded;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const module = require('expo-notifications') as Notifications;
      // Shown while the app is open too, without sound; the lists refresh (PushProvider).
      module.setNotificationHandler({
        handleNotification: () =>
          Promise.resolve({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: false,
          }),
      });
      loaded = module;
    } catch {
      loaded = null;
    }
  }
  return loaded;
}

/** For tests: load again on the next call. */
export function resetNotificationsModule(): void {
  loaded = undefined;
}
