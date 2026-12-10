import { useState } from 'react';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  ErrorState,
  LoadingState,
  TextField,
} from '@/components/ui';
import { useSurahs } from '@/features/progress/api';
import { PORTION_MODES } from '@/features/progress/form';
import { PortionFields } from '@/features/progress/PortionFields';
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';

import { validateRevisionForm, type RevisionFormErrors, type RevisionFormValues } from './form';
import type { RevisionInput } from './types';

const MODE_CHOICES = PORTION_MODES.map((value) => ({ value, label: t(`portion.mode.${value}`) }));

/** Server errors for a single scheduled item come back as `items.0.<field>`. */
export function itemErrors(fields: Record<string, string>): RevisionFormErrors {
  const errors: Record<string, string> = {};
  for (const [field, issue] of Object.entries(fields)) {
    errors[field.replace(/^items\.0\./, '')] = issue;
  }
  return errors as RevisionFormErrors;
}

type Props = {
  initial: RevisionFormValues;
  submitLabel: string;
  /** Throw ApiError to show the server's messages on the fields. */
  onSubmit: (input: RevisionInput) => Promise<void>;
  onCancel: () => void;
};

/** One revision: the day, the subject (optional) and the portion (MU-032). */
export function RevisionForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const subjects = useSubjects(false);
  const surahs = useSurahs();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<RevisionFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const patch = (changes: Partial<RevisionFormValues>) =>
    setValues((current) => ({ ...current, ...changes }));

  async function submit() {
    if (saving) return;
    setFormError(null);
    const checked = validateRevisionForm(values, surahs.data);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(checked.input);
    } catch (error) {
      if (isApiError(error)) {
        setErrors(itemErrors(error.fieldErrors()));
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
      setSaving(false);
    }
  }

  if (subjects.isPending || surahs.isPending) {
    return <LoadingState />;
  }
  if (subjects.isError || surahs.isError) {
    return (
      <ErrorState
        message={(subjects.error ?? surahs.error)?.message}
        onRetry={() => {
          void subjects.refetch();
          void surahs.refetch();
        }}
      />
    );
  }
  const problem = errors.portion ?? errors.subject_id ?? errors.student;
  return (
    <Card>
      <TextField
        label={t('revision.field.day')}
        helperText={t('student.dateHelp')}
        value={values.scheduledFor}
        onChangeText={(value) => patch({ scheduledFor: value })}
        error={errors.scheduled_for}
        editable={!saving}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      <ChoiceChips
        label={t('lesson.subject')}
        choices={[
          { value: '', label: t('homework.noSubject') },
          ...subjects.data.map((subject) => ({ value: subject.id, label: subject.name })),
        ]}
        value={values.subjectId}
        onChange={(value) => patch({ subjectId: value })}
        disabled={saving}
      />
      <PortionFields
        values={values}
        onChange={patch}
        modes={MODE_CHOICES}
        errors={errors}
        surahs={surahs.data}
        disabled={saving}
        quran={{}}
      />
      {problem ? (
        <AppText variant="caption" color="danger" role="alert">
          {problem}
        </AppText>
      ) : null}
      {formError ? (
        <AppText color="danger" role="alert">
          {formError}
        </AppText>
      ) : null}
      <Button
        title={submitLabel}
        icon="save"
        fullWidth
        loading={saving}
        onPress={() => void submit()}
      />
      <Button
        title={t('common.cancel')}
        variant="ghost"
        fullWidth
        disabled={saving}
        onPress={onCancel}
      />
    </Card>
  );
}
