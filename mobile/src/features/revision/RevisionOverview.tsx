import { StyleSheet, View } from 'react-native';

import { AppText, Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate, todayIso } from '@/utils/dates';

import { flattenRevision, useRevisionList } from './api';
import { RevisionCard } from './RevisionCard';
import { groupByDate } from './status';

const UPCOMING = { statuses: ['pending' as const], newestFirst: false };
const RESULTS = { statuses: ['done' as const, 'missed' as const], newestFirst: true };

/** Upcoming revision by date, then recent results (parents and students, MU-038). */
export function RevisionOverview({
  studentId,
  emptyMessage,
}: {
  studentId: string;
  emptyMessage: string;
}) {
  const today = todayIso();
  const upcoming = useRevisionList(studentId, UPCOMING, 100);
  const results = useRevisionList(studentId, RESULTS, 10);
  const pending = flattenRevision(upcoming.data).items;
  const recent = flattenRevision(results.data).items;

  if (upcoming.isPending || results.isPending) {
    return <LoadingState />;
  }
  if (upcoming.isError || results.isError) {
    return (
      <ErrorState
        message={(upcoming.error ?? results.error)?.message}
        onRetry={() => {
          void upcoming.refetch();
          void results.refetch();
        }}
      />
    );
  }
  if (!pending.length && !recent.length) {
    return <EmptyState title={t('revision.none')} message={emptyMessage} />;
  }
  const dayTitle = (date: string) => {
    if (date === today) return t('revision.today', { date: formatDate(date) });
    if (date < today) return t('revision.overdueDay', { date: formatDate(date) });
    return formatDate(date);
  };
  return (
    <View style={styles.sections}>
      <AppText variant="subtitle" role="heading">
        {t('revision.upcoming', { count: pending.length })}
      </AppText>
      {pending.length ? (
        groupByDate(pending).map((group) => (
          <View key={group.date} style={styles.group} testID={`revision-day-${group.date}`}>
            <AppText variant="caption" color={group.date < today ? 'danger' : 'textMuted'}>
              {dayTitle(group.date)}
            </AppText>
            {group.items.map((item) => (
              <RevisionCard key={item.id} item={item} showDate={false} />
            ))}
          </View>
        ))
      ) : (
        <AppText color="textMuted">{t('revision.nothingUpcoming')}</AppText>
      )}
      {recent.length ? (
        <>
          <AppText variant="subtitle" role="heading">
            {t('revision.recent')}
          </AppText>
          {recent.map((item) => (
            <RevisionCard key={item.id} item={item} />
          ))}
          {results.hasNextPage ? (
            <Button
              title={t('common.loadMore')}
              variant="secondary"
              loading={results.isFetchingNextPage}
              onPress={() => void results.fetchNextPage()}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.sm },
  group: { gap: spacing.xs },
});
