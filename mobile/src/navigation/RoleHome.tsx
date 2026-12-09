import { AppText, Card, Screen, StatusChip } from '@/components/ui';
import { t } from '@/i18n';
import type { Role } from '@/session';

/** Placeholder home for a role until its dashboard story is implemented. */
export function RoleHome({ role }: { role: Role }) {
  return (
    <Screen testID={`${role}-home`}>
      <AppText variant="title">{t(`home.${role}.title`)}</AppText>
      <Card>
        <StatusChip label={t('home.comingSoon')} tone="info" />
        <AppText color="textMuted">{t(`home.${role}.placeholder`)}</AppText>
      </Card>
    </Screen>
  );
}
