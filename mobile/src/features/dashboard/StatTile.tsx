import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, IconSquare, type IconName } from '@/components/ui';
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
  /** Shown in a tinted square at the top (MU-074); red when the tile needs attention. */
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
        {icon ? <IconSquare name={icon} size={32} attention={attention} /> : null}
        <AppText variant="bodySmall" color="textMuted" style={styles.label}>
          {label}
        </AppText>
      </View>
      <AppText variant="display" style={styles.value}>
        {String(value)}
      </AppText>
      {detail ? (
        <AppText variant="bodySmall" color={attention ? 'danger' : 'textMuted'}>
          {detail}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** A quiet heading above a part of the screen. */
export function SectionTitle({ title }: { title: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <AppText variant="label" color="textMuted" role="heading" style={styles.section}>
      {title}
    </AppText>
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
      gap: 2,
      minHeight: 44,
      padding: spacing.lg,
      ...raised(colors),
    },
    pressed: { backgroundColor: colors.secondaryMuted },
    value: { fontWeight: '700', marginTop: spacing.xs },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    label: { flex: 1 },
    section: { marginTop: spacing.sm, paddingHorizontal: spacing.xs },
  });
