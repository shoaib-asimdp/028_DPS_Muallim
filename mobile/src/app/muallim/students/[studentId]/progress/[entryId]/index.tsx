import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  ArabicText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
  TextField,
} from '@/components/ui';
import {
  useEntryHistory,
  useProgressEntry,
  useSurahs,
  useVoidProgress,
} from '@/features/progress/api';
import { formatPortion, stars } from '@/features/progress/format';
import { OpenInBook } from '@/features/books/OpenInBook';
import { OpenInQuran } from '@/features/quran/OpenInQuran';
import { Remarks } from '@/features/progress/ProgressCard';
import type { AuditEntry } from '@/features/progress/types';
import { t, tOr } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';
import { useStudent } from '@/features/students/api';
import { lessonMessage } from '@/features/whatsapp/messages';
import { ParentsWhatsApp } from '@/features/whatsapp/WhatsAppButton';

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

function historyLine(row: AuditEntry): string {
  const when = formatDate(row.created_at.slice(0, 10));
  const fields = Object.keys(row.changes?.after ?? {});
  const what =
    row.action === 'update' && fields.length
      ? t('history.changed', { fields: fields.map((f) => tOr(`history.field.${f}`, f)).join(', ') })
      : tOr(`history.action.${row.action}`, row.action);
  return `${when} · ${what}${row.actor_name ? ` · ${row.actor_name}` : ''}`;
}

/** One lesson entry (Muallim): details, edit, void with a reason, history (MU-022). */
export default function LessonEntry() {
  const { studentId, entryId } = useLocalSearchParams<{ studentId: string; entryId: string }>();
  const router = useRouter();
  const entry = useProgressEntry(studentId, entryId);
  const history = useEntryHistory(entryId);
  const student = useStudent(studentId);
  const { data: surahs } = useSurahs();
  const voidEntry = useVoidProgress(studentId, entryId);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (entry.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (entry.isError) {
    const missing = isApiError(entry.error) && entry.error.status === 404;
    return (
      <Screen>
        {missing ? (
          <EmptyState title={t('lessons.notFound')} />
        ) : (
          <ErrorState message={entry.error.message} onRetry={() => void entry.refetch()} />
        )}
      </Screen>
    );
  }

  const data = entry.data;
  const surah = (id: number | null) => surahs?.find((s) => s.id === id);
  const arabicNames = [
    surah(data.surah_from),
    data.surah_to !== data.surah_from ? surah(data.surah_to) : undefined,
  ]
    .filter(Boolean)
    .map((s) => s!.name_ar)
    .join(' – ');

  function confirmVoid() {
    if (!reason.trim()) {
      setError(t('lessons.void.reasonRequired'));
      return;
    }
    setError(null);
    voidEntry.mutate(reason.trim(), {
      onSuccess: () => setVoiding(false),
      onError: (problem) => setError(isApiError(problem) ? problem.message : t('error.unexpected')),
    });
  }

  return (
    <Screen testID="lesson-entry">
      <Stack.Screen options={{ title: t(`lesson.type.${data.lesson_type}`) }} />
      <Card>
        {data.voided_at ? <StatusChip label={t('lesson.voided')} tone="neutral" /> : null}
        <AppText variant="title">{formatPortion(data, surahs)}</AppText>
        <OpenInQuran portion={data} />
        <OpenInBook entry={data} />
        {arabicNames ? <ArabicText size="subtitle">{arabicNames}</ArabicText> : null}
        <Field label={t('lesson.subject')}>
          <AppText>{data.subject.name}</AppText>
        </Field>
        <Field label={t('lesson.date')}>
          <AppText>{formatDate(data.entry_date)}</AppText>
        </Field>
        <Field label={t('lesson.outcome')}>
          <AppText>{t(`lesson.outcome.${data.outcome}`)}</AppText>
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
        {data.remarks ? (
          <Field label={t('lesson.remarks')}>
            <Remarks text={data.remarks} />
          </Field>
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
      {!data.voided_at && !voiding && student.data ? (
        <ParentsWhatsApp
          studentId={studentId}
          title={(name) => t('whatsapp.sendLesson', { name })}
          message={lessonMessage(student.data.full_name, {
            portion: formatPortion(data, surahs),
            date: formatDate(data.entry_date),
            outcome: t(`lesson.outcome.${data.outcome}`),
            rating: data.quality_rating ? stars(data.quality_rating) : undefined,
          })}
        />
      ) : null}
      {!data.voided_at && !voiding ? (
        <>
          <Button
            title={t('common.edit')}
            variant="secondary"
            fullWidth
            onPress={() => router.push(`/muallim/students/${studentId}/progress/${entryId}/edit`)}
          />
          <Button
            title={t('mistake.fromThisLesson')}
            variant="secondary"
            fullWidth
            onPress={() =>
              router.push(`/muallim/students/${studentId}/mistakes/new?entryId=${entryId}`)
            }
          />
          <Button
            title={t('lessons.void')}
            variant="danger"
            fullWidth
            onPress={() => setVoiding(true)}
          />
        </>
      ) : null}
      {voiding ? (
        <Card>
          <AppText>{t('lessons.void.help')}</AppText>
          <TextField
            label={t('lessons.void.reason')}
            value={reason}
            onChangeText={setReason}
            maxLength={300}
          />
          <Button
            title={t('lessons.void.confirm')}
            variant="danger"
            fullWidth
            loading={voidEntry.isPending}
            onPress={confirmVoid}
          />
          <Button
            title={t('common.cancel')}
            variant="ghost"
            fullWidth
            disabled={voidEntry.isPending}
            onPress={() => {
              setVoiding(false);
              setError(null);
            }}
          />
        </Card>
      ) : null}
      <AppText variant="subtitle">{t('history.title')}</AppText>
      {history.isPending ? <LoadingState /> : null}
      {history.data?.map((row) => (
        <AppText key={row.id} variant="bodySmall" color="textMuted">
          {historyLine(row)}
        </AppText>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ field: { gap: spacing.xs } });
