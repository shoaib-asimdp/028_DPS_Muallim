import { StyleSheet, View } from 'react-native';

import { radius, spacing, useColors, type ColorToken } from '@/theme';

import { AppText } from './AppText';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const tones: Record<StatusTone, { background: ColorToken; text: ColorToken }> = {
  success: { background: 'successMuted', text: 'success' },
  warning: { background: 'warningMuted', text: 'warning' },
  danger: { background: 'dangerMuted', text: 'danger' },
  info: { background: 'infoMuted', text: 'info' },
  neutral: { background: 'secondaryMuted', text: 'secondary' },
};

/** Status pill. The label always states the status, so colour is never the only signal. */
export function StatusChip({ label, tone = 'neutral' }: { label: string; tone?: StatusTone }) {
  const colors = useColors();
  return (
    <View
      testID={`status-chip-${tone}`}
      accessible
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: colors[tones[tone].background] }]}
    >
      <AppText variant="caption" color={tones[tone].text} style={styles.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  text: { fontWeight: '600' },
});
