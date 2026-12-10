import type { ViewStyle } from 'react-native';

import type { Palette } from './colors';

/** A soft lift for cards, tiles and rows (MU-072): a shadow on iOS, elevation on Android. */
export function raised(colors: Palette): ViewStyle {
  return {
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  };
}
