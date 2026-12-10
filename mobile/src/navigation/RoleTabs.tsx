import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';

import { Button } from '@/components/ui';
import { useUnreadCount } from '@/features/notifications/api';
import { badgeText } from '@/features/notifications/target';
import { t, type StringKey } from '@/i18n';
import type { Role } from '@/session';
import { useColors, useThemedStyles, type Palette } from '@/theme';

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

const LABEL = { fontSize: 14, fontWeight: '600' } as const;

/** A tab label with the unread count beside it. The built-in badge sits on the icon, and
 * these tabs have no icons, so it would never show. */
function BadgeLabel({ title, badge, color }: { title: string; badge?: string; color: ColorValue }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.label}>
      <Text style={[LABEL, { color }]}>{title}</Text>
      {badge ? (
        <View style={styles.badge} testID="alerts-badge">
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Students have no Alerts tab: the header shows the unread count and opens the list. */
function StudentHeader({ unread }: { unread: number | undefined }) {
  const router = useRouter();
  return (
    <>
      <Button
        title={unread ? t('alerts.withCount', { count: unread }) : t('tabs.alerts')}
        variant="ghost"
        onPress={() => router.push('/student/notifications')}
      />
      <ProfileButton role="student" />
    </>
  );
}

/**
 * Bottom tabs for one role. Labels only for now (no icon set is installed yet). Parents
 * and students reach their Profile (password, sign out) from the header; the Muallim
 * has the More tab.
 */
export function RoleTabs({ role }: { role: Role }) {
  const colors = useColors();
  const unread = useUnreadCount(role !== 'muallim').data;
  let headerRight: (() => React.JSX.Element) | undefined;
  if (role === 'student') {
    headerRight = () => <StudentHeader unread={unread} />;
  } else if (role === 'parent') {
    headerRight = () => <ProfileButton role="parent" />;
  }
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
        tabBarLabelPosition: 'below-icon',
        headerRight,
      }}
    >
      {ROLE_TABS[role].map((tab, index, tabs) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={
            tab.name === 'notifications'
              ? {
                  title: t(tab.title),
                  tabBarLabel: ({ color }) => (
                    <BadgeLabel title={t(tab.title)} badge={badgeText(unread)} color={color} />
                  ),
                  // Same form as the other tabs, with the unread count in words.
                  tabBarAccessibilityLabel: [
                    t(tab.title),
                    unread ? t('alerts.unreadCount', { count: unread }) : null,
                    `tab, ${index + 1} of ${tabs.length}`,
                  ]
                    .filter(Boolean)
                    .join(', '),
                }
              : { title: t(tab.title) }
          }
        />
      ))}
    </Tabs>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    label: { alignItems: 'center', flexDirection: 'row', gap: 4 },
    badge: {
      alignItems: 'center',
      backgroundColor: colors.danger,
      borderRadius: 10,
      minWidth: 20,
      paddingHorizontal: 5,
    },
    badgeText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
  });
