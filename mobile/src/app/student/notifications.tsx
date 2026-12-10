import { Stack } from 'expo-router';

import { Screen } from '@/components/ui';
import { NotificationList } from '@/features/notifications/NotificationList';
import { t } from '@/i18n';

/** Student Alerts (MU-040), opened from the header. */
export default function StudentAlerts() {
  return (
    <Screen testID="student-notifications">
      <Stack.Screen options={{ title: t('tabs.alerts') }} />
      <NotificationList reader="student" />
    </Screen>
  );
}
