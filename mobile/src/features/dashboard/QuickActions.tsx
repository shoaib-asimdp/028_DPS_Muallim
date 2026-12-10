import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, IconSquare, type IconName } from '@/components/ui';
import { t, type StringKey } from '@/i18n';
import { radius, raised, spacing, useThemedStyles, type Palette } from '@/theme';

const ACTIONS: { label: StringKey; icon: IconName; href: Href }[] = [
  { label: 'dash.quick.today', icon: 'today', href: '/muallim/today' },
  { label: 'dash.quick.students', icon: 'students', href: '/muallim/students' },
  { label: 'dash.quick.homework', icon: 'homework', href: '/muallim/homework' },
  { label: 'dash.quick.reports', icon: 'reports', href: '/muallim/reports' },
];

/** The Muallim's everyday jobs, one tap from home (MU-074). */
export function QuickActions() {
  const router = useRouter();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row} testID="quick-actions">
      {ACTIONS.map((action) => (
        <Pressable
          key={action.label}
          accessibilityRole="button"
          accessibilityLabel={t(action.label)}
          onPress={() => router.push(action.href)}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <IconSquare name={action.icon} size={44} />
          <AppText variant="caption" style={styles.label} numberOfLines={2}>
            {t(action.label)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: spacing.sm,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.md,
      ...raised(colors),
    },
    action: {
      flex: 1,
      alignItems: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.xs,
      borderRadius: radius.input,
      minHeight: 44,
    },
    pressed: { backgroundColor: colors.secondaryMuted },
    label: { textAlign: 'center', fontWeight: '600', color: colors.text },
  });
