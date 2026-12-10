import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, raised, spacing, useThemedStyles, type Palette } from '@/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { IconBadge } from './IconBadge';

type Props = {
  title: string;
  subtitle?: string;
  /** Shown on the right, e.g. a StatusChip. */
  accessory?: ReactNode;
  /** Shown in a soft badge at the start (MU-071). */
  icon?: IconName;
  onPress?: () => void;
  testID?: string;
};

/** One tappable row in a list (a student, a subject). */
export function ListRow({ title, subtitle, accessory, icon, onPress, testID }: Props) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon ? <IconBadge name={icon} /> : null}
      <View style={styles.text}>
        <AppText variant="subtitle">{title}</AppText>
        {subtitle ? (
          <AppText variant="bodySmall" color="textMuted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {accessory}
      {onPress ? <Icon name="chevron" size={22} directional /> : null}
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
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      ...raised(colors),
    },
    pressed: { opacity: 0.8 },
    text: { flex: 1, gap: spacing.xs },
  });
