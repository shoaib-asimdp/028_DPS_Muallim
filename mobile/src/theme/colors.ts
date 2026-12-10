/**
 * Colour tokens (docs/ARCHITECTURE.md §6.1). Screens use these names, never raw hex values;
 * `useColors()` gives the palette of the current theme (light or dark, MU-067).
 * Every text/background pair used together must meet WCAG AA (4.5:1) in both palettes:
 * see tests/theme.test.ts.
 */
export const colors = {
  // Brand (MU-074): royal blue on cool, soft neutrals.
  primary: '#2155D6',
  primaryMuted: '#E4ECFD',
  onPrimary: '#FFFFFF',
  secondary: '#334155',
  secondaryMuted: '#EEF2F8',
  accent: '#B45309',
  background: '#F3F6FB',
  surface: '#FFFFFF',
  text: '#0F172A',
  textMuted: '#526079',
  border: '#E2E8F2',
  borderStrong: '#94A3B8',
  success: '#15803D',
  successMuted: '#DCFCE7',
  warning: '#B45309',
  warningMuted: '#FEF3C7',
  danger: '#B91C1C',
  dangerMuted: '#FEE2E2',
  info: '#1D4ED8',
  infoMuted: '#DBEAFE',
  // The header sits on the page (MU-072).
  header: '#F3F6FB',
  onHeader: '#0F172A',
  // The blue welcome card on each home screen (MU-074): a gradient and its text.
  hero: '#1E3A8A',
  heroEnd: '#2155D6',
  onHero: '#FFFFFF',
  onHeroMuted: '#DCE6FF',
  // Soft lift under cards (MU-074).
  shadow: '#1E3A8A',
} as const;

export type ColorToken = keyof typeof colors;
export type Palette = Record<ColorToken, string>;

/** The dark palette (MU-067, MU-074): the same tokens, lighter accents on dark surfaces. */
export const darkColors: Palette = {
  primary: '#6EA8FE',
  primaryMuted: '#1B2B4D',
  onPrimary: '#0A1530',
  secondary: '#CBD5E1',
  secondaryMuted: '#1A2539',
  accent: '#FBBF24',
  background: '#0B1220',
  surface: '#131C2E',
  text: '#E8EEF8',
  textMuted: '#A3B1C9',
  border: '#24314A',
  borderStrong: '#4A5B7A',
  success: '#4ADE80',
  successMuted: '#123B24',
  warning: '#FBBF24',
  warningMuted: '#3D2606',
  danger: '#F87171',
  dangerMuted: '#4A1414',
  info: '#93C5FD',
  infoMuted: '#1E3260',
  header: '#0B1220',
  onHeader: '#E8EEF8',
  hero: '#172554',
  heroEnd: '#1E40AF',
  onHero: '#FFFFFF',
  onHeroMuted: '#DCE6FF',
  shadow: '#000000',
};

export type ColorScheme = 'light' | 'dark';

export const palettes: Record<ColorScheme, Palette> = { light: colors, dark: darkColors };
