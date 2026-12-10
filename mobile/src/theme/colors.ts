/**
 * Colour tokens (docs/ARCHITECTURE.md §6.1). Light theme only in v1; screens use these
 * names, never raw hex values, so a dark theme can be added later in one place.
 * Every text/background pair used together must meet WCAG AA (4.5:1): see tests/theme.test.ts.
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
