import { StyleSheet, View } from 'react-native';

import { AppText, Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { flattenHomework, useHomeworkList } from './api';
import { byDueDate } from './due';
import { HomeworkCard } from './HomeworkCard';
import { REVIEW_STATUSES } from './types';

const TO_DO = { statuses: ['assigned' as const], includeVoided: false };
const DONE = { statuses: REVIEW_STATUSES, includeVoided: false };

/** To do (earliest due first) and Done, for parents and students (MU-034, MU-036). */
export function HomeworkOverview({
  studentId,
  emptyMessage,
}: {
  studentId: string;
  emptyMessage: string;
}) {
  const todo = useHomeworkList(studentId, TO_DO, 100);
  const done = useHomeworkList(studentId, DONE);
  const pending = byDueDate(flattenHomework(todo.data).items);
  const reviewed = flattenHomework(done.data).items;

  if (todo.isPending || done.isPending) {
    return <LoadingState />;
  }
  if (todo.isError || done.isError) {
    return (
      <ErrorState
        message={(todo.error ?? done.error)?.message}
        onRetry={() => {
          void todo.refetch();
          void done.refetch();
        }}
      />
    );
  }
  if (!pending.length && !reviewed.length) {
    return <EmptyState title={t('homework.none')} message={emptyMessage} />;
  }
  return (
    <View style={styles.sections}>
      <AppText variant="subtitle" role="heading">
        {t('homework.toDo', { count: pending.length })}
      </AppText>
      {pending.length ? (
        pending.map((item) => <HomeworkCard key={item.id} item={item} />)
      ) : (
        <AppText color="textMuted">{t('homework.allDone')}</AppText>
      )}
      {reviewed.length ? (
        <>
          <AppText variant="subtitle" role="heading">
            {t('homework.done')}
          </AppText>
          {reviewed.map((item) => (
            <HomeworkCard key={item.id} item={item} />
          ))}
          {done.hasNextPage ? (
            <Button
              title={t('common.loadMore')}
              variant="secondary"
              loading={done.isFetchingNextPage}
              onPress={() => void done.fetchNextPage()}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ sections: { gap: spacing.sm } });
