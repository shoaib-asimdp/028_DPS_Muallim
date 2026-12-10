import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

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
} from '@/components/ui';
import { History } from '@/features/history/History';
import { useSurahs } from '@/features/progress/api';
import { formatPortion } from '@/features/progress/format';
import { Remarks } from '@/features/progress/ProgressCard';
import { useRevision } from '@/features/revision/api';
import { Rating } from '@/features/revision/RevisionCard';
import { RescheduleForm, ResultForm } from '@/features/revision/ResultForms';
import { revisionState, STATE_TONE, stateLabel } from '@/features/revision/status';
import { t } from '@/i18n';
import { formatDate, todayIso } from '@/utils/dates';

type Panel = 'none' | 'result' | 'reschedule';

/** One revision (Muallim): record or correct the result, reschedule, edit, history. */
export default function RevisionDetail() {
  const { studentId, revisionId } = useLocalSearchParams<{
    studentId: string;
    revisionId: string;
  }>();
  const router = useRouter();
  const item = useRevision(studentId, revisionId);
  const { data: surahs } = useSurahs();
  const [panel, setPanel] = useState<Panel>('none');
  const today = todayIso();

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
          <EmptyState title={t('revision.notFound')} />
        ) : (
          <ErrorState message={item.error.message} onRetry={() => void item.refetch()} />
        )}
      </Screen>
    );
  }

  const data = item.data;
  const base = `/muallim/students/${studentId}/revisions` as const;
  const from = data.rescheduled_from;
  const pending = data.status === 'pending';
  const moved = data.rescheduled_to;
  const canReschedule = data.status !== 'done' && !moved;

  return (
    <Screen testID="revision-detail">
      <Stack.Screen options={{ title: t('revision.title') }} />
      <Card>
        <StatusChip label={stateLabel(data, today)} tone={STATE_TONE[revisionState(data, today)]} />
        <AppText variant="title">{formatPortion(data, surahs)}</AppText>
        <AppText color="textMuted">
          {[formatDate(data.scheduled_for), data.subject?.name].filter(Boolean).join(' · ')}
        </AppText>
        <Rating value={data.quality_rating} />
        {data.remarks ? <Remarks text={data.remarks} /> : null}
      </Card>
      {from ? (
        <Button
          title={t('revision.movedFrom', {
            date: formatDate(from.scheduled_for),
          })}
          variant="ghost"
          onPress={() => router.push(`${base}/${from.id}`)}
        />
      ) : null}
      {moved ? (
        <Button
          title={t('revision.movedTo', { date: formatDate(moved.scheduled_for) })}
          variant="ghost"
          onPress={() => router.push(`${base}/${moved.id}`)}
        />
      ) : null}
      {panel === 'none' ? (
        <>
          {!moved ? (
            <Button
              title={pending ? t('revision.recordResult') : t('revision.correctResult')}
              fullWidth
              onPress={() => setPanel('result')}
            />
          ) : null}
          {canReschedule ? (
            <Button
              title={t('revision.reschedule')}
              icon="clock"
              variant="secondary"
              fullWidth
              onPress={() => setPanel('reschedule')}
            />
          ) : null}
          {pending ? (
            <Button
              title={t('common.edit')}
              icon="edit"
              variant="secondary"
              fullWidth
              onPress={() => router.push(`${base}/${revisionId}/edit`)}
            />
          ) : null}
        </>
      ) : null}
      {panel === 'result' ? <ResultForm item={data} onDone={() => setPanel('none')} /> : null}
      {panel === 'reschedule' ? (
        <RescheduleForm
          item={data}
          onDone={() => setPanel('none')}
          onMoved={(later) => {
            setPanel('none');
            router.replace(`${base}/${later.id}`);
          }}
        />
      ) : null}
      <History entityType="revision" entityId={revisionId} />
    </Screen>
  );
}
