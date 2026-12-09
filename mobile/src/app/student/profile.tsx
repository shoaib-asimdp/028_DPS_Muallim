import { Stack } from 'expo-router';

import { useAuth } from '@/auth';
import { AppText, Card, Screen } from '@/components/ui';
import { t } from '@/i18n';
import { AccountActions } from '@/navigation/AccountActions';

export default function Profile() {
  const { user } = useAuth();
  return (
    <Screen testID="student-profile">
      <Stack.Screen options={{ title: t('profile.title') }} />
      <Card>
        <AppText variant="title">{user?.full_name}</AppText>
        <AppText color="textMuted">{user?.login_id}</AppText>
      </Card>
      <AccountActions />
    </Screen>
  );
}
