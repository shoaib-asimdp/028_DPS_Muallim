import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, LoadingState, StatusChip } from '@/components/ui';
import { useSurahs } from '@/features/progress/api';
import { formatPortion } from '@/features/progress/format';
import { Remarks } from '@/features/progress/ProgressCard';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

import { useMistake } from './api';
import { mistakeHeading, RESULT_TONE, STATUS_TONE } from './status';
import type { Correction, Mistake } from './types';

export function statusLabel(item: Mistake): string {
  return item.status === 'corrected' && item.corrected_on
    ? t('mistake.correctedOn', { date: formatDate(item.corrected_on) })
    : t(`mistake.status.${item.status}`);
}

/** The correction checks, newest first. */
export function CheckList({ checks }: { checks: Correction[] }) {
  if (!checks.length) {
    return <AppText color="textMuted">{t('mistake.noChecks')}</AppText>;
  }
  return (
    <View style={styles.checks}>
      {checks.map((check) => (
        <View key={check.id} style={styles.check} testID={`check-${check.id}`}>
          <View style={styles.row}>
            <AppText variant="caption" color="textMuted">
              {formatDate(check.checked_on)}
            </AppText>
            <StatusChip
              label={t(`correction.result.${check.result}`)}
              tone={RESULT_TONE[check.result]}
            />
          </View>
          {check.remarks ? <Remarks text={check.remarks} /> : null}
        </View>
      ))}
    </View>
  );
}

function Checks({ item }: { item: Mistake }) {
  const detail = useMistake(item.student_id, item.id);
  if (detail.isPending) {
    return <LoadingState />;
  }
  return <CheckList checks={detail.data?.corrections ?? []} />;
}

/** One mistake, with its checks on request (parents and students). */
export function MistakeCard({ item }: { item: Mistake }) {
  const { data: surahs } = useSurahs();
  const [open, setOpen] = useState(false);
  const where = formatPortion(item, surahs);
  return (
    <Card>
      <View style={styles.body} testID={`mistake-${item.id}`}>
        <AppText variant="subtitle">{mistakeHeading(item)}</AppText>
        <AppText variant="caption" color="textMuted">
          {[
            where,
            item.subject?.name,
            t('mistake.noticedOn', { date: formatDate(item.noticed_on) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        <StatusChip label={statusLabel(item)} tone={STATUS_TONE[item.status]} />
        <Remarks text={item.description} />
        <Button
          title={open ? t('mistake.hideChecks') : t('mistake.showChecks')}
          variant="ghost"
          onPress={() => setOpen((value) => !value)}
        />
        {open ? <Checks item={item} /> : null}
      </View>
    </Card>
  );
}

/** A compact, tappable row (the Muallim's lists). */
export function MistakeRow({ item, onPress }: { item: Mistake; onPress: () => void }) {
  const { data: surahs } = useSurahs();
  return (
    <ListRow
      icon="mistakes"
      testID={`mistake-${item.id}`}
      title={mistakeHeading(item)}
      subtitle={[formatPortion(item, surahs), formatDate(item.noticed_on), item.description]
        .filter(Boolean)
        .join(' · ')}
      accessory={
        item.voided_at ? (
          <StatusChip label={t('lesson.voided')} tone="neutral" />
        ) : (
          <StatusChip label={t(`mistake.status.${item.status}`)} tone={STATUS_TONE[item.status]} />
        )
      }
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xs },
  checks: { gap: spacing.sm },
  check: { gap: spacing.xs },
  row: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
});
