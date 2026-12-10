import { t } from '@/i18n';

import { percentText, ratingText } from './period';
import type { StudentReport } from './types';

export type ReportSection = { title: string; rows: [label: string, value: string][] };

const countRating = (count: number, rating: number | null) =>
  t('report.countRating', { count, rating: ratingText(rating) });

/** A student report's figures, in order: the same list for the screen and the PDF. */
export function reportSections(report: StudentReport): ReportSection[] {
  const { lessons, homework, mistakes, attendance, revision } = report;
  return [
    {
      title: t('report.lessons'),
      rows: [
        [t('report.total'), String(lessons.total)],
        [t('report.averageRating'), ratingText(lessons.average_rating)],
        [t('lesson.outcome.completed'), String(lessons.completed)],
        [t('lesson.outcome.partial'), String(lessons.partial)],
        [t('lesson.outcome.repeat'), String(lessons.repeat)],
        ...lessons.by_type.map((group): [string, string] => [
          t(`lesson.type.${group.lesson_type}`),
          countRating(group.count, group.average_rating),
        ]),
        ...(lessons.by_subject.length > 1
          ? lessons.by_subject.map((group): [string, string] => [
              group.subject.name,
              countRating(group.count, group.average_rating),
            ])
          : []),
      ],
    },
    {
      title: t('report.homework'),
      rows: [
        [t('report.completionRate'), percentText(homework.completion_rate)],
        [t('homework.status.completed'), String(homework.completed)],
        [t('homework.status.incomplete'), String(homework.incomplete)],
        [t('homework.status.excused'), String(homework.excused)],
        [t('report.notReviewed'), String(homework.assigned)],
      ],
    },
    {
      title: t('report.mistakes'),
      rows: [
        [t('report.noticed'), String(mistakes.noticed)],
        [t('report.major'), String(mistakes.noticed_major)],
        [t('report.corrected'), String(mistakes.corrected)],
        [t('report.stillOpen'), String(mistakes.still_open)],
      ],
    },
    {
      title: t('report.attendance'),
      rows: [
        [t('report.attendanceRate'), percentText(attendance.rate)],
        [t('attendance.status.present'), String(attendance.present)],
        [t('attendance.status.late'), String(attendance.late)],
        [t('attendance.status.absent'), String(attendance.absent)],
        [t('attendance.status.excused'), String(attendance.excused)],
      ],
    },
    {
      title: t('report.revision'),
      rows: [
        [t('report.completionRate'), percentText(revision.completion_rate)],
        [t('revision.state.done'), String(revision.done)],
        [t('revision.state.missed'), String(revision.missed)],
        [t('report.moved'), String(revision.moved)],
        [t('revision.state.cancelled'), String(revision.cancelled)],
        [t('report.pending'), String(revision.pending)],
      ],
    },
  ];
}
