import { getLanguage, isRtlLanguage, t } from '@/i18n';
import { formatDate, todayIso } from '@/utils/dates';

import { attentionReasons, percentText, periodText } from './period';
import { reportSections } from './sections';
import type { ClassReport, StudentReport } from './types';

/** Escape text for HTML: names, subjects and remarks come from people. */
export function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );
}

const STYLE = `
  body { font-family: -apple-system, Roboto, "Noto Sans", "Noto Naskh Arabic", sans-serif;
         color: #1f2937; margin: 0; font-size: 12pt; }
  h1 { font-size: 20pt; margin: 0 0 4pt; color: #0f766e; }
  h2 { font-size: 13pt; margin: 16pt 0 6pt; color: #0f766e; }
  .meta { color: #6b7280; margin: 0 0 2pt; }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 4pt 6pt; border-bottom: 1px solid #e5e7eb; text-align: start; }
  th { font-size: 10pt; color: #6b7280; }
  td.value { text-align: end; font-weight: 600; white-space: nowrap; }
  section { page-break-inside: avoid; }
  .note { color: #6b7280; font-size: 10pt; margin-top: 16pt; }
  .flag { color: #b45309; }
`;

function page(title: string, lines: string[], body: string, today: string): string {
  const meta = [...lines, t('report.pdf.made', { date: formatDate(today) })]
    .map((line) => `<p class="meta">${escapeHtml(line)}</p>`)
    .join('');
  const lang = getLanguage();
  const dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  return `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><style>${STYLE}</style></head>
<body><h1 dir="auto">${escapeHtml(title)}</h1>${meta}${body}</body></html>`;
}

/** A student's report as a printable page (MU-066): the same figures as on screen. */
export function studentReportHtml(report: StudentReport, today: string = todayIso()): string {
  const period = { from: report.date_from, to: report.date_to };
  const sections = reportSections(report)
    .map(
      (section) =>
        `<section><h2>${escapeHtml(section.title)}</h2><table>${section.rows
          .map(
            ([label, value]) =>
              `<tr><td dir="auto">${escapeHtml(label)}</td><td class="value">${escapeHtml(value)}</td></tr>`,
          )
          .join('')}</table></section>`,
    )
    .join('');
  return page(
    report.full_name,
    [t('report.title'), periodText(period)],
    `${sections}<p class="note">${escapeHtml(t('report.howCounted'))}</p>`,
    today,
  );
}

/** The class report as a printable table (MU-066). */
export function classReportHtml(report: ClassReport, today: string = todayIso()): string {
  const period = { from: report.date_from, to: report.date_to };
  const heads = [
    t('report.pdf.student'),
    t('report.lessons'),
    t('report.averageRating'),
    t('report.attendance'),
    t('report.pdf.homework'),
    t('report.pdf.revision'),
    t('report.pdf.mistakesOpen'),
    t('report.needsAttention'),
  ];
  const rows = report.students
    .map((row) => {
      const cells = [
        row.lessons,
        row.average_rating === null ? '—' : row.average_rating.toFixed(1),
        percentText(row.attendance_rate),
        percentText(row.homework_rate),
        percentText(row.revision_rate),
        row.mistakes_open,
      ];
      return `<tr><td dir="auto">${escapeHtml(row.full_name)}</td>${cells
        .map((cell) => `<td class="value">${escapeHtml(String(cell))}</td>`)
        .join('')}<td class="flag">${escapeHtml(attentionReasons(row).join(', '))}</td></tr>`;
    })
    .join('');
  const table = report.students.length
    ? `<table><tr>${heads.map((head) => `<th>${escapeHtml(head)}</th>`).join('')}</tr>${rows}</table>`
    : `<p>${escapeHtml(t('report.noStudents'))}</p>`;
  return page(
    t('report.classTitle'),
    [periodText(period)],
    `${table}<p class="note">${escapeHtml(t('report.howCounted'))}</p>`,
    today,
  );
}
