import { StyleSheet, View } from 'react-native';

import { useThemedStyles, type ColorToken, type Palette } from '@/theme';

import { Icon, type IconName } from './Icon';

type Tone = 'primary' | 'danger' | 'warning' | 'success' | 'info';

const MUTED: Record<Tone, ColorToken> = {
  primary: 'primaryMuted',
  danger: 'dangerMuted',
  warning: 'warningMuted',
  success: 'successMuted',
  info: 'infoMuted',
};

/** An icon in a soft round badge, e.g. at the start of a list row (MU-071). */
export function IconBadge({
  name,
  size = 40,
  tone = 'primary',
}: {
  name: IconName;
  size?: number;
  tone?: Tone;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2 },
        { backgroundColor: styles.tones[MUTED[tone]] },
      ]}
    >
      <Icon name={name} size={Math.round(size * 0.55)} color={tone} />
    </View>
  );
}

const makeStyles = (colors: Palette) => ({
  ...StyleSheet.create({
    badge: { alignItems: 'center', justifyContent: 'center' },
  }),
  tones: colors,
});
