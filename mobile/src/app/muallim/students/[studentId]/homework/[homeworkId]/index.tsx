import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
  TextField,
} from '@/components/ui';
import { History } from '@/features/history/History';
import { useHomework, useVoidHomework } from '@/features/homework/api';
import { dueText, dueTone } from '@/features/homework/due';
import { stars } from '@/features/progress/format';
import { Remarks } from '@/features/progress/ProgressCard';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate, todayIso } from '@/utils/dates';
import { seenDay } from '@/features/homework/HomeworkCard';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      {children}
    </View>
  );
}

/** One piece of homework (Muallim): details, review, edit, void, history (MU-028, MU-029). */
export default function HomeworkItem() {
  const { studentId, homeworkId } = useLocalSearchParams<{
    studentId: string;
    homeworkId: string;
  }>();
  const router = useRouter();
  const item = useHomework(studentId, homeworkId);
  const voidItem = useVoidHomework(studentId, homeworkId);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const base = `/muallim/students/${studentId}/homework/${homeworkId}` as const;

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
          <EmptyState title={t('homework.notFound')} />
        ) : (
          <ErrorState message={item.error.message} onRetry={() => void item.refetch()} />
        )}
      </Screen>
    );
  }

  const data = item.data;
  const today = todayIso();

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
    <Screen testID="homework-item">
      <Stack.Screen options={{ title: t('homework.title') }} />
      <Card>
        {data.voided_at ? (
          <StatusChip label={t('lesson.voided')} tone="neutral" />
        ) : (
          <StatusChip label={dueText(data, today)} tone={dueTone(data, today)} />
        )}
        <AppText variant="title">{data.title}</AppText>
        {data.instructions ? <Remarks text={data.instructions} /> : null}
        <Field label={t('lesson.subject')}>
          <AppText>{data.subject?.name ?? t('homework.noSubject')}</AppText>
        </Field>
        <Field label={t('homework.field.assignedOn')}>
          <AppText>{formatDate(data.assigned_on)}</AppText>
        </Field>
        <Field label={t('homework.field.dueOn')}>
          <AppText>{formatDate(data.due_on)}</AppText>
        </Field>
        <Field label={t('homework.field.seen')}>
          <AppText>
            {data.seen_at
              ? t('homework.seenBy', {
                  name: data.seen_by_name ?? t('homework.formerParent'),
                  date: seenDay(data.seen_at),
                })
              : t('homework.notSeen')}
          </AppText>
        </Field>
        {data.status !== 'assigned' ? (
          <>
            <Field label={t('homework.field.status')}>
              <AppText>{t(`homework.status.${data.status}`)}</AppText>
            </Field>
            <Field label={t('homework.field.reviewedOn')}>
              <AppText>{formatDate(data.reviewed_on ?? '')}</AppText>
            </Field>
            {data.quality_rating ? (
              <Field label={t('lesson.rating')}>
                <AppText
                  color="warning"
                  accessibilityLabel={t('lesson.ratingLabel', { rating: data.quality_rating })}
                >
                  {stars(data.quality_rating)}
                </AppText>
              </Field>
            ) : null}
            {data.review_remarks ? (
              <Field label={t('lesson.remarks')}>
                <Remarks text={data.review_remarks} />
              </Field>
            ) : null}
          </>
        ) : null}
        {data.void_reason ? (
          <Field label={t('lessons.void.reason')}>
            <AppText>{data.void_reason}</AppText>
          </Field>
        ) : null}
      </Card>
      {error ? (
        <AppText color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
      {!data.voided_at && !voiding ? (
        <>
          <Button
            title={data.status === 'assigned' ? t('homework.review') : t('homework.changeReview')}
            fullWidth
            onPress={() => router.push(`${base}/review`)}
          />
          <Button
            title={t('common.edit')}
            icon="edit"
            variant="secondary"
            fullWidth
            onPress={() => router.push(`${base}/edit`)}
          />
          <Button
            title={t('homework.void')}
            variant="danger"
            fullWidth
            onPress={() => setVoiding(true)}
          />
        </>
      ) : null}
      {voiding ? (
        <Card>
          <AppText>{t('homework.void.help')}</AppText>
          <TextField
            label={t('lessons.void.reason')}
            value={reason}
            onChangeText={setReason}
            maxLength={300}
          />
          <Button
            title={t('homework.void.confirm')}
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
      <History entityType="homework" entityId={homeworkId} />
    </Screen>
  );
}

const styles = StyleSheet.create({ field: { gap: spacing.xs } });
