import { colors, darkColors, palettes } from './colors';
import { layout, radius, spacing } from './spacing';
import { fontSize, fontWeight, textVariants, urduTextVariants } from './typography';

export { urduTextVariants };
export { colors, darkColors, palettes, fontSize, fontWeight, layout, radius, spacing, textVariants };
export type { ColorScheme, ColorToken, Palette } from './colors';
export { ThemeProvider, useColors, useColorSchemeName, useThemedStyles } from './ThemeProvider';
export { raised } from './shadow';
export type { SpacingToken } from './spacing';
export type { TextVariant } from './typography';

/** The whole design system as one object, e.g. for the navigation theme. */
export const theme = { colors, spacing, radius, layout, fontSize, fontWeight, textVariants } as const;
