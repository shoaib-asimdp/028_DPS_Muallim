import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, ErrorState, LoadingState } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { useStudentReport } from './api';
import { PeriodChips } from './PeriodChips';
import { percentText, periodRange, ratingText, type PeriodKey } from './period';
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
  const { lessons, homework, mistakes, attendance, revision } = report;
  return (
    <>
      <Section title={t('report.lessons')}>
        <Figure label={t('report.total')} value={lessons.total} />
        <Figure label={t('report.averageRating')} value={ratingText(lessons.average_rating)} />
        <Figure label={t('lesson.outcome.completed')} value={lessons.completed} />
        <Figure label={t('lesson.outcome.partial')} value={lessons.partial} />
        <Figure label={t('lesson.outcome.repeat')} value={lessons.repeat} />
        {lessons.by_type.map((group) => (
          <Figure
            key={group.lesson_type}
            label={t(`lesson.type.${group.lesson_type}`)}
            value={t('report.countRating', {
              count: group.count,
              rating: ratingText(group.average_rating),
            })}
          />
        ))}
        {lessons.by_subject.length > 1
          ? lessons.by_subject.map((group) => (
              <Figure
                key={group.subject.id}
                label={group.subject.name}
                value={t('report.countRating', {
                  count: group.count,
                  rating: ratingText(group.average_rating),
                })}
              />
            ))
          : null}
      </Section>
      <Section title={t('report.homework')}>
        <Figure label={t('report.completionRate')} value={percentText(homework.completion_rate)} />
        <Figure label={t('homework.status.completed')} value={homework.completed} />
        <Figure label={t('homework.status.incomplete')} value={homework.incomplete} />
        <Figure label={t('homework.status.excused')} value={homework.excused} />
        <Figure label={t('report.notReviewed')} value={homework.assigned} />
      </Section>
      <Section title={t('report.mistakes')}>
        <Figure label={t('report.noticed')} value={mistakes.noticed} />
        <Figure label={t('report.major')} value={mistakes.noticed_major} />
        <Figure label={t('report.corrected')} value={mistakes.corrected} />
        <Figure label={t('report.stillOpen')} value={mistakes.still_open} />
      </Section>
      <Section title={t('report.attendance')}>
        <Figure label={t('report.attendanceRate')} value={percentText(attendance.rate)} />
        <Figure label={t('attendance.status.present')} value={attendance.present} />
        <Figure label={t('attendance.status.late')} value={attendance.late} />
        <Figure label={t('attendance.status.absent')} value={attendance.absent} />
        <Figure label={t('attendance.status.excused')} value={attendance.excused} />
      </Section>
      <Section title={t('report.revision')}>
        <Figure label={t('report.completionRate')} value={percentText(revision.completion_rate)} />
        <Figure label={t('revision.state.done')} value={revision.done} />
        <Figure label={t('revision.state.missed')} value={revision.missed} />
        <Figure label={t('report.moved')} value={revision.moved} />
        <Figure label={t('revision.state.cancelled')} value={revision.cancelled} />
        <Figure label={t('report.pending')} value={revision.pending} />
      </Section>
      <AppText color="textMuted">{t('report.howCounted')}</AppText>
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
