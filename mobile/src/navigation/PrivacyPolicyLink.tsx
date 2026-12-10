import * as Linking from 'expo-linking';

import { Button } from '@/components/ui';
import { getConfig, privacyPolicyUrl } from '@/config';
import { t } from '@/i18n';

/** Opens the privacy policy in the browser (MU-063); on the sign-in screen and account sections. */
export function PrivacyPolicyLink() {
  return (
    <Button
      title={t('privacy.link')}
      variant="ghost"
      fullWidth
      accessibilityRole="link"
      accessibilityHint={t('privacy.hint')}
      onPress={() => {
        // A failure (no browser) leaves the user where they are; there is nothing to retry.
        Linking.openURL(privacyPolicyUrl(getConfig().apiUrl)).catch(() => undefined);
      }}
    />
  );
}
