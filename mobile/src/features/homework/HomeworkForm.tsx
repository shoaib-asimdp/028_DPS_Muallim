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
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';

import { validateHomeworkForm, type HomeworkFormErrors, type HomeworkFormValues } from './form';
import type { HomeworkInput } from './types';

/** Thrown by `onSubmit` for a problem outside the form; its message is shown as is. */
export class FormProblem extends Error {}

type Props = {
  initial: HomeworkFormValues;
  submitLabel: string;
  /** Throw ApiError to show the server's messages on the fields. */
  onSubmit: (input: HomeworkInput) => Promise<void>;
  onCancel: () => void;
};

/** Assign or edit homework (MU-028). */
export function HomeworkForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const subjects = useSubjects(false);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<HomeworkFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof HomeworkFormValues>(field: K, value: HomeworkFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function submit() {
    if (saving) {
      return;
    }
    setFormError(null);
    const checked = validateHomeworkForm(values);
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
        setErrors(error.fieldErrors() as HomeworkFormErrors);
        setFormError(error.message);
      } else if (error instanceof FormProblem) {
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
      setSaving(false);
    }
  }

  if (subjects.isPending) {
    return <LoadingState />;
  }
  if (subjects.isError) {
    return <ErrorState message={subjects.error.message} onRetry={() => void subjects.refetch()} />;
  }

  return (
    <Card>
      <TextField
        label={t('homework.field.title')}
        value={values.title}
        onChangeText={(value) => set('title', value)}
        error={errors.title}
        editable={!saving}
        maxLength={200}
      />
      <TextField
        label={`${t('homework.field.instructions')} (${t('common.optional')})`}
        value={values.instructions}
        onChangeText={(value) => set('instructions', value)}
        error={errors.instructions}
        editable={!saving}
        multiline
        maxLength={2000}
      />
      <ChoiceChips
        label={t('lesson.subject')}
        choices={[
          { value: '', label: t('homework.noSubject') },
          ...subjects.data.map((subject) => ({ value: subject.id, label: subject.name })),
        ]}
        value={values.subjectId}
        onChange={(value) => set('subjectId', value)}
        disabled={saving}
      />
      {errors.subject_id ? (
        <AppText variant="caption" color="danger" role="alert">
          {errors.subject_id}
        </AppText>
      ) : null}
      <TextField
        label={t('homework.field.assignedOn')}
        helperText={t('student.dateHelp')}
        value={values.assignedOn}
        onChangeText={(value) => set('assignedOn', value)}
        error={errors.assigned_on}
        editable={!saving}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      <TextField
        label={t('homework.field.dueOn')}
        helperText={t('student.dateHelp')}
        value={values.dueOn}
        onChangeText={(value) => set('dueOn', value)}
        error={errors.due_on}
        editable={!saving}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      {errors.student ? (
        <AppText color="danger" role="alert">
          {errors.student}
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
