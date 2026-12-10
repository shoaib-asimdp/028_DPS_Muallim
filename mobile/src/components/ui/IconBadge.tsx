import { StyleSheet, View } from 'react-native';

import { useColors, type ColorToken } from '@/theme';

import { Icon, type IconName } from './Icon';

export type Tone = 'primary' | 'danger' | 'warning' | 'success' | 'info' | 'accent' | 'violet';

const MUTED: Record<Tone, ColorToken> = {
  primary: 'primaryMuted',
  danger: 'dangerMuted',
  warning: 'warningMuted',
  success: 'successMuted',
  info: 'infoMuted',
  accent: 'accentMuted',
  violet: 'violetMuted',
};

/**
 * Each area's colour (MU-072): lessons emerald, homework blue, mistakes red, revision
 * violet, attendance green, alerts and classes gold. The words and icons say the same,
 * so colour is never the only signal.
 */
const AREA_TONES: Partial<Record<IconName, Tone>> = {
  homework: 'info',
  mistakes: 'danger',
  error: 'danger',
  revision: 'violet',
  attendance: 'success',
  done: 'success',
  alerts: 'accent',
  video: 'accent',
  parents: 'info',
  reports: 'info',
  history: 'accent',
};

export function toneOf(name: IconName): Tone {
  return AREA_TONES[name] ?? 'primary';
}

/** An icon in a soft round badge in its area's colour (MU-071, MU-072). */
export function IconBadge({
  name,
  size = 40,
  tone = toneOf(name),
}: {
  name: IconName;
  size?: number;
  tone?: Tone;
}) {
  const colors = useColors();
  return (
    <View
      testID={`badge-${name}`}
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2 },
        { backgroundColor: colors[MUTED[tone]] },
      ]}
    >
      <Icon name={name} size={Math.round(size * 0.55)} color={tone} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
});
