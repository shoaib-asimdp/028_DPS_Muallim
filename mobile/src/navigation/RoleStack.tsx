import { Stack } from 'expo-router';

import { useHeaderOptions } from './headerOptions';

/** Each role's area: the tab bar, with detail screens pushed on top of it. */
export function RoleStack() {
  const header = useHeaderOptions();
  return (
    <Stack screenOptions={header}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}
