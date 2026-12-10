import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { openSignedIn, user, type Call } from './appHarness';
import {
  AISHA,
  BILAL,
  classReport,
  lastMonth,
  studentReport,
  thisMonth,
} from './reportFixtures';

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
