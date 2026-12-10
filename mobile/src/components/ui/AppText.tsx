import { Text, type TextProps } from 'react-native';

import { getLanguage } from '@/i18n';
import { textVariants, urduTextVariants, useColors, type ColorToken, type TextVariant } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  color?: ColorToken;
  align?: 'left' | 'center' | 'right';
};

/** All text in the app. Variants come from the typography tokens; font scaling stays on. */
export function AppText({ variant = 'body', color = 'text', align, style, ...rest }: AppTextProps) {
  const colors = useColors();
  const isHeading = variant === 'display' || variant === 'title' || variant === 'subtitle';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      style={[
        textVariants[variant],
        getLanguage() === 'ur' && urduTextVariants[variant],
        { color: colors[color] },
        align && { textAlign: align },
        style,
      ]}
      {...rest}
    />
  );
}
