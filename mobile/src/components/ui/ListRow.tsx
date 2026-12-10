import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { layout, radius, spacing, useThemedStyles, type Palette } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import { useInListGroup } from './ListGroup';

type Props = {
  title: string;
  subtitle?: string;
  /** Shown on the right, e.g. a StatusChip. */
  accessory?: ReactNode;
  /** Shown at the start, e.g. an Avatar. */
  leading?: ReactNode;
  onPress?: () => void;
  testID?: string;
};

/**
 * One row of a list (a student, a lesson). Inside a ListGroup it shares the group's
 * panel; on its own it has a frame of its own. Rows that open something end in a chevron.
 */
export function ListRow({ title, subtitle, accessory, leading, onPress, testID }: Props) {
  const styles = useThemedStyles(makeStyles);
  const grouped = useInListGroup();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !grouped && styles.framed, pressed && styles.pressed]}
    >
      {leading}
      <View style={styles.text}>
        <AppText variant="body" style={styles.title}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="bodySmall" color="textMuted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {accessory}
      {onPress ? <Icon name="chevron" size={20} color="borderStrong" directional /> : null}
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 56,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      backgroundColor: colors.surface,
    },
    framed: {
      borderRadius: radius.card,
      borderWidth: layout.borderWidth,
      borderColor: colors.border,
    },
    pressed: { backgroundColor: colors.secondaryMuted },
    text: { flex: 1, gap: 2 },
    title: { fontWeight: '600' },
  });
