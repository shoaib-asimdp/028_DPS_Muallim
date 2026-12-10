import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, LoadingState } from '@/components/ui';
import type { Student } from '@/features/students/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { flattenProgress, useProgressList } from './api';
import { ProgressRow } from './ProgressCard';

const NO_FILTER = { subjectId: null, includeVoided: false };

/** The student screen's lessons section: the latest three, record, see all. */
export function StudentLessons({ student }: { student: Student }) {
  const router = useRouter();
  const lessons = useProgressList(student.id, NO_FILTER, 3);
  const { items, total } = flattenProgress(lessons.data);
  const base = `/muallim/students/${student.id}/progress` as const;

  return (
    <View style={styles.section} testID="student-lessons">
      <AppText variant="subtitle">{t('lessons.title')}</AppText>
      {lessons.isPending ? <LoadingState /> : null}
      {lessons.isError ? (
        <ErrorState message={lessons.error.message} onRetry={() => void lessons.refetch()} />
      ) : null}
      {lessons.isSuccess && items.length === 0 ? (
        <AppText color="textMuted">{t('lessons.none')}</AppText>
      ) : null}
      {items.map((entry) => (
        <ProgressRow
          key={entry.id}
          entry={entry}
          onPress={() => router.push(`${base}/${entry.id}`)}
        />
      ))}
      {student.status !== 'left' ? (
        <Button
          title={t('lessons.record')}
          icon="add"
          fullWidth
          onPress={() => router.push(`${base}/new`)}
        />
      ) : null}
      {total > items.length ? (
        <Button
          title={t('lessons.all', { total })}
          variant="secondary"
          fullWidth
          onPress={() => router.push(base)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
