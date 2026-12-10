import { StyleSheet, View } from 'react-native';

import { AppText, Card, ListRow, StatusChip } from '@/components/ui';
import { useSurahs } from '@/features/progress/api';
import { formatPortion, stars } from '@/features/progress/format';
import { Remarks } from '@/features/progress/ProgressCard';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate, todayIso } from '@/utils/dates';

import { revisionState, STATE_TONE, stateLabel } from './status';
import type { Revision } from './types';

/** "Moved to 12 Mar" / "Moved from 10 Mar", when it was rescheduled. */
export function movedText(item: Pick<Revision, 'rescheduled_from' | 'rescheduled_to'>): string {
  return [
    item.rescheduled_to
      ? t('revision.movedTo', { date: formatDate(item.rescheduled_to.scheduled_for) })
      : '',
    item.rescheduled_from
      ? t('revision.movedFrom', { date: formatDate(item.rescheduled_from.scheduled_for) })
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function Rating({ value }: { value: number | null }) {
  return value ? (
    <AppText accessibilityLabel={t('lesson.ratingLabel', { rating: value })} color="warning">
      {stars(value)}
    </AppText>
  ) : null;
}

/** One revision, everything visible at once (parents and students). */
export function RevisionCard({ item, showDate = true }: { item: Revision; showDate?: boolean }) {
  const { data: surahs } = useSurahs();
  const today = todayIso();
  const moved = movedText(item);
  return (
    <Card>
      <View style={styles.body} testID={`revision-${item.id}`}>
        <AppText variant="subtitle">{formatPortion(item, surahs)}</AppText>
        <AppText variant="caption" color="textMuted">
          {[showDate ? formatDate(item.scheduled_for) : '', item.subject?.name]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        <View style={styles.row}>
          <StatusChip
            label={stateLabel(item, today)}
            tone={STATE_TONE[revisionState(item, today)]}
          />
          <Rating value={item.quality_rating} />
        </View>
        {moved ? <AppText color="textMuted">{moved}</AppText> : null}
        {item.remarks ? <Remarks text={item.remarks} /> : null}
      </View>
    </Card>
  );
}

/** A compact, tappable row (the Muallim's lists). */
export function RevisionRow({
  item,
  prefix,
  onPress,
}: {
  item: Revision;
  prefix?: string;
  onPress: () => void;
}) {
  const { data: surahs } = useSurahs();
  const today = todayIso();
  return (
    <ListRow
      icon="revision"
      testID={`revision-${item.id}`}
      title={[prefix, formatPortion(item, surahs)].filter(Boolean).join(' · ')}
      subtitle={[formatDate(item.scheduled_for), item.subject?.name, movedText(item)]
        .filter(Boolean)
        .join(' · ')}
      accessory={
        <StatusChip label={stateLabel(item, today)} tone={STATE_TONE[revisionState(item, today)]} />
      }
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xs },
  row: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
});
