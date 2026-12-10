import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '@/auth';
import { AppText, Button } from '@/components/ui';
import { useOutbox } from '@/features/offline/OutboxProvider';
import { PushSetting } from '@/features/push/PushSetting';
import { DisplaySettings } from '@/settings/DisplaySettings';
import { t } from '@/i18n';

import { PrivacyPolicyLink } from './PrivacyPolicyLink';

/** Change password, sign out and the privacy policy; shown on the Muallim's More tab and the parent/student Profile. */
export function AccountActions() {
  const { signOut } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const { items } = useOutbox();

  function handleSignOut(everywhere: boolean) {
    setSigningOut(true);
    // Navigation moves to sign-in as soon as the session is cleared.
    void signOut({ everywhere });
  }

  return (
    <>
      <DisplaySettings />
      <PushSetting />
      {items.length ? (
        <AppText color="warning" role="alert">
          {t('offline.signOutWarning', { count: items.length })}
        </AppText>
      ) : null}
      <Button
        title={t('auth.changePassword')}
        icon="password"
        variant="secondary"
        fullWidth
        disabled={signingOut}
        onPress={() => router.push('/change-password')}
      />
      <Button
        title={t('auth.signOut')}
        icon="signOut"
        variant="secondary"
        fullWidth
        loading={signingOut}
        onPress={() => handleSignOut(false)}
      />
      <Button
        title={t('auth.signOutEverywhere')}
        icon="signOut"
        variant="ghost"
        fullWidth
        disabled={signingOut}
        onPress={() => handleSignOut(true)}
      />
      <PrivacyPolicyLink />
    </>
  );
}
