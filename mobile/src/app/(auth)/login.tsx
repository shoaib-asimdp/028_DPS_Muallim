import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { isApiError } from '@/api';
import { useAuth, validateLoginForm, type LoginFormErrors } from '@/auth';
import { AppText, Button, Screen, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { PrivacyPolicyLink } from '@/navigation/PrivacyPolicyLink';
import { SecureStorageError } from '@/services/secureStorage';
import { spacing } from '@/theme';

/** Maps the API's field names onto this form's fields. */
const SERVER_FIELDS: Record<string, keyof LoginFormErrors> = {
  login_id: 'loginId',
  password: 'password',
};

function messageFor(error: unknown): string {
  if (error instanceof SecureStorageError) {
    return t('auth.storageFailed');
  }
  if (isApiError(error)) {
    return error.message; // user-safe: server envelope message or a generic text
  }
  return t('error.unexpected');
}

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LoginFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    if (submitting) {
      return;
    }
    setFormError(null);
    const checked = validateLoginForm({ loginId, password });
    if (!checked.ok) {
      setFieldErrors(checked.errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      // On success the session changes and navigation moves to the role's home.
      await signIn(checked.values.loginId, checked.values.password);
    } catch (error) {
      if (isApiError(error) && error.status === 422) {
        const mapped: LoginFormErrors = {};
        for (const [field, issue] of Object.entries(error.fieldErrors())) {
          const key = SERVER_FIELDS[field];
          if (key) {
            mapped[key] = issue;
          }
        }
        setFieldErrors(mapped);
      }
      setFormError(messageFor(error));
      setPassword('');
      setSubmitting(false);
    }
  }

  return (
    <Screen testID="login-screen" edges={['top', 'bottom', 'left', 'right']}>
      {/* The app's name as a wordmark, then the form straight on the page (MU-072). */}
      <View style={styles.brand}>
        <AppText variant="display" color="primary">
          {t('app.name')}
        </AppText>
        <AppText color="textMuted">{t('auth.subtitle')}</AppText>
      </View>
      <View style={styles.form}>
        <TextField
          label={t('auth.loginId')}
          value={loginId}
          onChangeText={setLoginId}
          error={fieldErrors.loginId}
          editable={!submitting}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextField
          ref={passwordRef}
          label={t('auth.password')}
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
          editable={!submitting}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {formError ? (
          <AppText color="danger" role="alert" accessibilityLiveRegion="polite">
            {formError}
          </AppText>
        ) : null}
        <Button
          title={t('auth.submit')}
          loading={submitting}
          fullWidth
          onPress={() => void submit()}
        />
      </View>
      <PrivacyPolicyLink />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { gap: spacing.xs, marginTop: spacing.xl, marginBottom: spacing.md },
  form: { gap: spacing.md },
});
