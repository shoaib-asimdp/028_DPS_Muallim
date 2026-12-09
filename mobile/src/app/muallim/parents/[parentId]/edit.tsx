import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useParent, useUpdateParent } from '@/features/accounts/api';
import { ParentForm } from '@/features/accounts/ParentForm';
import { t } from '@/i18n';

/** Edit a parent's name and phone. The login ID stays as it is. */
export default function EditParent() {
  const { parentId } = useLocalSearchParams<{ parentId: string }>();
  const router = useRouter();
  const parent = useParent(parentId);
  const update = useUpdateParent(parentId);

  return (
    <Screen testID="edit-parent">
      <Stack.Screen options={{ title: t('parent.edit') }} />
      {parent.isPending ? <LoadingState /> : null}
      {parent.isError ? (
        <ErrorState message={parent.error.message} onRetry={() => void parent.refetch()} />
      ) : null}
      {parent.isSuccess ? (
        <ParentForm
          initial={{
            fullName: parent.data.full_name,
            loginId: parent.data.login_id,
            phone: parent.data.phone ?? '',
          }}
          editLoginId={false}
          submitLabel={t('common.save')}
          onSubmit={async (input) => {
            await update.mutateAsync({ full_name: input.full_name, phone: input.phone });
            router.back();
          }}
          onCancel={() => router.back()}
        />
      ) : null}
    </Screen>
  );
}
