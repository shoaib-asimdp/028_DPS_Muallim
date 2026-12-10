import type { TextStyle } from 'react-native';

/** Font sizes and weights (docs/ARCHITECTURE.md §6.1). System font; users can scale text. */
export const fontSize = {
  caption: 12,
  bodySmall: 14,
  body: 16,
  subtitle: 18,
  title: 22,
  display: 28,
} as const;

export const fontWeight = {
  regular: '400',
  semibold: '600',
  bold: '700',
} as const satisfies Record<string, TextStyle['fontWeight']>;

export type TextVariant = 'display' | 'title' | 'subtitle' | 'body' | 'bodySmall' | 'caption' | 'label';

/** Ready-made text styles; line heights ~1.4x keep text readable when scaled. */
export const textVariants: Record<TextVariant, TextStyle> = {
  display: { fontSize: fontSize.display, lineHeight: 36, fontWeight: fontWeight.bold },
  title: { fontSize: fontSize.title, lineHeight: 30, fontWeight: fontWeight.semibold },
  subtitle: { fontSize: fontSize.subtitle, lineHeight: 26, fontWeight: fontWeight.semibold },
  body: { fontSize: fontSize.body, lineHeight: 24, fontWeight: fontWeight.regular },
  bodySmall: { fontSize: fontSize.bodySmall, lineHeight: 20, fontWeight: fontWeight.regular },
  caption: { fontSize: fontSize.caption, lineHeight: 16, fontWeight: fontWeight.regular },
  label: { fontSize: fontSize.bodySmall, lineHeight: 20, fontWeight: fontWeight.semibold },
};

/**
 * Urdu text (MU-067): the bundled Noto Naskh Arabic, with taller lines so marks above and
 * below the letters are not clipped. The weight is in the font's name, not `fontWeight`.
 */
export const urduTextVariants: Record<TextVariant, TextStyle> = Object.fromEntries(
  Object.entries(textVariants).map(([variant, style]) => [
    variant,
    {
      fontFamily:
        Number(style.fontWeight ?? 400) >= 600
          ? 'NotoNaskhArabic_700Bold'
          : 'NotoNaskhArabic_400Regular',
      fontWeight: 'normal',
      lineHeight: Math.round((style.lineHeight ?? 20) * 1.3),
    },
  ]),
) as Record<TextVariant, TextStyle>;

