import { useRouter } from 'expo-router';
import { useState } from 'react';

import {
  AppText,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  StatusChip,
} from '@/components/ui';
import { t } from '@/i18n';

import { useClassReport } from './api';
import { classReportHtml } from './pdf';
import { PeriodChips } from './PeriodChips';
import { SharePdfButton } from './SharePdfButton';
import { attentionReasons, periodRange, rowSummary, type PeriodKey } from './period';

/** The class for a period, one row per student; who needs attention is said in words (MU-045). */
export function ClassReportView() {
  const router = useRouter();
  const [key, setKey] = useState<PeriodKey>('thisMonth');
  const period = periodRange(key);
  const { data, isLoading, isError, refetch } = useClassReport(period);
  const rows = data?.students ?? [];
  const needing = rows.filter((row) => attentionReasons(row).length > 0).length;
  return (
    <>
      <PeriodChips value={key} period={period} onChange={setKey} />
      {isLoading ? <LoadingState /> : null}
      {isError && !data ? <ErrorState onRetry={() => void refetch()} /> : null}
      {data && rows.length === 0 ? (
        <EmptyState title={t('report.noStudents')} message={t('report.noStudentsHelp')} />
      ) : null}
      {data && rows.length ? (
        <SharePdfButton html={classReportHtml(data)} title={t('report.classTitle')} />
      ) : null}
      {rows.length ? (
        <AppText color="textMuted">
          {needing ? t('report.needingCount', { count: needing }) : t('report.allFine')}
        </AppText>
      ) : null}
      {rows.map((row) => {
        const reasons = attentionReasons(row);
        return (
          <ListRow
            icon="profile"
            key={row.student_id}
            testID={`class-row-${row.student_id}`}
            title={row.full_name}
            subtitle={[rowSummary(row), ...reasons].join(' · ')}
            accessory={
              reasons.length ? (
                <StatusChip label={t('report.needsAttention')} tone="warning" />
              ) : null
            }
            onPress={() =>
              router.push({
                pathname: '/muallim/students/[studentId]/report',
                params: { studentId: row.student_id },
              })
            }
          />
        );
      })}
    </>
  );
}
