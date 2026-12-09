import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';

import { Screen } from '@/components/ui';
import { useCreateParent } from '@/features/accounts/api';
import { ParentForm } from '@/features/accounts/ParentForm';
import { TemporaryPasswordPanel } from '@/features/accounts/TemporaryPasswordPanel';
import type { ParentCreated } from '@/features/accounts/types';
import { t } from '@/i18n';

/** New parent (MU-013). The temporary password is shown once, then the parent's screen opens. */
export default function NewParent() {
  const router = useRouter();
  const create = useCreateParent();
  const [created, setCreated] = useState<ParentCreated | null>(null);

  return (
    <Screen testID="new-parent">
      <Stack.Screen options={{ title: t('parents.new') }} />
      {created ? (
        <TemporaryPasswordPanel
          name={created.parent.full_name}
          loginId={created.parent.login_id}
          password={created.temporary_password}
          onDone={() => router.replace(`/muallim/parents/${created.parent.id}`)}
        />
      ) : (
        <ParentForm
          initial={{ fullName: '', loginId: '', phone: '' }}
          editLoginId
          submitLabel={t('parent.create')}
          onSubmit={async (input) => setCreated(await create.mutateAsync(input))}
          onCancel={() => router.back()}
        />
      )}
    </Screen>
  );
}
