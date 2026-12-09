import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useStudent, useUpdateStudent } from '@/features/students/api';
import { StudentForm } from '@/features/students/StudentForm';
import { t } from '@/i18n';

/** Edit name, enrolment date and notes (MU-012). Archiving is on the student's screen. */
export default function EditStudent() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const student = useStudent(studentId);
  const update = useUpdateStudent(studentId);

  return (
    <Screen testID="edit-student">
      <Stack.Screen options={{ title: t('student.edit') }} />
      {student.isPending ? <LoadingState /> : null}
      {student.isError ? (
        <ErrorState message={student.error.message} onRetry={() => void student.refetch()} />
      ) : null}
      {student.isSuccess ? (
        <StudentForm
          initial={{
            fullName: student.data.full_name,
            enrolledOn: student.data.enrolled_on,
            notes: student.data.muallim_notes ?? '',
          }}
          submitLabel={t('common.save')}
          onSubmit={async (input) => {
            await update.mutateAsync(input);
            router.back();
          }}
          onCancel={() => router.back()}
        />
      ) : null}
    </Screen>
  );
}
