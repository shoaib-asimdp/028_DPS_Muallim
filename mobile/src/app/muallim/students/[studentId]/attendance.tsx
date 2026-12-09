import { Stack, useLocalSearchParams } from 'expo-router';

import { AppText, Screen } from '@/components/ui';
import { AttendanceMonth } from '@/features/attendance/AttendanceMonth';
import { useStudent } from '@/features/students/api';
import { t } from '@/i18n';

/** One student's attendance by month (Muallim, MU-023). */
export default function StudentAttendanceScreen() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const student = useStudent(studentId);
  return (
    <Screen testID="student-attendance-month">
      <Stack.Screen options={{ title: t('attendance.title') }} />
      {student.data ? <AppText variant="title">{student.data.full_name}</AppText> : null}
      <AttendanceMonth studentId={studentId} />
    </Screen>
  );
}
