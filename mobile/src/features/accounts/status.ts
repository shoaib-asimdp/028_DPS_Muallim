import { Alert } from 'react-native';

import type { StatusTone } from '@/components/ui';
import { t } from '@/i18n';

/** One label for an account's state: switched off, waiting for first sign-in, or active. */
export function accountStatus(account: { is_active: boolean; must_change_password: boolean }): {
  label: string;
  tone: StatusTone;
} {
  if (!account.is_active) {
    return { label: t('account.status.off'), tone: 'neutral' };
  }
  if (account.must_change_password) {
    return { label: t('account.status.pending'), tone: 'warning' };
  }
  return { label: t('account.status.active'), tone: 'success' };
}

/** Ask before an action that changes someone's access. */
export function confirmAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
) {
  Alert.alert(title, message, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}
