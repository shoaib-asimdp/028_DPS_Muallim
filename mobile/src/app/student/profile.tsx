import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { AppText, Card, ErrorState, LoadingState, Screen, StatusChip } from '@/components/ui';
import { useStudent } from '@/features/students/api';
import { STATUS_TONE, statusLabel } from '@/features/students/status';
import { t } from '@/i18n';
import { AccountActions } from '@/navigation/AccountActions';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

function StudentRecord({ studentId }: { studentId: string }) {
  const record = useStudent(studentId);
  if (record.isPending) {
    return <LoadingState />;
  }
  if (record.isError) {
    return <ErrorState message={record.error.message} onRetry={() => void record.refetch()} />;
  }
  return (
    <>
      <StatusChip label={statusLabel(record.data.status)} tone={STATUS_TONE[record.data.status]} />
      <View style={styles.field}>
        <AppText variant="caption" color="textMuted">
          {t('student.enrolledOn')}
        </AppText>
        <AppText>{formatDate(record.data.enrolled_on)}</AppText>
      </View>
    </>
  );
}

/** Student profile (MU-019): own details (never the Muallim's notes) and account actions. */
export default function Profile() {
  const { user } = useAuth();
  return (
    <Screen testID="student-profile">
      <Stack.Screen options={{ title: t('profile.title') }} />
      <Card>
        <AppText variant="title">{user?.full_name}</AppText>
        <View style={styles.field}>
          <AppText variant="caption" color="textMuted">
            {t('auth.loginId')}
          </AppText>
          <AppText>{user?.login_id}</AppText>
        </View>
        {user?.student_id ? <StudentRecord studentId={user.student_id} /> : null}
      </Card>
      <AccountActions />
    </Screen>
  );
}

const styles = StyleSheet.create({ field: { gap: spacing.xs } });
