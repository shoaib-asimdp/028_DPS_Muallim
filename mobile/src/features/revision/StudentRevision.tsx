import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, LoadingState } from '@/components/ui';
import type { Student } from '@/features/students/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { addDays, todayIso } from '@/utils/dates';

import { flattenRevision, useRevisionList } from './api';
import { RevisionRow } from './RevisionCard';

const ALL = { statuses: [], newestFirst: false };

/** The student screen's revision section (Muallim): what is next and what is overdue. */
export function StudentRevision({ student }: { student: Student }) {
  const router = useRouter();
  const today = todayIso();
  const next = useRevisionList(student.id, { statuses: ['pending'], newestFirst: false }, 3);
  const overdue = useRevisionList(
    student.id,
    { statuses: ['pending'], newestFirst: false, to: addDays(today, -1) },
    1,
  );
  const all = useRevisionList(student.id, ALL, 1);
  const { items, total: pending } = flattenRevision(next.data);
  const late = flattenRevision(overdue.data).total;
  const { total } = flattenRevision(all.data);
  const base = `/muallim/students/${student.id}/revisions` as const;

  return (
    <View style={styles.section} testID="student-revision">
      <AppText variant="subtitle">{t('revision.title')}</AppText>
      {next.isPending ? <LoadingState /> : null}
      {next.isError ? (
        <ErrorState message={next.error.message} onRetry={() => void next.refetch()} />
      ) : null}
      {next.isSuccess ? (
        <AppText color={late ? 'danger' : 'textMuted'}>
          {pending ? t('revision.pendingCount', { count: pending }) : t('revision.noneScheduled')}
          {late ? ` · ${t('revision.overdueCount', { count: late })}` : ''}
        </AppText>
      ) : null}
      {items.map((item) => (
        <RevisionRow key={item.id} item={item} onPress={() => router.push(`${base}/${item.id}`)} />
      ))}
      {student.status !== 'left' ? (
        <Button
          title={t('revision.schedule')}
          icon="add"
          fullWidth
          onPress={() => router.push(`${base}/new`)}
        />
      ) : null}
      {total ? (
        <Button
          title={t('revision.all', { total })}
          variant="secondary"
          fullWidth
          onPress={() => router.push(base)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
