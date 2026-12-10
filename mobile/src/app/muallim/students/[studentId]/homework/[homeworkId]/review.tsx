import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  ErrorState,
  LoadingState,
  Screen,
  TextField,
  type Choice,
} from '@/components/ui';
import { useHomework, useUpdateHomework } from '@/features/homework/api';
import {
  reviewFrom,
  validateReview,
  type ReviewErrors,
  type ReviewValues,
} from '@/features/homework/form';
import { REVIEW_STATUSES, type Homework, type ReviewStatus } from '@/features/homework/types';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';
import { todayIso } from '@/utils/dates';

const STATUS_CHOICES = REVIEW_STATUSES.map((value) => ({
  value,
  label: t(`homework.status.${value}`),
}));
const RATING_CHOICES: Choice<ReviewValues['rating']>[] = [
  { value: '', label: t('lesson.noRating') },
  ...(['1', '2', '3', '4', '5'] as const).map((value) => ({ value, label: value })),
];

function ReviewForm({ item, studentId }: { item: Homework; studentId: string }) {
  const leave = useLeave(`/muallim/students/${studentId}/homework/${item.id}`);
  const update = useUpdateHomework(studentId, item.id);
  const [values, setValues] = useState(() => reviewFrom(item, todayIso()));
  const [errors, setErrors] = useState<ReviewErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof ReviewValues>(field: K, value: ReviewValues[K]) =>
    setValues((current) => ({ ...current, [field]: value }));

  async function submit() {
    setFormError(null);
    const checked = validateReview(values, item.assigned_on);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    try {
      await update.mutateAsync(checked.input);
      leave();
    } catch (error) {
      if (isApiError(error)) {
        setErrors(error.fieldErrors() as ReviewErrors);
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
    }
  }

  return (
    <Card>
      <AppText variant="subtitle">{item.title}</AppText>
      <ChoiceChips<ReviewStatus | ''>
        label={t('homework.field.status')}
        choices={STATUS_CHOICES}
        value={values.status}
        onChange={(value) => set('status', value)}
        disabled={update.isPending}
      />
      {errors.status ? (
        <AppText variant="caption" color="danger" role="alert">
          {errors.status}
        </AppText>
      ) : null}
      <TextField
        label={t('homework.field.reviewedOn')}
        helperText={t('student.dateHelp')}
        value={values.reviewedOn}
        onChangeText={(value) => set('reviewedOn', value)}
        error={errors.reviewed_on}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      {values.status !== 'excused' ? (
        <ChoiceChips
          label={t('lesson.rating')}
          choices={RATING_CHOICES}
          value={values.rating}
          onChange={(value) => set('rating', value)}
          disabled={update.isPending}
        />
      ) : null}
      {errors.quality_rating ? (
        <AppText variant="caption" color="danger" role="alert">
          {errors.quality_rating}
        </AppText>
      ) : null}
      <TextField
        label={`${t('lesson.remarks')} (${t('common.optional')})`}
        value={values.remarks}
        onChangeText={(value) => set('remarks', value)}
        error={errors.review_remarks}
        multiline
        maxLength={2000}
      />
      {formError ? (
        <AppText color="danger" role="alert">
          {formError}
        </AppText>
      ) : null}
      <Button
        title={t('homework.saveReview')}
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
        onPress={() => leave()}
      />
    </Card>
  );
}

/** Review homework: how it went, when, rating and remarks (MU-029). */
export default function ReviewHomework() {
  const { studentId, homeworkId } = useLocalSearchParams<{
    studentId: string;
    homeworkId: string;
  }>();
  const item = useHomework(studentId, homeworkId);
  return (
    <Screen testID="review-homework">
      <Stack.Screen options={{ title: t('homework.review') }} />
      {item.isPending ? <LoadingState /> : null}
      {item.isError ? (
        <ErrorState message={item.error.message} onRetry={() => void item.refetch()} />
      ) : null}
      {item.data ? <ReviewForm item={item.data} studentId={studentId} /> : null}
    </Screen>
  );
}
