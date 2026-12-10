import { Screen } from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { NotificationList } from '@/features/notifications/NotificationList';

/** Parent Alerts tab (MU-040): opening a notification switches to that child. */
export default function AlertsTab() {
  const { children, select } = useSelectedChild();
  return (
    <Screen testID="parent-notifications">
      <NotificationList
        reader="parent"
        beforeOpen={(item) => {
          if (item.student_id && children.some((child) => child.id === item.student_id)) {
            select(item.student_id);
          }
        }}
      />
    </Screen>
  );
}
