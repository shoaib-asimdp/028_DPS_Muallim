import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';

import { Button, Icon, type IconName } from '@/components/ui';
import { useUnreadCount } from '@/features/notifications/api';
import { badgeText } from '@/features/notifications/target';
import { t, type StringKey } from '@/i18n';
import type { Role } from '@/session';
import { useColors, useThemedStyles, type Palette } from '@/theme';

import { useHeaderOptions } from './headerOptions';

export type TabSpec = { name: string; title: StringKey };

/** Each tab's icon (MU-071). */
const TAB_ICONS: Record<string, IconName> = {
  index: 'home',
  students: 'students',
  today: 'today',
  reports: 'reports',
  more: 'more',
  progress: 'progress',
  homework: 'homework',
  attendance: 'attendance',
  notifications: 'alerts',
  lessons: 'lessons',
  mistakes: 'mistakes',
  revision: 'revision',
};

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

const LABEL = { fontSize: 12, fontWeight: '600' } as const;

function tabIcon(name: string) {
  const icon = TAB_ICONS[name] ?? 'home';
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={icon} size={size} tint={color} />;
  }
  return TabIcon;
}

/** A tab label with the unread count beside it, where it is read with the label. */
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
 * Bottom tabs for one role, each with an icon above its label (MU-071). Parents
 * and students reach their Profile (password, sign out) from the header; the Muallim
 * has the More tab.
 */
export function RoleTabs({ role }: { role: Role }) {
  const colors = useColors();
  const header = useHeaderOptions();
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
        ...header,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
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
                  tabBarIcon: tabIcon(tab.name),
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
              : {
                  title: t(tab.title),
                  tabBarIcon: tabIcon(tab.name),
                  // Home says so in its own large title; no second, smaller one above it. The
                  // Muallim's has no header buttons, so no header at all.
                  ...(tab.name === 'index'
                    ? { headerTitle: '', headerShown: role !== 'muallim' }
                    : {}),
                }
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
