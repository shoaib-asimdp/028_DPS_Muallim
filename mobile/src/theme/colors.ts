/**
 * Colour tokens (docs/ARCHITECTURE.md §6.1). Screens use these names, never raw hex values;
 * `useColors()` gives the palette of the current theme (light or dark, MU-067).
 * Every text/background pair used together must meet WCAG AA (4.5:1) in both palettes:
 * see tests/theme.test.ts.
 */
export const colors = {
  // Brand (MU-072): deep emerald, warm gold accent, soft warm background.
  primary: '#0B6E4F',
  primaryMuted: '#D5F0E3',
  onPrimary: '#FFFFFF',
  secondary: '#334155',
  secondaryMuted: '#EEF2EF',
  accent: '#9A5B00',
  accentMuted: '#FBEFD3',
  background: '#F4F6F1',
  surface: '#FFFFFF',
  text: '#132019',
  textMuted: '#4A5A53',
  border: '#DCE4DE',
  borderStrong: '#8FA399',
  success: '#15803D',
  successMuted: '#DCFCE7',
  warning: '#B45309',
  warningMuted: '#FEF3C7',
  danger: '#B91C1C',
  dangerMuted: '#FEE2E2',
  info: '#1D4ED8',
  infoMuted: '#DBEAFE',
  // Revision's own colour (MU-072).
  violet: '#6D28D9',
  violetMuted: '#EDE5FE',
  // The header bar and what is drawn on it.
  header: '#0B5E44',
  onHeader: '#FFFFFF',
  shadow: '#0B2A1F',
} as const;

export type ColorToken = keyof typeof colors;
export type Palette = Record<ColorToken, string>;

/** The dark palette (MU-067, MU-072): the same tokens, lighter accents on dark surfaces. */
export const darkColors: Palette = {
  primary: '#34D399',
  primaryMuted: '#0F3D2E',
  onPrimary: '#03241A',
  secondary: '#CBD5CF',
  secondaryMuted: '#22332C',
  accent: '#FBBF24',
  accentMuted: '#3B2A07',
  background: '#0B1411',
  surface: '#14211C',
  text: '#EEF4F1',
  textMuted: '#A5B7AF',
  border: '#27382F',
  borderStrong: '#5F7A6D',
  success: '#4ADE80',
  successMuted: '#123B24',
  warning: '#FBBF24',
  warningMuted: '#3D2606',
  danger: '#F87171',
  dangerMuted: '#4A1414',
  info: '#93C5FD',
  infoMuted: '#1E3260',
  violet: '#C4B5FD',
  violetMuted: '#2E2350',
  header: '#123A2D',
  onHeader: '#EEF4F1',
  shadow: '#000000',
};

export type ColorScheme = 'light' | 'dark';

export const palettes: Record<ColorScheme, Palette> = { light: colors, dark: darkColors };
