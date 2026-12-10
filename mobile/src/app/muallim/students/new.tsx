import { Stack, useRouter } from 'expo-router';

import { Screen } from '@/components/ui';
import { useCreateStudent } from '@/features/students/api';
import { StudentForm } from '@/features/students/StudentForm';
import { t } from '@/i18n';
import { todayIso } from '@/utils/dates';

/** New student (MU-010): name, enrolment date (today by default) and private notes. */
export default function NewStudent() {
  const router = useRouter();
  const create = useCreateStudent();
  return (
    <Screen testID="new-student">
      <Stack.Screen options={{ title: t('students.new') }} />
      <StudentForm
        initial={{ fullName: '', enrolledOn: todayIso(), notes: '' }}
        submitLabel={t('student.create')}
        onSubmit={async (input) => {
          const student = await create.mutateAsync(input);
          router.replace(`/muallim/students/${student.id}`);
        }}
        onCancel={() => router.back()}
      />
    </Screen>
  );
}
