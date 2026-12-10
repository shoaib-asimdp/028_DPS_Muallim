import { StyleSheet, Text, type TextProps } from 'react-native';

import { fontSize, useColors, type ColorToken } from '@/theme';

/** Bundled Arabic-script font with full harakat (loaded in the root layout). */
export const ARABIC_FONT = 'NotoNaskhArabic_400Regular';

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const FIRST_STRONG = /[A-Za-z؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;

/** True when the text contains Arabic script. */
export function hasArabic(text: string): boolean {
  return ARABIC.test(text);
}

/** Right-to-left when the first letter is Arabic (the usual bidi rule for a paragraph). */
export function startsRtl(text: string): boolean {
  const first = FIRST_STRONG.exec(text)?.[0];
  return first !== undefined && ARABIC.test(first);
}

type Props = TextProps & {
  children: string;
  size?: 'body' | 'subtitle' | 'title';
  color?: ColorToken;
};

/**
 * Arabic content (ARCHITECTURE §6.3): surah names, Arabic remarks. Right-to-left and
 * right-aligned when the text starts in Arabic, with taller lines (≥1.6×) so harakat
 * don't clip. Mixed English and Arabic is left to the platform's bidi algorithm.
 */
export function ArabicText({ children, size = 'body', color = 'text', style, ...rest }: Props) {
  const colors = useColors();
  const rtl = startsRtl(children);
  const base = fontSize[size] + 2; // Naskh reads small next to the Latin system font
  return (
    <Text
      {...rest}
      style={[
        styles.text,
        {
          fontSize: base,
          lineHeight: Math.round(base * 1.8),
          color: colors[color],
          writingDirection: rtl ? 'rtl' : 'ltr',
          textAlign: rtl ? 'right' : 'left',
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { fontFamily: ARABIC_FONT } });
