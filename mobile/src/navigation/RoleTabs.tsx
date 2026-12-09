import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { Button } from '@/components/ui';
import { t, type StringKey } from '@/i18n';
import type { Role } from '@/session';
import { colors } from '@/theme';

export type TabSpec = { name: string; title: StringKey };

/** Each role's tabs, labels per ARCHITECTURE §5 (MU-009). */
export const ROLE_TABS: Record<Role, TabSpec[]> = {
  muallim: [
    { name: 'index', title: 'tabs.home' },
    { name: 'students', title: 'tabs.students' },
    { name: 'today', title: 'tabs.today' },
    { name: 'reports', title: 'tabs.reports' },
    { name: 'more', title: 'tabs.more' },
  ],
  parent: [
    { name: 'index', title: 'tabs.home' },
    { name: 'progress', title: 'tabs.progress' },
    { name: 'homework', title: 'tabs.homework' },
    { name: 'attendance', title: 'tabs.attendance' },
    { name: 'notifications', title: 'tabs.alerts' },
  ],
  student: [
    { name: 'index', title: 'tabs.home' },
    { name: 'lessons', title: 'tabs.lessons' },
    { name: 'homework', title: 'tabs.homework' },
    { name: 'mistakes', title: 'tabs.mistakes' },
    { name: 'revision', title: 'tabs.revision' },
  ],
};

function ProfileButton({ role }: { role: Exclude<Role, 'muallim'> }) {
  const router = useRouter();
  return (
    <Button
      title={t('profile.title')}
      variant="ghost"
      onPress={() => router.push(role === 'parent' ? '/parent/profile' : '/student/profile')}
    />
  );
}

/**
 * Bottom tabs for one role. Labels only for now (no icon set is installed yet). Parents
 * and students reach their Profile (password, sign out) from the header; the Muallim
 * has the More tab.
 */
export function RoleTabs({ role }: { role: Role }) {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
        tabBarLabelPosition: 'below-icon',
        headerRight: role === 'muallim' ? undefined : () => <ProfileButton role={role} />,
      }}
    >
      {ROLE_TABS[role].map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: t(tab.title) }} />
      ))}
    </Tabs>
  );
}
