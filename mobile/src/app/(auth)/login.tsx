import { AppText, Card, Screen } from '@/components/ui';
import { t } from '@/i18n';

/** Placeholder: the sign-in form is built in MU-005. */
export default function LoginScreen() {
  return (
    <Screen testID="login-screen">
      <AppText variant="display">{t('app.name')}</AppText>
      <Card>
        <AppText variant="subtitle">{t('auth.title')}</AppText>
        <AppText color="textMuted">{t('auth.placeholder')}</AppText>
      </Card>
    </Screen>
  );
}
