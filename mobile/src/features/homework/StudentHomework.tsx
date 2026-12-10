import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, LoadingState } from '@/components/ui';
import type { Student } from '@/features/students/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { flattenHomework, useHomeworkList } from './api';
import { HomeworkRow } from './HomeworkCard';

const ALL = { statuses: [], includeVoided: false };

/** The student screen's homework section (Muallim). */
export function StudentHomework({ student }: { student: Student }) {
  const router = useRouter();
  const homework = useHomeworkList(student.id, ALL, 3);
  const { items, total } = flattenHomework(homework.data);
  const base = `/muallim/students/${student.id}/homework` as const;

  return (
    <View style={styles.section} testID="student-homework">
      <AppText variant="subtitle">{t('homework.title')}</AppText>
      {homework.isPending ? <LoadingState /> : null}
      {homework.isError ? (
        <ErrorState message={homework.error.message} onRetry={() => void homework.refetch()} />
      ) : null}
      {homework.isSuccess && items.length === 0 ? (
        <AppText color="textMuted">{t('homework.none')}</AppText>
      ) : null}
      {items.map((item) => (
        <HomeworkRow key={item.id} item={item} onPress={() => router.push(`${base}/${item.id}`)} />
      ))}
      {student.status !== 'left' ? (
        <Button
          title={t('homework.assign')}
          icon="add"
          fullWidth
          onPress={() => router.push(`${base}/new`)}
        />
      ) : null}
      {total > items.length ? (
        <Button
          title={t('homework.all', { total })}
          variant="secondary"
          fullWidth
          onPress={() => router.push(base)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
