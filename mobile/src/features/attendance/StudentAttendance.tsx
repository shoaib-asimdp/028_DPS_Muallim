import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, LoadingState } from '@/components/ui';
import type { Student } from '@/features/students/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { todayIso } from '@/utils/dates';

import { useStudentAttendance } from './api';
import { countsText } from './month';

/** The student screen's attendance section: this month at a glance (Muallim). */
export function StudentAttendance({ student }: { student: Student }) {
  const router = useRouter();
  const attendance = useStudentAttendance(student.id, todayIso());
  const summary = attendance.data?.summary;

  return (
    <View style={styles.section} testID="student-attendance">
      <AppText variant="subtitle">{t('attendance.title')}</AppText>
      {attendance.isPending ? <LoadingState /> : null}
      {attendance.isError ? (
        <ErrorState message={attendance.error.message} onRetry={() => void attendance.refetch()} />
      ) : null}
      {summary ? (
        <AppText color={summary.marked ? 'text' : 'textMuted'}>
          {summary.marked
            ? `${t('attendance.rate', { rate: summary.rate ?? 0 })} · ${countsText(summary)}`
            : t('attendance.noneThisMonth')}
        </AppText>
      ) : null}
      <Button
        title={t('attendance.viewMonth')}
        icon="attendance"
        variant="secondary"
        fullWidth
        onPress={() => router.push(`/muallim/students/${student.id}/attendance`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
