import { Stack } from 'expo-router';

import { LoadingState, Screen } from '@/components/ui';
import { t } from '@/i18n';
import { useSession } from '@/session';

import { useHeaderOptions } from './headerOptions';

/**
 * Root stack. Each role's screens live under their own URL prefix (/muallim, /parent,
 * /student) and are mounted only for that role: Stack.Protected removes the other groups,
 * so opening another role's URL (e.g. a deep link) falls back to the anchor route `index`,
 * which redirects to the right home. A user who must replace a temporary password only
 * gets /change-password. This is a UX guard only; the API enforces permissions.
 */
export function RootNavigator() {
  const session = useSession();
  const header = useHeaderOptions();

  if (session.status === 'loading') {
    return (
      <Screen centered scroll={false} edges={['top', 'bottom', 'left', 'right']}>
        <LoadingState />
      </Screen>
    );
  }

  const signedIn = session.status === 'signedIn';
  // Role areas stay closed until a temporary password has been replaced.
  const role = signedIn && !session.mustChangePassword ? session.role : null;

  return (
    <Stack screenOptions={{ ...header, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="change-password" />
        <Stack.Screen name="quran" options={{ headerShown: true, title: t('quran.title') }} />
        <Stack.Screen name="book/[bookId]" options={{ headerShown: true }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'muallim'}>
        <Stack.Screen name="muallim" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'parent'}>
        <Stack.Screen name="parent" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'student'}>
        <Stack.Screen name="student" />
      </Stack.Protected>
      <Stack.Screen name="+not-found" options={{ headerShown: true }} />
    </Stack>
  );
}
