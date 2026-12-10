import { Stack } from 'expo-router';

import { AppText, EmptyState, Screen } from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { StudentReportView } from '@/features/reports/StudentReportView';
import { t } from '@/i18n';

/** Parent: the chosen child's progress report (MU-044). */
export default function ParentReport() {
  const { selected } = useSelectedChild();
  return (
    <Screen testID="parent-report">
      <Stack.Screen options={{ title: t('report.title') }} />
      {selected ? (
        <>
          <AppText variant="title">{selected.full_name}</AppText>
          <StudentReportView key={selected.id} studentId={selected.id} />
        </>
      ) : (
        <EmptyState title={t('children.none.title')} message={t('children.none.message')} />
      )}
    </Screen>
  );
}
