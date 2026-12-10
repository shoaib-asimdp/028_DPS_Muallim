import { Stack } from 'expo-router';

import { Screen } from '@/components/ui';
import { useAuth } from '@/auth';
import { StudentReportView } from '@/features/reports/StudentReportView';
import { t } from '@/i18n';

/** Student: their own progress report (MU-044). */
export default function StudentReport() {
  const { user } = useAuth();
  return (
    <Screen testID="my-report">
      <Stack.Screen options={{ title: t('report.title') }} />
      <StudentReportView studentId={user?.student_id ?? undefined} />
    </Screen>
  );
}
