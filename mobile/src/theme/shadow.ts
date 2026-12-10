import type { ViewStyle } from 'react-native';

import type { Palette } from './colors';

/** A soft, low lift under cards and tiles (MU-074): a wide blur, barely there. */
export function raised(colors: Palette): ViewStyle {
  return {
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  };
}
