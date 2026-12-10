/** 4-point spacing scale (docs/ARCHITECTURE.md §6.1). */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export type SpacingToken = keyof typeof spacing;

/** Corner radii: inputs, cards, pills/chips. */
export const radius = {
  input: 10,
  card: 16,
  pill: 999,
} as const;

/** Screen layout constants. */
export const layout = {
  /** Horizontal padding of every screen. */
  screenPadding: spacing.lg,
  /** Content stops growing on tablets and wide windows so lines stay readable. */
  maxContentWidth: 640,
  /** Minimum touch target (iOS HIG 44pt; Android 48dp is met with hitSlop where needed). */
  minTouchTarget: 44,
  borderWidth: 1,
} as const;
