import { AppText, EmptyState, Screen } from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { HomeworkOverview } from '@/features/homework/HomeworkOverview';
import { t } from '@/i18n';

/** Parent Homework tab (MU-034): the selected child's to-do and done homework. */
export default function HomeworkTab() {
  const { selected } = useSelectedChild();
  return (
    <Screen testID="parent-homework">
      {selected ? (
        <>
          <AppText variant="title">{selected.full_name}</AppText>
          <HomeworkOverview
            key={selected.id}
            studentId={selected.id}
            emptyMessage={t('homework.noneYet', { name: selected.full_name })}
          />
        </>
      ) : (
        <EmptyState title={t('children.none.title')} message={t('children.none.message')} />
      )}
    </Screen>
  );
}
