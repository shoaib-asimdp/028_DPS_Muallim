import { useState } from 'react';

import { isApiError } from '@/api';
import { AppText, Button, Card, TextField } from '@/components/ui';
import { t } from '@/i18n';

import {
  STUDENT_SERVER_FIELDS,
  validateStudentForm,
  type StudentFormErrors,
  type StudentFormValues,
} from './form';
import type { StudentInput } from './types';

type Props = {
  initial: StudentFormValues;
  submitLabel: string;
  /** Resolve on success (the screen navigates); throw ApiError to show its messages. */
  onSubmit: (input: StudentInput) => Promise<void>;
  onCancel: () => void;
};

/** Name, enrolment date and private notes; shared by the new and edit screens. */
export function StudentForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<StudentFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (field: keyof StudentFormValues) => (text: string) =>
    setValues((current) => ({ ...current, [field]: text }));

  async function submit() {
    if (saving) {
      return;
    }
    setFormError(null);
    const checked = validateStudentForm(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(checked.input);
    } catch (error) {
      if (isApiError(error) && error.status === 422) {
        const mapped: StudentFormErrors = {};
        for (const [field, issue] of Object.entries(error.fieldErrors())) {
          const key = STUDENT_SERVER_FIELDS[field];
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
        label={t('student.fullName')}
        value={values.fullName}
        onChangeText={set('fullName')}
        error={errors.fullName}
        editable={!saving}
        autoCapitalize="words"
        autoComplete="off"
        maxLength={120}
      />
      <TextField
        label={t('student.enrolledOn')}
        helperText={t('student.dateHelp')}
        value={values.enrolledOn}
        onChangeText={set('enrolledOn')}
        error={errors.enrolledOn}
        editable={!saving}
        keyboardType="numbers-and-punctuation"
        autoCorrect={false}
        maxLength={10}
      />
      <TextField
        label={`${t('student.notes')} (${t('common.optional')})`}
        helperText={t('student.notesHelp')}
        value={values.notes}
        onChangeText={set('notes')}
        error={errors.notes}
        editable={!saving}
        multiline
        maxLength={2000}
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
