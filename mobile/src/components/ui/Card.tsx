import { StyleSheet, View, type ViewProps } from 'react-native';

import { layout, radius, raised, spacing, useThemedStyles, type Palette } from '@/theme';

/** Surface container for grouped content. */
export function Card({ style, ...rest }: ViewProps) {
  const styles = useThemedStyles(makeStyles);
  return <View style={[styles.card, style]} {...rest} />;
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: layout.borderWidth,
      borderRadius: radius.card,
      padding: spacing.lg,
      gap: spacing.sm,
      ...raised(colors),
    },
  });
