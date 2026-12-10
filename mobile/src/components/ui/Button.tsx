import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { layout, radius, spacing, useColors, type ColorToken, type Palette } from '@/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerGhost';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  variant?: ButtonVariant;
  loading?: boolean;
  fullWidth?: boolean;
  /** A leading icon (MU-071); the title still says what the button does. */
  icon?: IconName;
  /** Drawn before the title instead of an icon, e.g. a service's logo (MU-075). */
  leading?: React.ReactNode;
};

const variantStyles = (
  colors: Palette,
): Record<ButtonVariant, { background: string; border: string; text: ColorToken }> => ({
  primary: { background: colors.primary, border: colors.primary, text: 'onPrimary' },
  secondary: { background: colors.surface, border: colors.borderStrong, text: 'primary' },
  ghost: { background: 'transparent', border: 'transparent', text: 'primary' },
  danger: { background: colors.danger, border: colors.danger, text: 'onPrimary' },
  // A destructive action kept out of the way (MU-072): red words, no fill.
  dangerGhost: { background: 'transparent', border: 'transparent', text: 'danger' },
});

/** Button with primary/secondary/ghost/danger variants. Ignores presses while loading or disabled. */
export function Button({
  title,
  variant = 'primary',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  leading,
  onPress,
  ...rest
}: ButtonProps) {
  const inactive = Boolean(disabled) || loading;
  const colors = useColors();
  const look = variantStyles(colors)[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: look.background, borderColor: look.border },
        fullWidth && styles.fullWidth,
        pressed && styles.pressed,
        inactive && styles.inactive,
      ]}
      {...rest}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator testID="button-spinner" color={colors[look.text]} />
        ) : leading ? (
          leading
        ) : icon ? (
          <Icon name={icon} size={20} color={look.text} />
        ) : null}
        <AppText variant="label" color={look.text}>
          {title}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.input,
    borderWidth: layout.borderWidth,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  fullWidth: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.85 },
  inactive: { opacity: 0.5 },
});
