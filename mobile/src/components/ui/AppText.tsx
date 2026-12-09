import { Text, type TextProps } from 'react-native';

import { colors, textVariants, type ColorToken, type TextVariant } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  color?: ColorToken;
  align?: 'left' | 'center' | 'right';
};

/** All text in the app. Variants come from the typography tokens; font scaling stays on. */
export function AppText({ variant = 'body', color = 'text', align, style, ...rest }: AppTextProps) {
  const isHeading = variant === 'display' || variant === 'title' || variant === 'subtitle';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      style={[textVariants[variant], { color: colors[color] }, align && { textAlign: align }, style]}
      {...rest}
    />
  );
}
