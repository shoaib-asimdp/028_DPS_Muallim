import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, ErrorState, LoadingState } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { useStudentReport } from './api';
import { PeriodChips } from './PeriodChips';
import { periodRange, type PeriodKey } from './period';
import { studentReportHtml } from './pdf';
import { reportSections } from './sections';
import { SharePdfButton } from './SharePdfButton';
import type { StudentReport } from './types';

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText color="textMuted">{label}</AppText>
      <AppText variant="label">{String(value)}</AppText>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <AppText variant="subtitle">{title}</AppText>
      {children}
    </Card>
  );
}

function Figures({ report }: { report: StudentReport }) {
  return (
    <>
      {reportSections(report).map((section) => (
        <Section key={section.title} title={section.title}>
          {section.rows.map(([label, value]) => (
            <Figure key={label} label={label} value={value} />
          ))}
        </Section>
      ))}
      <AppText color="textMuted">{t('report.howCounted')}</AppText>
      <SharePdfButton
        html={studentReportHtml(report)}
        title={`${report.full_name}: ${t('report.title')}`}
      />
    </>
  );
}

/** A student's report for a chosen period (MU-044); the same for every reader. */
export function StudentReportView({ studentId }: { studentId: string | undefined }) {
  const [key, setKey] = useState<PeriodKey>('thisMonth');
  const period = periodRange(key);
  const { data, isLoading, isError, refetch } = useStudentReport(studentId, period);
  return (
    <>
      <PeriodChips value={key} period={period} onChange={setKey} />
      {isLoading ? <LoadingState /> : null}
      {isError && !data ? <ErrorState onRetry={() => void refetch()} /> : null}
      {data ? <Figures report={data} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  figure: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
});
