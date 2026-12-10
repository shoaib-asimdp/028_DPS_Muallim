import { AppText, ChoiceChips } from '@/components/ui';
import { t } from '@/i18n';

import { PERIODS, periodText, type Period, type PeriodKey } from './period';

/** This month, last month or the last three months, with the dates spelled out. */
export function PeriodChips({
  value,
  period,
  onChange,
}: {
  value: PeriodKey;
  period: Period;
  onChange: (key: PeriodKey) => void;
}) {
  return (
    <>
      <ChoiceChips
        label={t('report.period')}
        choices={PERIODS.map((key) => ({ value: key, label: t(`report.periods.${key}`) }))}
        value={value}
        onChange={onChange}
      />
      <AppText color="textMuted" testID="report-dates">
        {periodText(period)}
      </AppText>
    </>
  );
}
