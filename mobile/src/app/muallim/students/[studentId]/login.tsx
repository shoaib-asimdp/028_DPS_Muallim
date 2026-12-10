import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { isApiError } from '@/api';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { useCreateStudentLogin } from '@/features/accounts/api';
import { loginIdSchema } from '@/features/accounts/form';
import { TemporaryPasswordPanel } from '@/features/accounts/TemporaryPasswordPanel';
import type { StudentLoginCreated } from '@/features/accounts/types';
import { useStudent } from '@/features/students/api';
import { t } from '@/i18n';

/** Give a student their own login (MU-015); the temporary password is shown once. */
export default function CreateStudentLogin() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const student = useStudent(studentId);
  const create = useCreateStudentLogin(studentId);
  const [loginId, setLoginId] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<StudentLoginCreated | null>(null);

  async function submit() {
    setFormError(null);
    const checked = loginIdSchema.safeParse(loginId);
    if (!checked.success) {
      setFieldError(checked.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    try {
      setCreated(await create.mutateAsync(checked.data));
    } catch (error) {
      if (isApiError(error)) {
        setFieldError(error.fieldErrors().login_id);
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
    }
  }

  const name = student.data?.full_name ?? '';
  return (
    <Screen testID="create-student-login">
      <Stack.Screen options={{ title: t('student.login.create') }} />
      {created ? (
        <TemporaryPasswordPanel
          name={name}
          loginId={created.login.login_id}
          password={created.temporary_password}
          onDone={() => router.back()}
        />
      ) : (
        <Card>
          <AppText color="textMuted">{t('student.login.help', { name })}</AppText>
          <TextField
            label={t('auth.loginId')}
            helperText={t('account.loginIdHelp')}
            value={loginId}
            onChangeText={setLoginId}
            error={fieldError}
            editable={!create.isPending}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            maxLength={64}
          />
          {formError ? (
            <AppText color="danger" role="alert" accessibilityLiveRegion="polite">
              {formError}
            </AppText>
          ) : null}
          <Button
            title={t('student.login.create')}
            icon="password"
            loading={create.isPending}
            fullWidth
            onPress={() => void submit()}
          />
          <Button
            title={t('common.cancel')}
            variant="ghost"
            fullWidth
            disabled={create.isPending}
            onPress={() => router.back()}
          />
        </Card>
      )}
    </Screen>
  );
}
