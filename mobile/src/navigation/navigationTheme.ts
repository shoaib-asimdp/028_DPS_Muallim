import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';

import { palettes, type ColorScheme } from '@/theme';

/** Navigation (header, card) colours taken from the design tokens, per theme (MU-067). */
export function navigationTheme(scheme: ColorScheme): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const colors = palettes[scheme];
  return {
    ...base,
    dark: scheme === 'dark',
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };
}
