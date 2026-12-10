import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
} from '@/components/ui';
import { StudentLoginSection, StudentParents } from '@/features/accounts/StudentAccounts';
import { StudentAttendance } from '@/features/attendance/StudentAttendance';
import { StudentHomework } from '@/features/homework/StudentHomework';
import { StudentMeeting } from '@/features/meetings/StudentMeeting';
import { StudentMistakes } from '@/features/mistakes/StudentMistakes';
import { StudentRevision } from '@/features/revision/StudentRevision';
import { StudentLessons } from '@/features/progress/StudentLessons';
import { useStudent, useUpdateStudent } from '@/features/students/api';
import { STATUS_TONE, statusLabel } from '@/features/students/status';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate, todayIso } from '@/utils/dates';

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText>{value}</AppText>
    </View>
  );
}

/** A student's overview (MU-011/MU-012): details, edit, archive and restore. */
export default function StudentScreen() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const student = useStudent(studentId);
  const update = useUpdateStudent(studentId);
  const [actionError, setActionError] = useState<string | null>(null);

  if (student.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (student.isError) {
    const missing = isApiError(student.error) && student.error.status === 404;
    return (
      <Screen>
        {missing ? (
          <EmptyState title={t('student.notFound')} />
        ) : (
          <ErrorState message={student.error.message} onRetry={() => void student.refetch()} />
        )}
      </Screen>
    );
  }

  const data = student.data;
  const archived = data.status === 'left';

  function change(changes: Parameters<typeof update.mutate>[0]) {
    setActionError(null);
    update.mutate(changes, {
      onError: (error) => setActionError(isApiError(error) ? error.message : t('error.unexpected')),
    });
  }

  function confirmArchive() {
    Alert.alert(
      t('student.archive.confirmTitle', { name: data.full_name }),
      t('student.archive.confirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('student.archive.confirm'),
          style: 'destructive',
          onPress: () => change({ status: 'left', left_on: todayIso() }),
        },
      ],
    );
  }

  return (
    <Screen testID="student-detail">
      <Stack.Screen options={{ title: data.full_name }} />
      <Card>
        <AppText variant="title">{data.full_name}</AppText>
        <StatusChip label={statusLabel(data.status)} tone={STATUS_TONE[data.status]} />
        <Field label={t('student.enrolledOn')} value={formatDate(data.enrolled_on)} />
        {data.left_on ? (
          <Field label={t('student.leftOn')} value={formatDate(data.left_on)} />
        ) : null}
        {data.muallim_notes ? (
          <Field label={t('student.notes')} value={data.muallim_notes} />
        ) : null}
      </Card>
      {actionError ? (
        <AppText color="danger" role="alert">
          {actionError}
        </AppText>
      ) : null}
      <Button
        title={t('common.edit')}
        icon="edit"
        variant="secondary"
        fullWidth
        disabled={update.isPending}
        onPress={() => router.push(`/muallim/students/${data.id}/edit`)}
      />
      <Button
        title={t('report.open')}
        icon="reports"
        variant="secondary"
        fullWidth
        onPress={() => router.push(`/muallim/students/${data.id}/report`)}
      />
      {archived ? (
        <Button
          title={t('student.restore')}
          icon="restore"
          variant="secondary"
          fullWidth
          loading={update.isPending}
          onPress={() => change({ status: 'active' })}
        />
      ) : (
        <Button
          title={t('student.archive')}
          icon="archive"
          variant="danger"
          fullWidth
          loading={update.isPending}
          onPress={confirmArchive}
        />
      )}
      <StudentMeeting student={data} />
      <StudentLessons student={data} />
      <StudentAttendance student={data} />
      <StudentHomework student={data} />
      <StudentMistakes student={data} />
      <StudentRevision student={data} />
      <StudentParents student={data} />
      <StudentLoginSection student={data} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
});
