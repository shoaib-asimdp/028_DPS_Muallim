import { DefaultTheme, type Theme } from 'expo-router';

import { colors } from '@/theme';

/** Navigation (header, card) colours taken from the design tokens. */
export const navigationTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};
