import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '@/auth';
import { AppText, Button, Card, Screen, StatusChip } from '@/components/ui';
import { t } from '@/i18n';
import type { Role } from '@/session';

/** Placeholder home for a role until its dashboard story is implemented; offers sign-out. */
export function RoleHome({ role }: { role: Role }) {
  const { signOut } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  function handleSignOut(everywhere: boolean) {
    setSigningOut(true);
    // Navigation moves to sign-in as soon as the session is cleared.
    void signOut({ everywhere });
  }

  return (
    <Screen testID={`${role}-home`}>
      <AppText variant="title">{t(`home.${role}.title`)}</AppText>
      <Card>
        <StatusChip label={t('home.comingSoon')} tone="info" />
        <AppText color="textMuted">{t(`home.${role}.placeholder`)}</AppText>
      </Card>
      <Button
        title={t('auth.changePassword')}
        variant="secondary"
        disabled={signingOut}
        onPress={() => router.push('/change-password')}
      />
      <Button
        title={t('auth.signOut')}
        variant="secondary"
        loading={signingOut}
        onPress={() => handleSignOut(false)}
      />
      <Button
        title={t('auth.signOutEverywhere')}
        variant="ghost"
        disabled={signingOut}
        onPress={() => handleSignOut(true)}
      />
    </Screen>
  );
}
