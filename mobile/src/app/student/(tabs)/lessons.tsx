import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '@/components/ui';
import {
  flattenProgress,
  useProgressList,
  useProgressSummary,
  useSurahs,
} from '@/features/progress/api';
import { formatPortion } from '@/features/progress/format';
import { ProgressCard } from '@/features/progress/ProgressCard';
import type { SubjectProgress } from '@/features/progress/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

const RECENT = 5;
const NO_FILTER = { subjectId: null, includeVoided: false };

function SubjectCard({ item }: { item: SubjectProgress }) {
  const { data: surahs } = useSurahs();
  return (
    <Card>
      <View style={styles.card} testID={`subject-progress-${item.subject.name}`}>
        <AppText variant="subtitle">{item.subject.name}</AppText>
        <AppText>{formatPortion(item.latest, surahs)}</AppText>
        <AppText variant="caption" color="textMuted">
          {t('progress.latestOn', { date: formatDate(item.latest.entry_date) })}
        </AppText>
        <AppText variant="bodySmall" color="textMuted">
          {item.average_rating_last_30_days !== null
            ? t('progress.last30', {
                count: item.entries_last_30_days,
                average: item.average_rating_last_30_days.toFixed(1),
              })
            : t('progress.last30NoRating', { count: item.entries_last_30_days })}
        </AppText>
      </View>
    </Card>
  );
}

/** Student Lessons tab (MU-026): where I am in each subject, and my latest lessons. */
export default function LessonsTab() {
  const { user } = useAuth();
  const router = useRouter();
  const studentId = user?.student_id ?? undefined;
  const summary = useProgressSummary(studentId);
  const recent = useProgressList(studentId, NO_FILTER, RECENT);
  const { items, total } = flattenProgress(recent.data);

  if (!studentId) {
    return (
      <Screen testID="student-lessons">
        <EmptyState title={t('lessons.noRecord')} />
      </Screen>
    );
  }

  return (
    <Screen
      testID="student-lessons"
      refreshing={summary.isRefetching || recent.isRefetching}
      onRefresh={() => {
        void summary.refetch();
        void recent.refetch();
      }}
    >
      <AppText variant="title">{t('progress.title')}</AppText>
      {summary.isPending ? <LoadingState /> : null}
      {summary.isError ? (
        <ErrorState message={summary.error.message} onRetry={() => void summary.refetch()} />
      ) : null}
      {summary.isSuccess && summary.data.length === 0 ? (
        <EmptyState title={t('lessons.none')} message={t('lessons.noneStudent')} />
      ) : null}
      {summary.data?.map((item) => (
        <SubjectCard key={item.subject.id} item={item} />
      ))}
      {items.length ? <AppText variant="subtitle">{t('lessons.recent')}</AppText> : null}
      {items.map((entry) => (
        <ProgressCard key={entry.id} entry={entry} />
      ))}
      {total > 0 ? (
        <Button
          title={t('history.open')}
          icon="history"
          variant="secondary"
          fullWidth
          onPress={() => router.push('/student/history')}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.xs } });
