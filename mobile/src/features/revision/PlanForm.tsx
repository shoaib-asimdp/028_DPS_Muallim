import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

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
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

import { MAX_PLAN_DAYS, validatePlan, type PlanErrors, type PlanValues } from './form';
import type { RevisionInput } from './types';

type Props = {
  startOn: string;
  onSubmit: (items: RevisionInput[]) => Promise<void>;
  onCancel: () => void;
};

/** Spread a page range evenly over consecutive days, with a preview (MU-032). */
export function PlanForm({ startOn, onSubmit, onCancel }: Props) {
  const subjects = useSubjects(false);
  const [values, setValues] = useState<PlanValues>({
    startOn,
    pageFrom: '',
    pageTo: '',
    days: '7',
    subjectId: '',
  });
  const [errors, setErrors] = useState<PlanErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (field: keyof PlanValues, value: string) =>
    setValues((current) => ({ ...current, [field]: value }));
  const plan = validatePlan(values);

  async function submit() {
    if (saving) return;
    setFormError(null);
    if (!plan.ok) {
      setErrors(plan.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(plan.items);
    } catch (error) {
      setFormError(isApiError(error) ? error.message : t('error.unexpected'));
      setSaving(false);
    }
  }

  if (subjects.isPending) {
    return <LoadingState />;
  }
  if (subjects.isError) {
    return <ErrorState message={subjects.error.message} onRetry={() => void subjects.refetch()} />;
  }
  const field = (
    label: string,
    name: keyof PlanValues,
    props: { keyboardType: 'number-pad' | 'numbers-and-punctuation'; maxLength: number },
  ) => (
    <View style={styles.half}>
      <TextField
        label={label}
        value={values[name]}
        onChangeText={(value) => set(name, value)}
        error={errors[name]}
        editable={!saving}
        {...props}
      />
    </View>
  );
  return (
    <Card>
      <TextField
        label={t('revision.field.startOn')}
        helperText={t('student.dateHelp')}
        value={values.startOn}
        onChangeText={(value) => set('startOn', value)}
        error={errors.startOn}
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
      <View style={styles.pair}>
        {field(t('portion.pageFrom'), 'pageFrom', { keyboardType: 'number-pad', maxLength: 3 })}
        {field(t('portion.pageTo'), 'pageTo', { keyboardType: 'number-pad', maxLength: 3 })}
      </View>
      <TextField
        label={t('revision.field.days', { max: MAX_PLAN_DAYS })}
        value={values.days}
        onChangeText={(value) => set('days', value)}
        error={errors.days}
        editable={!saving}
        keyboardType="number-pad"
        maxLength={2}
      />
      {plan.ok ? (
        <View style={styles.preview} testID="plan-preview">
          <AppText variant="subtitle">
            {t('revision.preview', { count: plan.items.length })}
          </AppText>
          {plan.items.map((item) => (
            <AppText key={item.scheduled_for}>
              {formatDate(item.scheduled_for)}:{' '}
              {item.page_from === item.page_to
                ? t('progress.page', { page: item.page_from ?? 0 })
                : t('progress.pages', { from: item.page_from ?? 0, to: item.page_to ?? 0 })}
            </AppText>
          ))}
        </View>
      ) : null}
      {formError ? (
        <AppText color="danger" role="alert">
          {formError}
        </AppText>
      ) : null}
      <Button
        title={
          plan.ok
            ? t('revision.scheduleCount', { count: plan.items.length })
            : t('revision.schedule')
        }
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

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  preview: { gap: spacing.xs },
});
