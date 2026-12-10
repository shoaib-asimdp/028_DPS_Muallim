import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { periodRange } from '@/features/reports/period';
import type { ClassRow, StudentReport } from '@/features/reports/types';

import { openSignedIn, user, type Call } from './appHarness';

const AISHA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';
const thisMonth = periodRange('thisMonth');
const lastMonth = periodRange('lastMonth');

function row(id: string, name: string, overrides: Partial<ClassRow> = {}): ClassRow {
  return {
    student_id: id,
    full_name: name,
    status: 'active',
    lessons: 12,
    average_rating: 4.25,
    homework_rate: 80,
    homework_reviewed: 5,
    mistakes_open: 0,
    attendance_rate: 95,
    attendance_marked: 20,
    revision_rate: 75,
    revision_counted: 4,
    ...overrides,
  };
}

const classReport = {
  date_from: thisMonth.from,
  date_to: thisMonth.to,
  students: [
    row(AISHA, 'Aisha Khan', { mistakes_open: 2 }),
    row(BILAL, 'Bilal Ahmed', { attendance_rate: 60, homework_rate: 40 }),
  ],
};

const studentReport: StudentReport = {
  student_id: AISHA,
  full_name: 'Aisha Khan',
  date_from: thisMonth.from,
  date_to: thisMonth.to,
  lessons: {
    total: 4,
    average_rating: 3.3,
    completed: 2,
    partial: 1,
    repeat: 1,
    by_type: [
      { lesson_type: 'sabaq', count: 2, average_rating: 4 },
      { lesson_type: 'manzil', count: 2, average_rating: null },
    ],
    by_subject: [
      { subject: { id: 's', name: 'Hifz', kind: 'hifz' }, count: 4, average_rating: 3.3 },
    ],
  },
  homework: { completed: 2, incomplete: 1, excused: 1, assigned: 1, completion_rate: 67 },
  mistakes: { noticed: 2, noticed_major: 1, corrected: 1, still_open: 1 },
  attendance: { present: 1, late: 1, absent: 1, excused: 1, marked: 4, rate: 50 },
  revision: { done: 1, missed: 1, cancelled: 0, pending: 1, moved: 1, completion_rate: 50 },
};

const reportCalls = (calls: Call[], path: string) =>
  calls.filter((call) => call.path.startsWith(path));

describe('class report (MU-045)', () => {
  it('lists every student with figures and says who needs attention and why', async () => {
    const calls = await openSignedIn('muallim', '/muallim/reports', {
      'GET /reports/class': { status: 200, body: classReport },
    });

    expect(await screen.findByText('1 need attention')).toBeOnTheScreen();
    expect(
      screen.getByText(
        '12 lessons · rated 4.3 · attendance 95% · homework 80% · revision 75% · 2 mistakes open',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        '12 lessons · rated 4.3 · attendance 60% · homework 40% · revision 75% · Low attendance · Homework behind',
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('Needs attention')).toHaveLength(1);
    const query = reportCalls(calls, '/reports/class')[0].query;
    expect([query.get('from'), query.get('to')]).toEqual([thisMonth.from, thisMonth.to]);

    await userEvent.setup().press(screen.getByRole('radio', { name: 'Last month' }));
    await waitFor(() => {
      const last = reportCalls(calls, '/reports/class').at(-1)!.query;
      expect([last.get('from'), last.get('to')]).toEqual([lastMonth.from, lastMonth.to]);
    });
  });

  it("opens a student's report from their row", async () => {
    await openSignedIn('muallim', '/muallim/reports', {
      'GET /reports/class': { status: 200, body: classReport },
      [`GET /students/${AISHA}`]: new Error('offline'),
      [`GET /students/${AISHA}/report`]: { status: 200, body: studentReport },
    });
    await userEvent.setup().press(await screen.findByTestId(`class-row-${AISHA}`));
    await waitFor(() => expect(screen).toHavePathname(`/muallim/students/${AISHA}/report`));
    expect(await screen.findByLabelText('Lessons recorded: 4')).toBeOnTheScreen();
  });

  it('shows the empty class and retries after an error', async () => {
    let fail = true;
    await openSignedIn('muallim', '/muallim/reports', {
      'GET /reports/class': () =>
        fail ? new Error('offline') : { status: 200, body: { ...classReport, students: [] } },
    });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    fail = false;
    await userEvent.setup().press(retry);
    expect(await screen.findByText('No students yet')).toBeOnTheScreen();
  });
});

describe('student report (MU-044)', () => {
  it('a parent opens the chosen child’s report from Home', async () => {
    const calls = await openSignedIn('parent', '/parent', {
      'GET /auth/me': {
        status: 200,
        body: {
          ...user('parent'),
          children: [
            { id: AISHA, full_name: 'Aisha Khan', status: 'active' },
            { id: BILAL, full_name: 'Bilal Ahmed', status: 'active' },
          ],
        },
      },
      [`GET /students/${AISHA}/report`]: { status: 200, body: studentReport },
    });
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Progress report' }));
    await waitFor(() => expect(screen).toHavePathname('/parent/report'));

    expect(await screen.findByLabelText('Lessons recorded: 4')).toBeOnTheScreen();
    expect(screen.getByLabelText('Average rating: 3.3 / 5')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sabaq: 2 · 4.0 / 5')).toBeOnTheScreen();
    expect(screen.getByLabelText('Manzil: 2 · —')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Completed: 67%')).toHaveLength(1);
    expect(screen.getByLabelText('Completed: 50%')).toBeOnTheScreen();
    expect(screen.getByLabelText('Noticed and still open: 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Attended (present or late): 50%')).toBeOnTheScreen();
    expect(screen.getByLabelText('Moved to another day: 1')).toBeOnTheScreen();
    // One subject: no separate subject lines.
    expect(screen.queryByLabelText(/^Hifz:/)).toBeNull();
    const query = reportCalls(calls, `/students/${AISHA}/report`)[0].query;
    expect([query.get('from'), query.get('to')]).toEqual([thisMonth.from, thisMonth.to]);
  });

  it('a student sees their own report, with dashes where nothing counted', async () => {
    const calls = await openSignedIn('student', '/student', {
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: AISHA } },
      [`GET /students/${AISHA}/report`]: {
        status: 200,
        body: {
          ...studentReport,
          homework: { completed: 0, incomplete: 0, excused: 0, assigned: 0, completion_rate: null },
        },
      },
    });
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Progress report' }));
    expect(await screen.findByLabelText('Completed: —')).toBeOnTheScreen();
    expect(reportCalls(calls, `/students/${AISHA}/report`)).toHaveLength(1);
  });
});
