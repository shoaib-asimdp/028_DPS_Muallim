import { useState } from 'react';
import { View, StyleSheet } from 'react-native';

import { isApiError } from '@/api';
import { AppText, Button } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { useResetPassword, useSetAccountActive } from './api';
import { confirmAction } from './status';
import { TemporaryPasswordPanel } from './TemporaryPasswordPanel';

type Props = {
  userId: string;
  name: string;
  loginId: string;
  isActive: boolean;
};

/** Reset password and switch off/on for a parent or student account (MU-016). */
export function ManageAccess({ userId, name, loginId, isActive }: Props) {
  const reset = useResetPassword();
  const setActive = useSetAccountActive();
  const [temporary, setTemporary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = reset.isPending || setActive.isPending;

  function fail(problem: unknown) {
    setError(isApiError(problem) ? problem.message : t('error.unexpected'));
  }

  if (temporary) {
    return (
      <TemporaryPasswordPanel
        name={name}
        loginId={loginId}
        password={temporary}
        onDone={() => setTemporary(null)}
      />
    );
  }

  return (
    <View style={styles.actions}>
      {error ? (
        <AppText color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
      <Button
        title={t('account.reset')}
        icon="password"
        variant="secondary"
        fullWidth
        loading={reset.isPending}
        disabled={busy || !isActive}
        onPress={() =>
          confirmAction(
            t('account.reset.confirmTitle', { name }),
            t('account.reset.confirmMessage'),
            t('account.reset.confirm'),
            () => {
              setError(null);
              reset.mutate(userId, {
                onSuccess: (result) => setTemporary(result.temporary_password),
                onError: fail,
              });
            },
          )
        }
      />
      {isActive ? (
        <Button
          title={t('account.off')}
          variant="danger"
          fullWidth
          loading={setActive.isPending}
          disabled={busy}
          onPress={() =>
            confirmAction(
              t('account.off.confirmTitle', { name }),
              t('account.off.confirmMessage'),
              t('account.off.confirm'),
              () => {
                setError(null);
                setActive.mutate({ userId, active: false }, { onError: fail });
              },
            )
          }
        />
      ) : (
        <Button
          title={t('account.on')}
          variant="secondary"
          fullWidth
          loading={setActive.isPending}
          disabled={busy}
          onPress={() => {
            setError(null);
            setActive.mutate({ userId, active: true }, { onError: fail });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.sm } });
