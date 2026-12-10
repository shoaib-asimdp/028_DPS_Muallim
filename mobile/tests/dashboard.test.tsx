import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { createQueryClient } from '@/api/queryClient';
import { addDays, formatDate, todayIso } from '@/utils/dates';

import { emptyDashboard, openSignedIn, user, type Call } from './appHarness';

const AISHA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';
const TODAY = todayIso();
const NOW = new Date().toISOString();
const surahs = [{ id: 78, name_en: 'An-Naba', name_ar: 'النبأ', ayah_count: 40 }];
const portion = {
  surah_from: null,
  ayah_from: null,
  surah_to: null,
  ayah_to: null,
  page_from: null,
  page_to: null,
  book_lesson: null,
  portion_text: null,
};
const hifz = { id: 'sub-hifz', name: 'Hifz', kind: 'hifz' };

const lesson = {
  ...portion,
  id: 'p1',
  student_id: AISHA,
  subject: hifz,
  entry_date: TODAY,
  lesson_type: 'sabaq',
  surah_from: 78,
  ayah_from: 1,
  ayah_to: 16,
  quality_rating: 5,
  outcome: 'completed',
  remarks: null,
  created_at: NOW,
};
const homework = {
  id: 'h1',
  student_id: AISHA,
  subject: hifz,
  title: 'Learn An-Naba 17-30',
  instructions: null,
  assigned_on: TODAY,
  due_on: addDays(TODAY, 2),
  status: 'assigned',
  reviewed_on: null,
  quality_rating: null,
  review_remarks: null,
  created_at: NOW,
};
const revision = {
  ...portion,
  id: 'r1',
  student_id: AISHA,
  subject: hifz,
  scheduled_for: addDays(TODAY, 1),
  page_from: 1,
  page_to: 4,
  status: 'pending',
  completed_on: null,
  quality_rating: null,
  remarks: null,
  rescheduled_from: null,
  rescheduled_to: null,
  created_at: NOW,
};

function childDashboard(role: 'parent' | 'student', id = AISHA, name = 'Aisha Khan') {
  return {
    ...emptyDashboard(role, id, name),
    latest_lessons: [{ ...lesson, student_id: id }],
    lessons_last_30: 6,
    homework_pending: 3,
    homework_overdue: 1,
    next_homework: [{ ...homework, student_id: id }],
    mistakes: { open: 2, open_major: 1 },
    attendance_month: { present: 8, absent: 1, late: 1, excused: 0, marked: 10, rate: 90 },
    revision_overdue: 0,
    next_revision: [{ ...revision, student_id: id }],
  };
}

const muallimDashboard = {
  ...emptyDashboard('muallim'),
  students: { active: 8, paused: 1 },
  attendance: { expected: 8, marked: 6, present: 4, absent: 2, late: 0, excused: 0 },
  homework: { today: 3, overdue: 2 },
  revision: { today: 4, overdue: 0 },
  mistakes: { open: 5, open_major: 2 },
  recent: [
    {
      action: 'create',
      entity_type: 'attendance_record',
      entity_id: null,
      student_id: null,
      student_name: null,
      count: 6,
      created_at: NOW,
    },
    {
      action: 'create',
      entity_type: 'revision',
      entity_id: 'r1',
      student_id: AISHA,
      student_name: 'Aisha Khan',
      count: 3,
      created_at: NOW,
    },
  ],
};

const dashboardCalls = (calls: Call[]) =>
  calls.filter((call) => call.path.startsWith('/dashboard'));

describe('Muallim dashboard (MU-041)', () => {
  it('shows the day in tiles, attention in words, and recent work', async () => {
    const calls = await openSignedIn('muallim', '/muallim', {
      'GET /dashboard': { status: 200, body: muallimDashboard },
    });

    expect(await screen.findByLabelText('Students: 8, 1 paused')).toBeOnTheScreen();
    expect(screen.getByLabelText('Attendance today: 6 of 8, 2 absent')).toBeOnTheScreen();
    expect(screen.getByLabelText('Homework due today: 3, 2 overdue')).toBeOnTheScreen();
    expect(screen.getByLabelText('Revision due today: 4')).toBeOnTheScreen();
    expect(screen.getByLabelText('Major mistakes open: 2, 5 open in all')).toBeOnTheScreen();
    expect(screen.getByText('Attendance marked')).toBeOnTheScreen();
    expect(screen.getByText(/^6 students · \d\d:\d\d$/)).toBeOnTheScreen();
    expect(screen.getByText(/^Aisha Khan · ×3 · \d\d:\d\d$/)).toBeOnTheScreen();
    expect(dashboardCalls(calls)[0].query.get('on')).toBe(TODAY);
    expect(dashboardCalls(calls)[0].query.get('student_id')).toBeNull();
  });

  it('opens the screen behind a tile', async () => {
    await openSignedIn('muallim', '/muallim', {
      'GET /dashboard': { status: 200, body: muallimDashboard },
      'GET /homework/due': new Error('offline'),
    });
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Homework due today/ }));
    await waitFor(() => expect(screen).toHavePathname('/muallim/homework'));
  });

  it('opens the student from a line of recent work', async () => {
    await openSignedIn('muallim', '/muallim', {
      'GET /dashboard': { status: 200, body: muallimDashboard },
      [`GET /students/${AISHA}`]: new Error('offline'),
    });
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Revision scheduled, Aisha Khan/ }));
    await waitFor(() => expect(screen).toHavePathname(`/muallim/students/${AISHA}`));
  });

  it('says when nothing has been recorded yet and offers a retry on errors', async () => {
    let fail = true;
    await openSignedIn('muallim', '/muallim', {
      'GET /dashboard': () =>
        fail ? new Error('offline') : { status: 200, body: emptyDashboard('muallim') },
    });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    fail = false;
    await userEvent.setup().press(retry);
    expect(await screen.findByText('Nothing recorded yet.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Attendance today: 0 of 0, Not marked yet')).toBeOnTheScreen();
  });
});

describe('parent dashboard (MU-042)', () => {
  const parentMe = {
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
  };

  it('asks for the chosen child and switches with the child', async () => {
    const calls = await openSignedIn('parent', '/parent', {
      ...parentMe,
      'GET /quran/surahs': { status: 200, body: surahs },
      'GET /dashboard': (call) =>
        call.query.get('student_id') === BILAL
          ? { status: 200, body: childDashboard('parent', BILAL, 'Bilal Ahmed') }
          : { status: 200, body: childDashboard('parent') },
    });

    expect(await screen.findByLabelText('Lessons, last 30 days: 6')).toBeOnTheScreen();
    expect(screen.getByLabelText('Homework to do: 3, 1 overdue')).toBeOnTheScreen();
    expect(screen.getByLabelText('Mistakes to work on: 2, 1 major')).toBeOnTheScreen();
    expect(screen.getByLabelText('Attendance this month: 90%, 1 absent')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Revision overdue: 0, Next ${formatDate(addDays(TODAY, 1))}`),
    ).toBeOnTheScreen();
    expect(await screen.findByText('An-Naba 1–16')).toBeOnTheScreen();
    expect(screen.getByText('Learn An-Naba 17-30')).toBeOnTheScreen();
    expect(dashboardCalls(calls).map((call) => call.query.get('student_id'))).toEqual([AISHA]);

    const person = userEvent.setup();
    await person.press(screen.getByRole('radio', { name: 'Bilal Ahmed' }));
    expect(await screen.findByTestId('selected-child')).toHaveTextContent('Bilal Ahmed');
    await waitFor(() =>
      expect(dashboardCalls(calls).map((call) => call.query.get('student_id'))).toEqual([
        AISHA,
        BILAL,
      ]),
    );
  });

  it('opens the related screen from a tile', async () => {
    await openSignedIn('parent', '/parent', {
      ...parentMe,
      'GET /quran/surahs': { status: 200, body: surahs },
      'GET /dashboard': { status: 200, body: childDashboard('parent') },
      [`GET /students/${AISHA}/attendance`]: new Error('offline'),
    });
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Attendance this month/ }));
    await waitFor(() => expect(screen).toHavePathname('/parent/attendance'));
  });

  it('shows an empty state and asks for nothing without linked children', async () => {
    const calls = await openSignedIn('parent', '/parent', {
      'GET /auth/me': { status: 200, body: { ...user('parent'), children: [] } },
    });
    expect(await screen.findByText('No children linked yet')).toBeOnTheScreen();
    expect(dashboardCalls(calls)).toEqual([]);
  });
});

describe('student dashboard (MU-043)', () => {
  it('shows their own picture; attendance is not a link', async () => {
    const calls = await openSignedIn('student', '/student', {
      'GET /quran/surahs': { status: 200, body: surahs },
      'GET /dashboard': {
        status: 200,
        body: { ...childDashboard('student'), revision_overdue: 2 },
      },
    });

    expect(await screen.findByLabelText(/^Revision overdue: 2, Next/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Attendance this month: 90%, 1 absent')).not.toHaveProp(
      'accessibilityRole',
      'button',
    );
    expect(dashboardCalls(calls)[0].query.get('student_id')).toBeNull();

    await userEvent.setup().press(screen.getByRole('button', { name: /^Homework to do/ }));
    await waitFor(() => expect(screen).toHavePathname('/student/homework'));
  });
});

describe('dashboard freshness', () => {
  it('marks dashboards and reports stale after any saved change', async () => {
    const client = createQueryClient();
    client.setQueryData(['dashboard', 'self', TODAY], { role: 'muallim' });
    client.setQueryData(['report', 'class', '2026-12-01', '2026-12-31'], { students: [] });
    client.setQueryData(['students'], []);
    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.resolve('saved') })
      .execute(undefined);
    expect(client.getQueryState(['dashboard', 'self', TODAY])?.isInvalidated).toBe(true);
    expect(
      client.getQueryState(['report', 'class', '2026-12-01', '2026-12-31'])?.isInvalidated,
    ).toBe(true);
    expect(client.getQueryState(['students'])?.isInvalidated).toBe(false);
    client.clear();
  });
});
