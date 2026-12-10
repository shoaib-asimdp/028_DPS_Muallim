import { StyleSheet, View } from 'react-native';

import { AppText, ArabicText, Card, ListRow, StatusChip } from '@/components/ui';
import { OpenInBook } from '@/features/books/OpenInBook';
import { OpenInQuran } from '@/features/quran/OpenInQuran';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

import { useSurahs } from './api';
import { formatPortion, stars } from './format';
import type { ProgressEntry } from './types';

/** Remarks may be English, Arabic or both: Arabic goes through ArabicText. */
export function Remarks({ text }: { text: string }) {
  return <ArabicText color="textMuted">{text}</ArabicText>;
}

function heading(entry: ProgressEntry): string {
  return `${formatDate(entry.entry_date)} · ${t(`lesson.type.${entry.lesson_type}`)} · ${entry.subject.name}`;
}

/** One lesson, everything visible at once (parents and students). */
export function ProgressCard({ entry }: { entry: ProgressEntry }) {
  const { data: surahs } = useSurahs();
  return (
    <Card>
      <View style={styles.body} testID={`progress-${entry.id}`}>
        <AppText variant="caption" color="textMuted">
          {heading(entry)}
        </AppText>
        <AppText variant="subtitle">{formatPortion(entry, surahs)}</AppText>
        <View style={styles.row}>
          <StatusChip
            label={t(`lesson.outcome.${entry.outcome}`)}
            tone={entry.outcome === 'completed' ? 'success' : 'warning'}
          />
          {entry.quality_rating ? (
            <AppText
              accessibilityLabel={t('lesson.ratingLabel', { rating: entry.quality_rating })}
              color="warning"
            >
              {stars(entry.quality_rating)}
            </AppText>
          ) : null}
        </View>
        {entry.remarks ? <Remarks text={entry.remarks} /> : null}
        <OpenInQuran portion={entry} />
        <OpenInBook entry={entry} />
      </View>
    </Card>
  );
}

/** A compact, tappable row (the Muallim's lists). */
export function ProgressRow({ entry, onPress }: { entry: ProgressEntry; onPress: () => void }) {
  const { data: surahs } = useSurahs();
  return (
    <ListRow
      icon={entry.book ? 'books' : 'lessons'}
      testID={`progress-${entry.id}`}
      title={formatPortion(entry, surahs)}
      subtitle={[heading(entry), stars(entry.quality_rating)].filter(Boolean).join(' · ')}
      accessory={
        entry.voided_at ? (
          <StatusChip label={t('lesson.voided')} tone="neutral" />
        ) : (
          <StatusChip
            label={t(`lesson.outcome.${entry.outcome}`)}
            tone={entry.outcome === 'completed' ? 'success' : 'warning'}
          />
        )
      }
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
