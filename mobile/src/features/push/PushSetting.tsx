import { Linking, StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { usePush } from './PushProvider';

/** Phone notifications on the parent and student Profile (MU-065). */
export function PushSetting() {
  const { status, turnOn } = usePush();
  if (status === 'unavailable') {
    return null;
  }
  const text = {
    checking: t('push.checking'),
    on: t('push.on'),
    off: t('push.off'),
    blocked: t('push.blocked'),
    failed: t('push.failed'),
  }[status];
  return (
    <Card testID="push-setting">
      <View style={styles.body}>
        <AppText variant="subtitle">{t('push.title')}</AppText>
        <AppText
          color={status === 'failed' ? 'danger' : 'textMuted'}
          accessibilityLiveRegion="polite"
        >
          {text}
        </AppText>
        {status === 'off' || status === 'failed' ? (
          <Button
            title={t('push.turnOn')}
            icon="alerts"
            variant="secondary"
            onPress={() => void turnOn()}
          />
        ) : null}
        {status === 'blocked' ? (
          <Button
            title={t('push.openSettings')}
            icon="settings"
            variant="secondary"
            onPress={() => void Linking.openSettings()}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.sm } });
