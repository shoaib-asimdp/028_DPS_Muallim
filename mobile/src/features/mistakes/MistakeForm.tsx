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
import { PortionFields } from '@/features/progress/PortionFields';
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';

import {
  LOCATION_MODES,
  validateMistakeForm,
  type LocationMode,
  type MistakeFormErrors,
  type MistakeFormValues,
} from './form';
import { CATEGORIES, SEVERITIES, type MistakeCategory, type MistakeInput } from './types';

const CATEGORY_CHOICES = CATEGORIES.map((value) => ({
  value,
  label: t(`mistake.category.${value}`),
}));
const SEVERITY_CHOICES = SEVERITIES.map((value) => ({
  value,
  label: t(`mistake.severity.${value}`),
}));
const LOCATION_CHOICES = LOCATION_MODES.map((value) => ({
  value,
  label: value === 'none' ? t('mistake.noLocation') : t(`portion.mode.${value}`),
}));

type Props = {
  initial: MistakeFormValues;
  submitLabel: string;
  /** Throw ApiError to show the server's messages on the fields. */
  onSubmit: (input: MistakeInput) => Promise<void>;
  onCancel: () => void;
};

/** Record or edit a mistake (MU-030): what, how serious, where (optional). */
export function MistakeForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const subjects = useSubjects(false);
  const surahs = useSurahs();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<MistakeFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof MistakeFormValues>(field: K, value: MistakeFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function submit() {
    if (saving) {
      return;
    }
    setFormError(null);
    const checked = validateMistakeForm(values, surahs.data);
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
        setErrors(error.fieldErrors() as MistakeFormErrors);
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

  const problem = (message?: string) =>
    message ? (
      <AppText variant="caption" color="danger" role="alert">
        {message}
      </AppText>
    ) : null;
  return (
    <Card>
      {values.progressEntryId ? (
        <AppText color="textMuted">{t('mistake.fromLesson')}</AppText>
      ) : null}
      <ChoiceChips<MistakeCategory | ''>
        label={t('mistake.field.category')}
        choices={CATEGORY_CHOICES}
        value={values.category}
        onChange={(value) => set('category', value)}
        disabled={saving}
      />
      {problem(errors.category)}
      <ChoiceChips
        label={t('mistake.field.severity')}
        choices={SEVERITY_CHOICES}
        value={values.severity}
        onChange={(value) => set('severity', value)}
        disabled={saving}
      />
      <TextField
        label={t('mistake.field.description')}
        value={values.description}
        onChangeText={(value) => set('description', value)}
        error={errors.description}
        editable={!saving}
        multiline
        maxLength={2000}
      />
      <TextField
        label={t('mistake.field.noticedOn')}
        helperText={t('student.dateHelp')}
        value={values.noticedOn}
        onChangeText={(value) => set('noticedOn', value)}
        error={errors.noticed_on}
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
        onChange={(value) => set('subjectId', value)}
        disabled={saving}
      />
      {problem(errors.subject_id ?? errors.progress_entry_id)}

      <AppText variant="subtitle">{t('mistake.where')}</AppText>
      <PortionFields<LocationMode>
        values={values}
        onChange={(patch) => setValues((current) => ({ ...current, ...patch }))}
        modes={LOCATION_CHOICES}
        errors={errors}
        surahs={surahs.data}
        disabled={saving}
        quran={{ single: true }}
      />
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
