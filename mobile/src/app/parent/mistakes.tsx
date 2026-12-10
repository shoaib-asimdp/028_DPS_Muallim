import { Stack } from 'expo-router';

import { AppText, EmptyState, Screen } from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { MistakeOverview } from '@/features/mistakes/MistakeOverview';
import { t } from '@/i18n';

/** Parent: the selected child's mistakes and their correction checks (MU-035). */
export default function ParentMistakes() {
  const { selected } = useSelectedChild();
  return (
    <Screen testID="parent-mistakes">
      <Stack.Screen options={{ title: t('mistake.title') }} />
      {selected ? (
        <>
          <AppText variant="title">{selected.full_name}</AppText>
          <MistakeOverview
            key={selected.id}
            studentId={selected.id}
            emptyMessage={t('mistake.noneYet', { name: selected.full_name })}
          />
        </>
      ) : (
        <EmptyState title={t('children.none.title')} message={t('children.none.message')} />
      )}
    </Screen>
  );
}
