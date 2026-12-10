import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * The Expo project that push tokens belong to (MU-065). It exists once the app is linked to
 * an Expo account with `eas init`; until then, and on the web, phone notifications are
 * not offered.
 */
export function pushProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const id = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return Platform.OS !== 'web' && typeof id === 'string' && id ? id : null;
}

/** Where a tapped notification opens: the role's list of alerts. */
export function alertsPath(
  role: string,
): '/parent/notifications' | '/student/notifications' | null {
  if (role === 'parent') {
    return '/parent/notifications';
  }
  return role === 'student' ? '/student/notifications' : null;
}
