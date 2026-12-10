import { Stack, useLocalSearchParams } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useRevision, useUpdateRevision } from '@/features/revision/api';
import { revisionFormFrom } from '@/features/revision/form';
import { RevisionForm } from '@/features/revision/RevisionForm';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';

/** Change the day, subject or portion of pending revision. */
export default function EditRevision() {
  const { studentId, revisionId } = useLocalSearchParams<{
    studentId: string;
    revisionId: string;
  }>();
  const leave = useLeave(`/muallim/students/${studentId}/revisions/${revisionId}`);
  const item = useRevision(studentId, revisionId);
  const update = useUpdateRevision(studentId, revisionId);
  return (
    <Screen testID="edit-revision">
      <Stack.Screen options={{ title: t('revision.edit') }} />
      {item.isPending ? <LoadingState /> : null}
      {item.isError ? (
        <ErrorState message={item.error.message} onRetry={() => void item.refetch()} />
      ) : null}
      {item.data ? (
        <RevisionForm
          initial={revisionFormFrom(item.data)}
          submitLabel={t('common.save')}
          onSubmit={async (input) => {
            await update.mutateAsync(input);
            leave();
          }}
          onCancel={leave}
        />
      ) : null}
    </Screen>
  );
}
