import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInputInstance } from 'react-native';

import { isApiError } from '@/api';
import { useAuth, validateChangePassword, type ChangePasswordErrors } from '@/auth';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { useSession } from '@/session';

/** Maps the API's field names onto this form's fields. */
const SERVER_FIELDS: Record<string, keyof ChangePasswordErrors> = {
  current_password: 'currentPassword',
  new_password: 'newPassword',
};

/**
 * /change-password. Forced after signing in with a temporary password (nothing else is
 * reachable until it succeeds); otherwise opened from the home screen and cancellable.
 */
export default function ChangePasswordScreen() {
  const router = useRouter();
  const session = useSession();
  const { changePassword, signOut } = useAuth();
  const forced = session.status === 'signedIn' && Boolean(session.mustChangePassword);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<ChangePasswordErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const newRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  /** Back to where the user came from; after a forced change, on to their home. */
  function leave() {
    if (!forced && router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  async function submit() {
    if (submitting) {
      return;
    }
    setFormError(null);
    const checked = validateChangePassword({ currentPassword, newPassword, confirmPassword });
    if (!checked.ok) {
      setFieldErrors(checked.errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await changePassword(checked.values.currentPassword, checked.values.newPassword);
      leave();
    } catch (error) {
      if (isApiError(error) && error.status === 422) {
        const mapped: ChangePasswordErrors = {};
        for (const [field, issue] of Object.entries(error.fieldErrors())) {
          const key = SERVER_FIELDS[field];
          if (key) {
            mapped[key] = issue;
          }
        }
        setFieldErrors(mapped);
        if (Object.keys(mapped).length === 0) {
          setFormError(error.message);
        }
      } else {
        setFormError(isApiError(error) ? error.message : t('error.unexpected'));
      }
      setSubmitting(false);
    }
  }

  return (
    <Screen testID="change-password-screen">
      <AppText variant="title">
        {forced ? t('auth.changePassword.forcedTitle') : t('auth.changePassword')}
      </AppText>
      <Card>
        <AppText color="textMuted">
          {forced ? t('auth.changePassword.forcedHelp') : t('auth.changePassword.help')}
        </AppText>
        <TextField
          label={t('auth.currentPassword')}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          error={fieldErrors.currentPassword}
          editable={!submitting}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="next"
          onSubmitEditing={() => newRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextField
          ref={newRef}
          label={t('auth.newPassword')}
          helperText={t('auth.newPasswordHelp')}
          value={newPassword}
          onChangeText={setNewPassword}
          error={fieldErrors.newPassword}
          editable={!submitting}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextField
          ref={confirmRef}
          label={t('auth.confirmPassword')}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          error={fieldErrors.confirmPassword}
          editable={!submitting}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {formError ? (
          <AppText color="danger" role="alert" accessibilityLiveRegion="polite">
            {formError}
          </AppText>
        ) : null}
        <Button
          title={t('auth.changePassword.submit')}
          loading={submitting}
          fullWidth
          onPress={() => void submit()}
        />
      </Card>
      {forced ? (
        <Button
          title={t('auth.signOut')}
          icon="signOut"
          variant="ghost"
          disabled={submitting}
          onPress={() => void signOut()}
        />
      ) : (
        <Button
          title={t('auth.changePassword.cancel')}
          variant="ghost"
          disabled={submitting}
          onPress={leave}
        />
      )}
    </Screen>
  );
}
