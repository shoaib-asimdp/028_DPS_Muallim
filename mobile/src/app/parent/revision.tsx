import { Stack } from 'expo-router';

import { AppText, EmptyState, Screen } from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { RevisionOverview } from '@/features/revision/RevisionOverview';
import { t } from '@/i18n';

/** Parent: the selected child's upcoming revision and recent results (MU-038). */
export default function ParentRevision() {
  const { selected } = useSelectedChild();
  return (
    <Screen testID="parent-revision">
      <Stack.Screen options={{ title: t('revision.title') }} />
      {selected ? (
        <>
          <AppText variant="title">{selected.full_name}</AppText>
          <RevisionOverview
            key={selected.id}
            studentId={selected.id}
            emptyMessage={t('revision.noneYet', { name: selected.full_name })}
          />
        </>
      ) : (
        <EmptyState title={t('children.none.title')} message={t('children.none.message')} />
      )}
    </Screen>
  );
}
