import { View } from 'react-native';

import { t } from '@/i18n';

import { AppText } from './AppText';
import { Button } from './Button';
import { IconBadge } from './IconBadge';
import { stateStyles } from './stateStyles';

export type ErrorStateProps = {
  title?: string;
  message?: string;
  /** When given, a retry button is shown. */
  onRetry?: () => void;
};

/** Shown when loading fails. Messages must be safe for users: no stack traces or raw errors. */
export function ErrorState({ title = t('error.title'), message, onRetry }: ErrorStateProps) {
  return (
    <View style={stateStyles.container} role="alert">
      <IconBadge name="error" size={64} tone="danger" />
      <AppText variant="subtitle" align="center">
        {title}
      </AppText>
      <AppText color="textMuted" align="center">
        {message ?? t('error.unexpected')}
      </AppText>
      {onRetry ? <Button title={t('common.retry')} icon="history" onPress={onRetry} /> : null}
    </View>
  );
}
