import { Stack, useLocalSearchParams } from 'expo-router';

import { AppText, Screen } from '@/components/ui';
import { useStudent } from '@/features/students/api';
import { StudentReportView } from '@/features/reports/StudentReportView';
import { t } from '@/i18n';

/** Muallim: one student's progress report (MU-044). */
export default function MuallimStudentReport() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const { data: student } = useStudent(studentId);
  return (
    <Screen testID="student-report">
      <Stack.Screen options={{ title: t('report.title') }} />
      {student ? <AppText variant="title">{student.full_name}</AppText> : null}
      <StudentReportView studentId={studentId} />
    </Screen>
  );
}
