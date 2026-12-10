import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { layout, radius, spacing, useThemedStyles, type Palette } from '@/theme';

type Props = {
  label: string;
  value: string | number;
  /** A short note under the value, e.g. "2 overdue". */
  detail?: string;
  /** Draws the detail as needing attention (the words say it too). */
  attention?: boolean;
  onPress?: () => void;
  testID?: string;
};

/** A number with its label; tapping opens the screen behind it. */
export function StatTile({ label, value, detail, attention = false, onPress, testID }: Props) {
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
      <AppText variant="bodySmall" color="textMuted">
        {label}
      </AppText>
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
      padding: spacing.md,
    },
    pressed: { backgroundColor: colors.secondaryMuted },
    value: { fontWeight: '600' },
    section: { marginTop: spacing.sm, paddingHorizontal: spacing.xs },
  });
