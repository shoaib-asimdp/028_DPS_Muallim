import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
  TextField,
} from '@/components/ui';
import { History } from '@/features/history/History';
import { useAddCheck, useMistake, useVoidMistake } from '@/features/mistakes/api';
import { validateCheck, type CheckErrors, type CheckValues } from '@/features/mistakes/form';
import { CheckList, statusLabel } from '@/features/mistakes/MistakeCard';
import { mistakeHeading, STATUS_TONE } from '@/features/mistakes/status';
import { RESULTS, type CorrectionResult, type Mistake } from '@/features/mistakes/types';
import { useSurahs } from '@/features/progress/api';
import { formatPortion } from '@/features/progress/format';
import { Remarks } from '@/features/progress/ProgressCard';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate, todayIso } from '@/utils/dates';

const RESULT_CHOICES = RESULTS.map((value) => ({
  value,
  label: t(`correction.result.${value}`),
}));

/** Add a correction check: how it went, when, remarks (MU-031). */
function AddCheck({ item, onDone }: { item: Mistake; onDone: () => void }) {
  const add = useAddCheck(item.student_id, item.id);
  const [values, setValues] = useState<CheckValues>({
    result: '',
    checkedOn: todayIso(),
    remarks: '',
  });
  const [errors, setErrors] = useState<CheckErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof CheckValues>(field: K, value: CheckValues[K]) =>
    setValues((current) => ({ ...current, [field]: value }));

  async function submit() {
    setFormError(null);
    const checked = validateCheck(values, item.noticed_on);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    try {
      await add.mutateAsync(checked.input);
      onDone();
    } catch (error) {
      if (isApiError(error)) {
        setErrors(error.fieldErrors() as CheckErrors);
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
    }
  }

  return (
    <Card>
      <ChoiceChips<CorrectionResult | ''>
        label={t('mistake.field.result')}
        choices={RESULT_CHOICES}
        value={values.result}
        onChange={(value) => set('result', value)}
        disabled={add.isPending}
      />
      {errors.result ? (
        <AppText variant="caption" color="danger" role="alert">
          {errors.result}
        </AppText>
      ) : null}
      <TextField
        label={t('mistake.field.checkedOn')}
        helperText={t('student.dateHelp')}
        value={values.checkedOn}
        onChangeText={(value) => set('checkedOn', value)}
        error={errors.checked_on}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      <TextField
        label={`${t('lesson.remarks')} (${t('common.optional')})`}
        value={values.remarks}
        onChangeText={(value) => set('remarks', value)}
        error={errors.remarks}
        multiline
        maxLength={2000}
      />
      {formError ? (
        <AppText color="danger" role="alert">
          {formError}
        </AppText>
      ) : null}
      <Button
        title={t('mistake.saveCheck')}
        icon="save"
        fullWidth
        loading={add.isPending}
        onPress={() => void submit()}
      />
      <Button
        title={t('common.cancel')}
        variant="ghost"
        fullWidth
        disabled={add.isPending}
        onPress={onDone}
      />
    </Card>
  );
}

/** One mistake (Muallim): details, checks, add a check, edit, void, history. */
export default function MistakeDetail() {
  const { studentId, mistakeId } = useLocalSearchParams<{
    studentId: string;
    mistakeId: string;
  }>();
  const router = useRouter();
  const item = useMistake(studentId, mistakeId);
  const { data: surahs } = useSurahs();
  const voidItem = useVoidMistake(studentId, mistakeId);
  const [checking, setChecking] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (item.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (item.isError) {
    const missing = isApiError(item.error) && item.error.status === 404;
    return (
      <Screen>
        {missing ? (
          <EmptyState title={t('mistake.notFound')} />
        ) : (
          <ErrorState message={item.error.message} onRetry={() => void item.refetch()} />
        )}
      </Screen>
    );
  }

  const data = item.data;
  const where = formatPortion(data, surahs);

  function confirmVoid() {
    if (!reason.trim()) {
      setError(t('lessons.void.reasonRequired'));
      return;
    }
    setError(null);
    voidItem.mutate(reason.trim(), {
      onSuccess: () => setVoiding(false),
      onError: (problem) => setError(isApiError(problem) ? problem.message : t('error.unexpected')),
    });
  }

  return (
    <Screen testID="mistake-detail">
      <Stack.Screen options={{ title: t('mistake.title') }} />
      <Card>
        {data.voided_at ? (
          <StatusChip label={t('lesson.voided')} tone="neutral" />
        ) : (
          <StatusChip label={statusLabel(data)} tone={STATUS_TONE[data.status]} />
        )}
        <AppText variant="title">{mistakeHeading(data)}</AppText>
        <Remarks text={data.description} />
        <AppText color="textMuted">
          {[
            where,
            data.subject?.name,
            t('mistake.noticedOn', { date: formatDate(data.noticed_on) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        {data.void_reason ? <AppText>{data.void_reason}</AppText> : null}
      </Card>
      {error ? (
        <AppText color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
      {!data.voided_at && !voiding && !checking ? (
        <>
          <Button
            title={t('mistake.addCheck')}
            icon="add"
            fullWidth
            onPress={() => setChecking(true)}
          />
          <Button
            title={t('common.edit')}
            icon="edit"
            variant="secondary"
            fullWidth
            onPress={() => router.push(`/muallim/students/${studentId}/mistakes/${mistakeId}/edit`)}
          />
          <Button
            title={t('mistake.void')}
            variant="danger"
            fullWidth
            onPress={() => setVoiding(true)}
          />
        </>
      ) : null}
      {checking ? <AddCheck item={data} onDone={() => setChecking(false)} /> : null}
      {voiding ? (
        <Card>
          <AppText>{t('mistake.void.help')}</AppText>
          <TextField
            label={t('lessons.void.reason')}
            value={reason}
            onChangeText={setReason}
            maxLength={300}
          />
          <Button
            title={t('mistake.void.confirm')}
            variant="danger"
            fullWidth
            loading={voidItem.isPending}
            onPress={confirmVoid}
          />
          <Button
            title={t('common.cancel')}
            variant="ghost"
            fullWidth
            disabled={voidItem.isPending}
            onPress={() => {
              setVoiding(false);
              setError(null);
            }}
          />
        </Card>
      ) : null}
      <View style={styles.section}>
        <AppText variant="subtitle">{t('mistake.checks')}</AppText>
        <CheckList checks={data.corrections ?? []} />
      </View>
      <History entityType="mistake" entityId={mistakeId} />
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
