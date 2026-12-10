import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { AppText, Button, Card, ListRow, StatusChip } from '@/components/ui';
import { stars } from '@/features/progress/format';
import { Remarks } from '@/features/progress/ProgressCard';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate, todayIso } from '@/utils/dates';

import { useMarkSeen } from './api';
import { dueText, dueTone } from './due';
import type { Homework } from './types';

function subtitle(item: Homework): string {
  return [t('homework.assignedOn', { date: formatDate(item.assigned_on) }), item.subject?.name]
    .filter(Boolean)
    .join(' · ');
}

/** The day a parent marked homework as seen, on this phone's calendar. */
export function seenDay(seenAt: string): string {
  return formatDate(todayIso(new Date(seenAt)));
}

/** A parent's "Mark as seen" (MU-065), or when it was seen. */
function Seen({ item }: { item: Homework }) {
  const { user } = useAuth();
  const markSeen = useMarkSeen(item.student_id);
  if (item.seen_at) {
    return (
      <AppText variant="caption" color="textMuted">
        {t('homework.seenOn', { date: seenDay(item.seen_at) })}
      </AppText>
    );
  }
  if (user?.role !== 'parent' || item.status !== 'assigned') {
    return null;
  }
  return (
    <View style={styles.review}>
      <Button
        title={t('homework.markSeen')}
        icon="done"
        variant="secondary"
        loading={markSeen.isPending}
        accessibilityHint={t('homework.markSeenHint')}
        onPress={() => markSeen.mutate(item.id)}
      />
      {markSeen.isError ? (
        <AppText color="danger" role="alert">
          {markSeen.error.message}
        </AppText>
      ) : null}
    </View>
  );
}

/** One piece of homework with its review, everything visible (parents and students). */
export function HomeworkCard({ item }: { item: Homework }) {
  const today = todayIso();
  return (
    <Card>
      <View style={styles.body} testID={`homework-${item.id}`}>
        <AppText variant="subtitle">{item.title}</AppText>
        <AppText variant="caption" color="textMuted">
          {subtitle(item)}
        </AppText>
        <StatusChip label={dueText(item, today)} tone={dueTone(item, today)} />
        {item.instructions ? <Remarks text={item.instructions} /> : null}
        <Seen item={item} />
        {item.status !== 'assigned' ? (
          <View style={styles.review}>
            <AppText variant="caption" color="textMuted">
              {t('homework.reviewedOn', {
                date: formatDate(item.reviewed_on ?? item.due_on),
              })}
            </AppText>
            {item.quality_rating ? (
              <AppText
                color="warning"
                accessibilityLabel={t('lesson.ratingLabel', { rating: item.quality_rating })}
              >
                {stars(item.quality_rating)}
              </AppText>
            ) : null}
            {item.review_remarks ? <Remarks text={item.review_remarks} /> : null}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

/** A compact, tappable row (the Muallim's lists). */
export function HomeworkRow({
  item,
  onPress,
  prefix,
}: {
  item: Homework;
  onPress: () => void;
  /** e.g. the student's name in class-wide lists. */
  prefix?: string;
}) {
  const today = todayIso();
  return (
    <ListRow
      icon="homework"
      testID={`homework-${item.id}`}
      title={prefix ? `${prefix}: ${item.title}` : item.title}
      subtitle={[
        dueText(item, today),
        t('homework.dueOn', { date: formatDate(item.due_on) }),
        item.subject?.name,
      ]
        .filter((part, index, all) => part && all.indexOf(part) === index)
        .join(' · ')}
      accessory={
        item.voided_at ? (
          <StatusChip label={t('lesson.voided')} tone="neutral" />
        ) : (
          <StatusChip label={dueText(item, today)} tone={dueTone(item, today)} />
        )
      }
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xs },
  review: { gap: spacing.xs },
});
