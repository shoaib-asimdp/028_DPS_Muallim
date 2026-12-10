import { Stack, useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components/ui';
import { useAssignHomework } from '@/features/homework/api';
import { emptyHomeworkForm } from '@/features/homework/form';
import { HomeworkForm } from '@/features/homework/HomeworkForm';
import { useStudent } from '@/features/students/api';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';
import { todayIso } from '@/utils/dates';

/** Assign homework to one student (MU-028). */
export default function AssignHomework() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const leave = useLeave(`/muallim/students/${studentId}`);
  const student = useStudent(studentId);
  const assign = useAssignHomework(studentId);
  return (
    <Screen testID="assign-homework">
      <Stack.Screen
        options={{
          title: student.data
            ? t('homework.assignFor', { name: student.data.full_name })
            : t('homework.assign'),
        }}
      />
      <HomeworkForm
        initial={emptyHomeworkForm(todayIso())}
        submitLabel={t('homework.assign')}
        onSubmit={async (input) => {
          await assign.mutateAsync(input);
          leave();
        }}
        onCancel={() => leave()}
      />
    </Screen>
  );
}
