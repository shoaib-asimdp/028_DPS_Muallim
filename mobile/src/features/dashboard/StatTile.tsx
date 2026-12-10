import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon, IconBadge, toneOf, type IconName } from '@/components/ui';
import { layout, radius, raised, spacing, useThemedStyles, type Palette } from '@/theme';

type Props = {
  label: string;
  value: string | number;
  /** A short note under the value, e.g. "2 overdue". */
  detail?: string;
  /** Draws the detail as needing attention (the words say it too). */
  attention?: boolean;
  onPress?: () => void;
  testID?: string;
  /** Beside the label (MU-071). */
  icon?: IconName;
};

/** A number with its label; tapping opens the screen behind it. */
export function StatTile({
  label,
  value,
  detail,
  attention = false,
  onPress,
  testID,
  icon,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[`${label}: ${value}`, detail].filter(Boolean).join(', ')}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={styles.head}>
        {icon ? <IconBadge name={icon} size={32} tone={attention ? 'danger' : undefined} /> : null}
        <AppText variant="label" color="textMuted" style={styles.label}>
          {label}
        </AppText>
      </View>
      <AppText variant="display">{String(value)}</AppText>
      {detail ? (
        <AppText variant="bodySmall" color={attention ? 'danger' : 'textMuted'}>
          {detail}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** A section heading with its icon (MU-071). */
export function SectionTitle({ title, icon }: { title: string; icon: IconName }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.section}>
      <Icon name={icon} size={22} color={toneOf(icon)} />
      <AppText variant="subtitle" role="heading">
        {title}
      </AppText>
    </View>
  );
}

/** Tiles two to a row on phones. */
export function TileGrid({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  return <View style={styles.grid}>{children}</View>;
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    tile: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: layout.borderWidth,
      borderRadius: radius.card,
      flexBasis: '45%',
      flexGrow: 1,
      gap: spacing.xs,
      minHeight: 44,
      padding: spacing.md,
      ...raised(colors),
    },
    pressed: { opacity: 0.7 },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    section: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },
    label: { flexShrink: 1 },
  });
