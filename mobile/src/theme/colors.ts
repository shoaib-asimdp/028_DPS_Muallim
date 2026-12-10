/**
 * Colour tokens (docs/ARCHITECTURE.md §6.1). Screens use these names, never raw hex values;
 * `useColors()` gives the palette of the current theme (light or dark, MU-067).
 * Every text/background pair used together must meet WCAG AA (4.5:1) in both palettes:
 * see tests/theme.test.ts.
 */
export const colors = {
  primary: '#0F766E',
  primaryMuted: '#CCFBF1',
  onPrimary: '#FFFFFF',
  secondary: '#334155',
  secondaryMuted: '#F1F5F9',
  accent: '#B45309',
  background: '#F8FAF9',
  surface: '#FFFFFF',
  text: '#0F172A',
  textMuted: '#475569',
  border: '#E2E8F0',
  borderStrong: '#94A3B8',
  success: '#15803D',
  successMuted: '#DCFCE7',
  warning: '#B45309',
  warningMuted: '#FEF3C7',
  danger: '#B91C1C',
  dangerMuted: '#FEE2E2',
  info: '#1D4ED8',
  infoMuted: '#DBEAFE',
} as const;

export type ColorToken = keyof typeof colors;
export type Palette = Record<ColorToken, string>;

/** The dark palette (MU-067): the same tokens, lighter accents on dark surfaces. */
export const darkColors: Palette = {
  primary: '#2DD4BF',
  primaryMuted: '#134E4A',
  onPrimary: '#042F2E',
  secondary: '#CBD5E1',
  secondaryMuted: '#334155',
  accent: '#FBBF24',
  background: '#0B1220',
  surface: '#172033',
  text: '#F1F5F9',
  textMuted: '#A7B4C6',
  border: '#2A3548',
  borderStrong: '#64748B',
  success: '#4ADE80',
  successMuted: '#123B24',
  warning: '#FBBF24',
  warningMuted: '#3D2606',
  danger: '#F87171',
  dangerMuted: '#4A1414',
  info: '#93C5FD',
  infoMuted: '#1E3260',
};

export type ColorScheme = 'light' | 'dark';

export const palettes: Record<ColorScheme, Palette> = { light: colors, dark: darkColors };
