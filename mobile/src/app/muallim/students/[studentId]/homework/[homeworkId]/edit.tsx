import { Stack, useLocalSearchParams } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useHomework, useUpdateHomework } from '@/features/homework/api';
import { homeworkFormFrom } from '@/features/homework/form';
import { HomeworkForm } from '@/features/homework/HomeworkForm';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';

/** Edit homework's title, instructions, subject and dates. */
export default function EditHomework() {
  const { studentId, homeworkId } = useLocalSearchParams<{
    studentId: string;
    homeworkId: string;
  }>();
  const leave = useLeave(`/muallim/students/${studentId}/homework/${homeworkId}`);
  const item = useHomework(studentId, homeworkId);
  const update = useUpdateHomework(studentId, homeworkId);
  return (
    <Screen testID="edit-homework">
      <Stack.Screen options={{ title: t('homework.edit') }} />
      {item.isPending ? <LoadingState /> : null}
      {item.isError ? (
        <ErrorState message={item.error.message} onRetry={() => void item.refetch()} />
      ) : null}
      {item.data ? (
        <HomeworkForm
          initial={homeworkFormFrom(item.data)}
          submitLabel={t('common.save')}
          onSubmit={async (input) => {
            await update.mutateAsync(input);
            leave();
          }}
          onCancel={() => leave()}
        />
      ) : null}
    </Screen>
  );
}
