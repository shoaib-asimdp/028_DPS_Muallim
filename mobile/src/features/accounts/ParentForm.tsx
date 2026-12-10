import { useState } from 'react';

import { isApiError } from '@/api';
import { AppText, Button, Card, TextField } from '@/components/ui';
import { t } from '@/i18n';

import {
  PARENT_SERVER_FIELDS,
  validateParentForm,
  type ParentFormErrors,
  type ParentFormValues,
} from './form';
import type { ParentInput } from './types';

type Props = {
  initial: ParentFormValues;
  /** The login ID is fixed once the account exists, so editing hides it. */
  editLoginId: boolean;
  submitLabel: string;
  onSubmit: (input: ParentInput) => Promise<void>;
  onCancel: () => void;
};

/** Name, login ID and optional phone (BR8: no email or address). */
export function ParentForm({ initial, editLoginId, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<ParentFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (field: keyof ParentFormValues) => (text: string) =>
    setValues((current) => ({ ...current, [field]: text }));

  async function submit() {
    if (saving) {
      return;
    }
    setFormError(null);
    const checked = validateParentForm(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(checked.input);
    } catch (error) {
      if (isApiError(error) && (error.status === 422 || error.status === 409)) {
        const mapped: ParentFormErrors = {};
        for (const [field, issue] of Object.entries(error.fieldErrors())) {
          const key = PARENT_SERVER_FIELDS[field];
          if (key) {
            mapped[key] = issue;
          }
        }
        setErrors(mapped);
      }
      setFormError(isApiError(error) ? error.message : t('error.unexpected'));
      setSaving(false);
    }
  }

  return (
    <Card>
      <TextField
        label={t('parent.fullName')}
        value={values.fullName}
        onChangeText={set('fullName')}
        error={errors.fullName}
        editable={!saving}
        autoCapitalize="words"
        autoComplete="off"
        maxLength={120}
      />
      {editLoginId ? (
        <TextField
          label={t('auth.loginId')}
          helperText={t('account.loginIdHelp')}
          value={values.loginId}
          onChangeText={set('loginId')}
          error={errors.loginId}
          editable={!saving}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          maxLength={64}
        />
      ) : null}
      <TextField
        label={`${t('parent.phone')} (${t('common.optional')})`}
        helperText={t('parent.phoneHelp')}
        value={values.phone}
        onChangeText={set('phone')}
        error={errors.phone}
        editable={!saving}
        keyboardType="phone-pad"
        autoComplete="off"
        maxLength={20}
      />
      {formError ? (
        <AppText color="danger" role="alert" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}
      <Button
        title={submitLabel}
        icon="save"
        loading={saving}
        fullWidth
        onPress={() => void submit()}
      />
      <Button
        title={t('common.cancel')}
        variant="ghost"
        disabled={saving}
        fullWidth
        onPress={onCancel}
      />
    </Card>
  );
}
