import {
  I18nManager,
  Platform,
  type ColorValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

import { useColors, type ColorToken } from '@/theme';

import { ICON_SHAPES, type IconShape } from './iconShapes';

/**
 * The app's icons by meaning (MU-071), drawn from the Lucide set (MU-073): one consistent
 * outline style on every platform. The SVGs and their ISC licence are in
 * assets/icons/lucide; scripts/build_ui_icons.py turns them into `iconShapes.ts`.
 */
export const ICONS = ICON_SHAPES;

export type IconName = keyof typeof ICON_SHAPES;

type Props = {
  name: IconName;
  size?: number;
  /** A theme colour; `tint` (a raw colour, e.g. from the tab bar) wins when given. */
  color?: ColorToken;
  tint?: ColorValue;
  /** Arrows and chevrons point the other way in right-to-left (Urdu) layout. */
  directional?: boolean;
  style?: StyleProp<ViewStyle>;
};

function Shape({ shape, color }: { shape: IconShape; color: ColorValue }) {
  switch (shape[0]) {
    case 'path':
      return <Path {...shape[1]} fill={shape[1].fill ? color : undefined} />;
    case 'circle':
      return <Circle {...shape[1]} fill={shape[1].fill ? color : undefined} />;
    case 'line':
      return <Line {...shape[1]} />;
    case 'polyline':
      return <Polyline {...shape[1]} />;
    case 'rect':
      return <Rect {...shape[1]} fill={shape[1].fill ? color : undefined} />;
  }
}

/** Hidden from screen readers: React Native's props on phones, `aria-hidden` on the web. */
const HIDDEN =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as object)
    : ({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      } as const);

/** A decorative icon: screen readers skip it, the text beside it says the same. */
export function Icon({ name, size = 22, color = 'textMuted', tint, directional, style }: Props) {
  const colors = useColors();
  const shapes: readonly IconShape[] = ICON_SHAPES[name];
  const ink = tint ?? colors[color];
  return (
    <Svg
      testID={`icon-${name}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={ink}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...HIDDEN}
      style={[directional && I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : null, style]}
    >
      {shapes.map((shape, index) => (
        <Shape key={index} shape={shape} color={ink} />
      ))}
    </Svg>
  );
}
