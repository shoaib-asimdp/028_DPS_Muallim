import { Stack } from 'expo-router';

import { t } from '@/i18n';
import type { Role } from '@/session';

/** Stack navigator shared by the three role groups; each later gets its own tabs. */
export function RoleStack({ role }: { role: Role }) {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: t(`role.${role}`) }} />
    </Stack>
  );
}
