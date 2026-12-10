import { Stack, useRouter } from 'expo-router';

import { AppText, Button, Screen } from '@/components/ui';
import { t } from '@/i18n';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ title: t('notFound.title') }} />
      <Screen centered testID="not-found">
        <AppText variant="title" align="center">
          {t('notFound.title')}
        </AppText>
        <AppText color="textMuted" align="center">
          {t('notFound.message')}
        </AppText>
        <Button title={t('common.goHome')} icon="home" onPress={() => router.replace('/')} />
      </Screen>
    </>
  );
}
