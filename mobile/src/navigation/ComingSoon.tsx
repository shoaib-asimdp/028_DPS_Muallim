import { AppText, Card, Screen, StatusChip } from '@/components/ui';
import { t, type StringKey } from '@/i18n';

/** A tab whose feature arrives in a later story. */
export function ComingSoon({ message, testID }: { message: StringKey; testID: string }) {
  return (
    <Screen testID={testID}>
      <Card>
        <StatusChip label={t('home.comingSoon')} tone="info" />
        <AppText color="textMuted">{t(message)}</AppText>
      </Card>
    </Screen>
  );
}
