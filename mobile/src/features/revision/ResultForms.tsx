import { useState } from 'react';

import { isApiError } from '@/api';
import { AppText, Button, Card, ChoiceChips, TextField, type Choice } from '@/components/ui';
import { t } from '@/i18n';
import { todayIso } from '@/utils/dates';

import { useRescheduleRevision, useUpdateRevision } from './api';
import {
  firstRescheduleDay,
  resultValuesFrom,
  validateReschedule,
  validateResult,
  type RescheduleErrors,
  type RescheduleValues,
  type ResultErrors,
  type ResultValues,
} from './form';
import { RESULTS, type Revision, type RevisionResult } from './types';

const RESULT_CHOICES = RESULTS.map((value) => ({ value, label: t(`revision.result.${value}`) }));
const RATING_CHOICES: Choice<ResultValues['rating']>[] = [
  { value: '', label: t('lesson.noRating') },
  ...(['1', '2', '3', '4', '5'] as const).map((value) => ({ value, label: value })),
];

function Problem({ text }: { text?: string | null }) {
  return text ? (
    <AppText variant="caption" color="danger" role="alert">
      {text}
    </AppText>
  ) : null;
}

/** Record or correct how a revision went (MU-033). */
export function ResultForm({ item, onDone }: { item: Revision; onDone: () => void }) {
  const today = todayIso();
  const update = useUpdateRevision(item.student_id, item.id);
  const [values, setValues] = useState(() => resultValuesFrom(item, today));
  const [errors, setErrors] = useState<ResultErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof ResultValues>(field: K, value: ResultValues[K]) =>
    setValues((current) => ({ ...current, [field]: value }));

  async function submit() {
    setFormError(null);
    const checked = validateResult(values, item.scheduled_for, today);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    try {
      await update.mutateAsync(checked.input);
      onDone();
    } catch (error) {
      if (isApiError(error)) {
        setErrors(error.fieldErrors() as ResultErrors);
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
    }
  }

  return (
    <Card>
      <ChoiceChips<RevisionResult | ''>
        label={t('revision.field.result')}
        choices={RESULT_CHOICES}
        value={values.status}
        onChange={(value) => set('status', value)}
        disabled={update.isPending}
      />
      <Problem text={errors.status} />
      {values.status === 'done' ? (
        <>
          <TextField
            label={t('revision.field.doneOn')}
            helperText={t('student.dateHelp')}
            value={values.completedOn}
            onChangeText={(value) => set('completedOn', value)}
            error={errors.completed_on}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
          <ChoiceChips
            label={t('lesson.rating')}
            choices={RATING_CHOICES}
            value={values.rating}
            onChange={(value) => set('rating', value)}
            disabled={update.isPending}
          />
          <Problem text={errors.quality_rating} />
        </>
      ) : null}
      <TextField
        label={`${t('lesson.remarks')} (${t('common.optional')})`}
        helperText={t('lesson.remarksHelp')}
        value={values.remarks}
        onChangeText={(value) => set('remarks', value)}
        error={errors.remarks}
        multiline
        maxLength={2000}
      />
      <Problem text={formError} />
      <Button
        title={t('revision.saveResult')}
        icon="save"
        fullWidth
        loading={update.isPending}
        onPress={() => void submit()}
      />
      <Button
        title={t('common.cancel')}
        variant="ghost"
        fullWidth
        disabled={update.isPending}
        onPress={onDone}
      />
    </Card>
  );
}

/** Move a revision to a later day; the original keeps its record. */
export function RescheduleForm({
  item,
  onDone,
  onMoved,
}: {
  item: Revision;
  onDone: () => void;
  onMoved: (later: Revision) => void;
}) {
  const today = todayIso();
  const reschedule = useRescheduleRevision(item.student_id, item.id);
  const [values, setValues] = useState<RescheduleValues>({
    scheduledFor: firstRescheduleDay(item.scheduled_for, today),
    remarks: '',
  });
  const [errors, setErrors] = useState<RescheduleErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function submit() {
    setFormError(null);
    const checked = validateReschedule(values, item.scheduled_for, today);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    try {
      onMoved(await reschedule.mutateAsync(checked.input));
    } catch (error) {
      if (isApiError(error)) {
        setErrors(error.fieldErrors() as RescheduleErrors);
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
    }
  }

  const willBe =
    item.status === 'pending'
      ? t(item.scheduled_for <= today ? 'revision.willBeMissed' : 'revision.willBeCancelled')
      : null;
  return (
    <Card>
      {willBe ? <AppText color="textMuted">{willBe}</AppText> : null}
      <TextField
        label={t('revision.field.newDay')}
        helperText={t('student.dateHelp')}
        value={values.scheduledFor}
        onChangeText={(value) => setValues((current) => ({ ...current, scheduledFor: value }))}
        error={errors.scheduled_for}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      <TextField
        label={`${t('lesson.remarks')} (${t('common.optional')})`}
        value={values.remarks}
        onChangeText={(value) => setValues((current) => ({ ...current, remarks: value }))}
        error={errors.remarks}
        multiline
        maxLength={2000}
      />
      <Problem text={formError} />
      <Button
        title={t('revision.reschedule')}
        icon="clock"
        fullWidth
        loading={reschedule.isPending}
        onPress={() => void submit()}
      />
      <Button
        title={t('common.cancel')}
        variant="ghost"
        fullWidth
        disabled={reschedule.isPending}
        onPress={onDone}
      />
    </Card>
  );
}
