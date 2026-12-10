import { Stack, useLocalSearchParams } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useMistake, useUpdateMistake } from '@/features/mistakes/api';
import { mistakeFormFrom } from '@/features/mistakes/form';
import { MistakeForm } from '@/features/mistakes/MistakeForm';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';

/** Edit what, where and how serious; the status only changes through checks. */
export default function EditMistake() {
  const { studentId, mistakeId } = useLocalSearchParams<{
    studentId: string;
    mistakeId: string;
  }>();
  const leave = useLeave(`/muallim/students/${studentId}/mistakes/${mistakeId}`);
  const item = useMistake(studentId, mistakeId);
  const update = useUpdateMistake(studentId, mistakeId);
  return (
    <Screen testID="edit-mistake">
      <Stack.Screen options={{ title: t('mistake.edit') }} />
      {item.isPending ? <LoadingState /> : null}
      {item.isError ? (
        <ErrorState message={item.error.message} onRetry={() => void item.refetch()} />
      ) : null}
      {item.data ? (
        <MistakeForm
          initial={mistakeFormFrom(item.data)}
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
