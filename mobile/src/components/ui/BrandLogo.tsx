import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BRAND_LOGOS } from './brandLogos';

export type Brand = keyof typeof BRAND_LOGOS;

/**
 * A service's own logo, in its own colour (MU-075): WhatsApp, Zoom, Google Meet, from
 * Simple Icons. Decorative: the words beside it name the service.
 */
export function BrandLogo({
  brand,
  height = 20,
  color,
}: {
  brand: Brand;
  height?: number;
  /** Overrides the brand colour, e.g. white on a filled button. */
  color?: string;
}) {
  const logo = BRAND_LOGOS[brand];
  const [, , boxWidth, boxHeight] = logo.viewBox.split(' ').map(Number);
  const hidden =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as object)
      : ({
          accessible: false,
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants',
        } as const);
  return (
    <Svg
      testID={`brand-${brand}`}
      height={height}
      width={(height * boxWidth) / boxHeight}
      viewBox={logo.viewBox}
      {...hidden}
    >
      <Path d={logo.d} fill={color ?? logo.color} />
    </Svg>
  );
}
