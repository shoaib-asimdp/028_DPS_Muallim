import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useProgressEntry, useUpdateProgress } from '@/features/progress/api';
import { formFromEntry } from '@/features/progress/form';
import { ProgressForm } from '@/features/progress/ProgressForm';
import { t } from '@/i18n';

/** Correct a lesson entry (MU-022); the change is kept in its history. */
export default function EditLesson() {
  const { studentId, entryId } = useLocalSearchParams<{ studentId: string; entryId: string }>();
  const router = useRouter();
  const entry = useProgressEntry(studentId, entryId);
  const update = useUpdateProgress(studentId, entryId);
  return (
    <Screen testID="edit-lesson">
      <Stack.Screen options={{ title: t('lessons.edit') }} />
      {entry.isPending ? <LoadingState /> : null}
      {entry.isError ? (
        <ErrorState message={entry.error.message} onRetry={() => void entry.refetch()} />
      ) : null}
      {entry.isSuccess ? (
        <ProgressForm
          studentId={studentId}
          initial={formFromEntry(entry.data)}
          initialBook={entry.data.book}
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
