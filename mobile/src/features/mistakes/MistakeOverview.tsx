import { StyleSheet, View } from 'react-native';

import { AppText, Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { flattenMistakes, useMistakeList } from './api';
import { MistakeCard } from './MistakeCard';

const TO_WORK_ON = { statuses: ['open' as const, 'improving' as const], includeVoided: false };
const CORRECTED = { statuses: ['corrected' as const], includeVoided: false };

/** To work on, then Corrected, for parents and students (MU-035, MU-037). */
export function MistakeOverview({
  studentId,
  emptyMessage,
}: {
  studentId: string;
  emptyMessage: string;
}) {
  const outstanding = useMistakeList(studentId, TO_WORK_ON, 100);
  const corrected = useMistakeList(studentId, CORRECTED);
  const toWorkOn = flattenMistakes(outstanding.data).items;
  const fixed = flattenMistakes(corrected.data).items;

  if (outstanding.isPending || corrected.isPending) {
    return <LoadingState />;
  }
  if (outstanding.isError || corrected.isError) {
    return (
      <ErrorState
        message={(outstanding.error ?? corrected.error)?.message}
        onRetry={() => {
          void outstanding.refetch();
          void corrected.refetch();
        }}
      />
    );
  }
  if (!toWorkOn.length && !fixed.length) {
    return <EmptyState title={t('mistake.none')} message={emptyMessage} />;
  }
  return (
    <View style={styles.sections}>
      <AppText variant="subtitle" role="heading">
        {t('mistake.toWorkOn', { count: toWorkOn.length })}
      </AppText>
      {toWorkOn.length ? (
        toWorkOn.map((item) => <MistakeCard key={item.id} item={item} />)
      ) : (
        <AppText color="textMuted">{t('mistake.allCorrected')}</AppText>
      )}
      {fixed.length ? (
        <>
          <AppText variant="subtitle" role="heading">
            {t('mistake.corrected')}
          </AppText>
          {fixed.map((item) => (
            <MistakeCard key={item.id} item={item} />
          ))}
          {corrected.hasNextPage ? (
            <Button
              title={t('common.loadMore')}
              variant="secondary"
              loading={corrected.isFetchingNextPage}
              onPress={() => void corrected.fetchNextPage()}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ sections: { gap: spacing.sm } });
