import { Stack } from 'expo-router';

/** Each role's area: the tab bar, with detail screens pushed on top of it. */
export function RoleStack() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}
