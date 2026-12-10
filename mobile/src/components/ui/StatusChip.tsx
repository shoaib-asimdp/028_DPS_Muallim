import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing, type ColorToken } from '@/theme';

import { AppText } from './AppText';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const tones: Record<StatusTone, { background: string; text: ColorToken }> = {
  success: { background: colors.successMuted, text: 'success' },
  warning: { background: colors.warningMuted, text: 'warning' },
  danger: { background: colors.dangerMuted, text: 'danger' },
  info: { background: colors.infoMuted, text: 'info' },
  neutral: { background: colors.secondaryMuted, text: 'secondary' },
};

/** Status pill. The label always states the status, so colour is never the only signal. */
export function StatusChip({ label, tone = 'neutral' }: { label: string; tone?: StatusTone }) {
  return (
    <View
      testID={`status-chip-${tone}`}
      accessible
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: tones[tone].background }]}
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
