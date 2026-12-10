import { Stack } from 'expo-router';

import { t } from '@/i18n';

export default function AuthLayout() {
  return (
    <Stack>
      <Stack.Screen name="login" options={{ title: t('auth.title'), headerShown: false }} />
    </Stack>
  );
}
