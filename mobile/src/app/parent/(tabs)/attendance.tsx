import { AppText, EmptyState, Screen } from '@/components/ui';
import { AttendanceMonth } from '@/features/attendance/AttendanceMonth';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { t } from '@/i18n';

/** Parent Attendance tab (MU-025): the selected child's month. */
export default function AttendanceTab() {
  const { selected } = useSelectedChild();
  return (
    <Screen testID="parent-attendance">
      {selected ? (
        <>
          <AppText variant="title">{selected.full_name}</AppText>
          <AttendanceMonth key={selected.id} studentId={selected.id} />
        </>
      ) : (
        <EmptyState title={t('children.none.title')} message={t('children.none.message')} />
      )}
    </Screen>
  );
}
