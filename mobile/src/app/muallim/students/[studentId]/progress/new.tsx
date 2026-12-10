import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { Screen } from '@/components/ui';
import { useRecordProgress } from '@/features/progress/api';
import { emptyForm } from '@/features/progress/form';
import { ProgressForm } from '@/features/progress/ProgressForm';
import { useStudent } from '@/features/students/api';
import { t } from '@/i18n';
import { todayIso } from '@/utils/dates';

/** Record a lesson for one student (MU-020). */
export default function RecordLesson() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const student = useStudent(studentId);
  const record = useRecordProgress(studentId);
  return (
    <Screen testID="record-lesson">
      <Stack.Screen
        options={{
          title: student.data
            ? t('lessons.recordFor', { name: student.data.full_name })
            : t('lessons.record'),
        }}
      />
      <ProgressForm
        studentId={studentId}
        initial={emptyForm(todayIso())}
        submitLabel={t('lessons.save')}
        onSubmit={async (input) => {
          await record.mutateAsync(input);
          router.back();
        }}
        onCancel={() => router.back()}
      />
    </Screen>
  );
}
