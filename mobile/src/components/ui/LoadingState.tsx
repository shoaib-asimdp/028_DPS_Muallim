import { ActivityIndicator, View } from 'react-native';

import { t } from '@/i18n';
import { useColors } from '@/theme';

import { AppText } from './AppText';
import { stateStyles } from './stateStyles';

/** Spinner with a visible, screen-reader friendly label. */
export function LoadingState({ label = t('common.loading') }: { label?: string }) {
  const colors = useColors();
  return (
    <View
      style={stateStyles.container}
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      testID="loading-state"
    >
      <ActivityIndicator size="large" color={colors.primary} />
      <AppText color="textMuted">{label}</AppText>
    </View>
  );
}
