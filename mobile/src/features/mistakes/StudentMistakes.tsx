import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, LoadingState } from '@/components/ui';
import type { Student } from '@/features/students/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { flattenMistakes, useMistakeList } from './api';
import { MistakeRow } from './MistakeCard';

const OUTSTANDING = { statuses: ['open' as const, 'improving' as const], includeVoided: false };
const ALL = { statuses: [], includeVoided: false };

/** The student screen's mistakes section (Muallim): what is still to work on. */
export function StudentMistakes({ student }: { student: Student }) {
  const router = useRouter();
  const outstanding = useMistakeList(student.id, OUTSTANDING, 3);
  const all = useMistakeList(student.id, ALL, 1);
  const { items, total: open } = flattenMistakes(outstanding.data);
  const { total } = flattenMistakes(all.data);
  const base = `/muallim/students/${student.id}/mistakes` as const;

  return (
    <View style={styles.section} testID="student-mistakes">
      <AppText variant="subtitle">{t('mistake.title')}</AppText>
      {outstanding.isPending ? <LoadingState /> : null}
      {outstanding.isError ? (
        <ErrorState
          message={outstanding.error.message}
          onRetry={() => void outstanding.refetch()}
        />
      ) : null}
      {outstanding.isSuccess ? (
        <AppText color="textMuted">
          {open ? t('mistake.openCount', { count: open }) : t('mistake.noneOpen')}
        </AppText>
      ) : null}
      {items.map((item) => (
        <MistakeRow key={item.id} item={item} onPress={() => router.push(`${base}/${item.id}`)} />
      ))}
      {student.status !== 'left' ? (
        <Button
          title={t('mistake.record')}
          icon="add"
          fullWidth
          onPress={() => router.push(`${base}/new`)}
        />
      ) : null}
      {total ? (
        <Button
          title={t('mistake.all', { total })}
          variant="secondary"
          fullWidth
          onPress={() => router.push(base)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
