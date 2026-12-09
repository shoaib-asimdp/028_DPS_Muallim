import { colors } from './colors';
import { layout, radius, spacing } from './spacing';
import { fontSize, fontWeight, textVariants } from './typography';

export { colors, fontSize, fontWeight, layout, radius, spacing, textVariants };
export type { ColorToken } from './colors';
export type { SpacingToken } from './spacing';
export type { TextVariant } from './typography';

/** The whole design system as one object, e.g. for the navigation theme. */
export const theme = { colors, spacing, radius, layout, fontSize, fontWeight, textVariants } as const;
