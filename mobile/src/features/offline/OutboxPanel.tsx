import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

import type { OutboxItem } from './outbox';
import { useOutbox } from './OutboxProvider';

function describe(item: OutboxItem): string {
  const date = formatDate(item.date);
  return item.kind === 'attendance'
    ? t('offline.item.attendance', { date, count: item.records.length })
    : t('offline.item.lessons', { date, count: item.entries.length });
}

/** On the Today screen: no connection, and the saves waiting to be sent (MU-064). */
export function OutboxPanel() {
  const { items, online, sending, sendNow, discard } = useOutbox();
  if (online && !items.length) {
    return null;
  }
  return (
    <Card testID="outbox-panel">
      {!online ? (
        <AppText color="warning" role="alert">
          {t('offline.noConnection')}
        </AppText>
      ) : null}
      {items.length ? (
        <View style={styles.list}>
          <AppText variant="subtitle">{t('offline.waitingTitle', { count: items.length })}</AppText>
          {items.map((item) => (
            <View key={item.id} style={styles.item}>
              <AppText>{describe(item)}</AppText>
              {item.error ? (
                <>
                  <AppText variant="caption" color="danger">
                    {t('offline.refused', { reason: item.error })}
                  </AppText>
                  <Button
                    title={t('offline.discard')}
                    accessibilityLabel={t('offline.discardLabel', { item: describe(item) })}
                    variant="ghost"
                    onPress={() => void discard(item.id)}
                  />
                </>
              ) : null}
            </View>
          ))}
          <Button
            title={t('offline.sendNow')}
            icon="send"
            variant="secondary"
            loading={sending}
            onPress={() => void sendNow()}
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  item: { gap: spacing.xs },
});
