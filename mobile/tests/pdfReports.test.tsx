/** MU-066: reports shared as PDF, made on the phone. */
import { screen, userEvent } from '@testing-library/react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { classReportHtml, escapeHtml, studentReportHtml } from '@/features/reports/pdf';
import { formatDate } from '@/utils/dates';

import { openSignedIn, user, type Call } from './appHarness';
import { AISHA, classReport, row, studentReport, thisMonth } from './reportFixtures';

jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(() =>
    Promise.resolve({ uri: 'file:///cache/report.pdf', numberOfPages: 1 }),
  ),
  printAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));

const printToFile = jest.mocked(Print.printToFileAsync);
const print = jest.mocked(Print.printAsync);
const canShare = jest.mocked(Sharing.isAvailableAsync);
const share = jest.mocked(Sharing.shareAsync);
const TODAY = '2026-12-10';

beforeEach(() => {
  jest.clearAllMocks();
  canShare.mockResolvedValue(true);
});

/** The visible text of a page, without tags. */
const textOf = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

describe('report pages (MU-066)', () => {
  it('escapes text that people typed', () => {
    expect(escapeHtml(`<b>"Ali" & 'Omar'</b>`)).toBe(
      '&lt;b&gt;&quot;Ali&quot; &amp; &#39;Omar&#39;&lt;/b&gt;',
    );
    const html = studentReportHtml({ ...studentReport, full_name: '<script>x</script>' }, TODAY);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });

  it('has the same figures as the screen, the period and the day it was made', () => {
    const text = textOf(studentReportHtml(studentReport, TODAY));
    expect(text).toContain('Aisha Khan');
    expect(text).toContain(`${formatDate(thisMonth.from)} – ${formatDate(thisMonth.to)}`);
    expect(text).toContain(`Made ${formatDate(TODAY)}`);
    for (const figure of [
      'Lessons recorded 4',
      'Average rating 3.3 / 5',
      'Sabaq 2 · 4.0 / 5',
      'Homework due in this period Completed 67%',
      'Noticed and still open 1',
      'Attended (present or late) 50%',
      'Moved to another day 1',
    ]) {
      expect(text).toContain(figure);
    }
    expect(text).not.toContain('Hifz 4'); // one subject: no per-subject rows, as on screen
  });

  it('keeps names in any script, right to left where needed', () => {
    const html = studentReportHtml({ ...studentReport, full_name: 'عائشة خان' }, TODAY);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('<h1 dir="auto">عائشة خان</h1>');
  });

  it('lists the class with figures and who needs attention', () => {
    const text = textOf(classReportHtml(classReport, TODAY));
    expect(text).toContain('Class report');
    expect(text).toContain('Aisha Khan 12 4.3 95% 80% 75% 2');
    expect(text).toContain('Bilal Ahmed 12 4.3 60% 40% 75% 0 Low attendance, Homework behind');
    const empty = textOf(classReportHtml({ ...classReport, students: [] }, TODAY));
    expect(empty).toContain('No students yet');
    const quiet = classReportHtml(
      { ...classReport, students: [row(AISHA, 'Aisha', { average_rating: null })] },
      TODAY,
    );
    expect(textOf(quiet)).toContain('Aisha 12 — 95%');
  });
});

describe('Share as PDF (MU-066)', () => {
  const routes = {
    [`GET /students/${AISHA}/report`]: { status: 200, body: studentReport },
    'GET /reports/class': { status: 200, body: classReport },
  };

  it('a student makes a PDF of their report and shares it', async () => {
    const calls = await openSignedIn('student', '/student/report', {
      ...routes,
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: AISHA } },
    });
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Share as PDF' }));

    expect(printToFile).toHaveBeenCalledTimes(1);
    expect(printToFile.mock.calls[0][0]?.html).toContain('Aisha Khan');
    expect(share).toHaveBeenCalledWith('file:///cache/report.pdf', {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Aisha Khan: Progress report',
    });
    // Made on the phone: nothing more was asked of the server.
    expect(calls.filter((call: Call) => call.path.includes('report'))).toHaveLength(1);
  });

  it('the Muallim shares the class report', async () => {
    await openSignedIn('muallim', '/muallim/reports', routes);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Share as PDF' }));
    const html = printToFile.mock.calls[0][0]?.html ?? '';
    expect(html).toContain('Bilal Ahmed');
    expect(share).toHaveBeenCalledWith(
      'file:///cache/report.pdf',
      expect.objectContaining({ dialogTitle: 'Class report' }),
    );
    expect(html).toContain('Low attendance');
  });

  it('says so when the PDF cannot be made, and can try again', async () => {
    printToFile.mockRejectedValueOnce(new Error('no space'));
    await openSignedIn('muallim', `/muallim/students/${AISHA}/report`, routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Share as PDF' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The PDF could not be made. Please try again.',
    );
    expect(share).not.toHaveBeenCalled();

    await person.press(screen.getByRole('button', { name: 'Share as PDF' }));
    expect(share).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('prints the file when the phone cannot share', async () => {
    canShare.mockResolvedValue(false);
    await openSignedIn('muallim', `/muallim/students/${AISHA}/report`, routes);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Share as PDF' }));
    expect(print).toHaveBeenCalledWith({ uri: 'file:///cache/report.pdf' });
    expect(share).not.toHaveBeenCalled();
  });

  it('opens the print dialog on the web', async () => {
    const os = Platform.OS;
    Platform.OS = 'web';
    try {
      await openSignedIn('muallim', `/muallim/students/${AISHA}/report`, routes);
      await userEvent.setup().press(await screen.findByRole('button', { name: 'Share as PDF' }));
      expect(print).toHaveBeenCalledWith({ html: expect.stringContaining('Aisha Khan') });
      expect(printToFile).not.toHaveBeenCalled();
    } finally {
      Platform.OS = os;
    }
  });

  it('is not shown before a report has loaded', async () => {
    await openSignedIn('muallim', '/muallim/reports', {
      'GET /reports/class': new TypeError('Network request failed'),
    });
    await screen.findByRole('button', { name: /try again/i });
    expect(screen.queryByRole('button', { name: 'Share as PDF' })).toBeNull();
  });

  it('is not shown for a class with no students', async () => {
    await openSignedIn('muallim', '/muallim/reports', {
      'GET /reports/class': { status: 200, body: { ...classReport, students: [] } },
    });
    await screen.findByText('No students yet');
    expect(screen.queryByRole('button', { name: 'Share as PDF' })).toBeNull();
  });
});
