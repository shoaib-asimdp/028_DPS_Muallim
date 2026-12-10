import { screen, userEvent, within } from '@testing-library/react-native';

import { addDays, formatDate, todayIso } from '@/utils/dates';

import { openSignedIn, user, type Call, type Route } from './appHarness';

const AISHA = '11111111-1111-4111-8111-111111111111';
const TODAY = todayIso();
const hifz = { id: 'sub-hifz', name: 'Hifz', kind: 'hifz', sort_order: 1, is_active: true };
const surahs = [{ id: 67, name_en: 'Al-Mulk', name_ar: 'الملك', ayah_count: 30 }];
const none = {
  surah_from: null,
  ayah_from: null,
  surah_to: null,
  ayah_to: null,
  page_from: null,
  page_to: null,
  book_lesson: null,
  portion_text: null,
};
const page = (items: unknown[], limit = 30) => ({
  status: 200,
  body: { items: items.slice(0, limit), total: items.length, limit, offset: 0 },
});

type Item = { id: string; scheduled_for: string; status: string; [key: string]: unknown };
const IDS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'];

function revision(id: string, overrides: Record<string, unknown> = {}): Item {
  return {
    ...none,
    id,
    student_id: AISHA,
    subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
    scheduled_for: TODAY,
    page_from: 1,
    page_to: 4,
    status: 'pending',
    completed_on: null,
    quality_rating: null,
    remarks: null,
    rescheduled_from: null,
    rescheduled_to: null,
    created_at: '2026-03-14T08:00:00Z',
    recorded_by: 'm',
    updated_at: '2026-03-14T08:00:00Z',
    ...overrides,
  };
}

/** A fake backend for Aisha's revision, keeping what is scheduled, recorded and moved. */
function fakeRevision(initial: Item[]) {
  let items = [...initial];
  const find = (id: string) => items.find((item) => item.id === id);
  const replace = (id: string, changes: Record<string, unknown>) => {
    items = items.map((item) => (item.id === id ? { ...item, ...changes } : item));
    return find(id) as Item;
  };
  const nextId = () => IDS.find((id) => !find(id)) as string;
  const routes: Record<string, Route> = {
    'GET /subjects': { status: 200, body: [hifz] },
    'GET /quran/surahs': { status: 200, body: surahs },
    [`GET /students/${AISHA}`]: {
      status: 200,
      body: {
        id: AISHA,
        full_name: 'Aisha Khan',
        enrolled_on: '2026-01-10',
        status: 'active',
        left_on: null,
        muallim_notes: null,
        has_login: false,
        login: null,
        created_at: '2026-01-10T08:00:00Z',
        updated_at: '2026-01-10T08:00:00Z',
      },
    },
    [`GET /students/${AISHA}/parents`]: { status: 200, body: [] },
    [`GET /students/${AISHA}/progress`]: page([]),
    [`GET /students/${AISHA}/homework`]: page([]),
    [`GET /students/${AISHA}/mistakes`]: page([]),
    [`GET /students/${AISHA}/attendance`]: {
      status: 200,
      body: {
        student_id: AISHA,
        date_from: TODAY,
        date_to: TODAY,
        days: [],
        summary: { present: 0, absent: 0, late: 0, excused: 0, marked: 0, rate: null },
      },
    },
    [`GET /students/${AISHA}/revisions`]: (call: Call) => {
      const statuses = call.query.getAll('status');
      const to = call.query.get('to');
      const sorted = items
        .filter((item) => !statuses.length || statuses.includes(item.status))
        .filter((item) => !to || item.scheduled_for <= to)
        .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for));
      if (call.query.get('newest_first') === 'true') sorted.reverse();
      return page(sorted, Number(call.query.get('limit')));
    },
    [`POST /students/${AISHA}/revisions`]: (call: Call) => {
      const created = (call.body as { items: Record<string, unknown>[] }).items.map((body) => {
        const item = revision(nextId(), { ...none, ...body });
        items.push(item);
        return item;
      });
      return { status: 201, body: { items: created } };
    },
    'GET /revisions/due': () => ({
      status: 200,
      body: items
        .filter((item) => item.status === 'pending' && item.scheduled_for <= TODAY)
        .map((item) => ({ ...item, student_name: 'Aisha Khan' })),
    }),
    'GET /audit-logs': { status: 200, body: [] },
  };
  for (const id of IDS) {
    const path = `/students/${AISHA}/revisions/${id}`;
    routes[`GET ${path}`] = () => ({ status: 200, body: find(id) });
    routes[`PATCH ${path}`] = (call: Call) => {
      const body = call.body as Record<string, unknown>;
      return { status: 200, body: replace(id, body) };
    };
    routes[`POST ${path}/reschedule`] = (call: Call) => {
      const body = call.body as { scheduled_for: string; remarks: string | null };
      const original = find(id) as Item;
      const later = revision(nextId(), {
        page_from: original.page_from,
        page_to: original.page_to,
        scheduled_for: body.scheduled_for,
        rescheduled_from: { id, scheduled_for: original.scheduled_for },
      });
      items.push(later);
      replace(id, {
        status: original.scheduled_for <= TODAY ? 'missed' : 'cancelled',
        rescheduled_to: { id: later.id, scheduled_for: later.scheduled_for },
      });
      return { status: 201, body: later };
    };
  }
  return { routes };
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Muallim schedules revision (MU-032)', () => {
  it('schedules one revision from the student screen', async () => {
    const fake = fakeRevision([]);
    const calls = await openSignedIn('muallim', `/muallim/students/${AISHA}`, fake.routes);
    const person = userEvent.setup();
    const section = await screen.findByTestId('student-revision');
    expect(await within(section).findByText('Nothing scheduled.')).toBeOnTheScreen();

    await person.press(within(section).getByRole('button', { name: 'Schedule revision' }));
    await screen.findByTestId('schedule-revision');
    await person.press(await screen.findByRole('radio', { name: 'Hifz' }));
    await person.type(screen.getByLabelText('From page'), '21');
    await person.type(screen.getByLabelText('To page'), '24');
    await person.press(screen.getByRole('button', { name: 'Schedule revision' }));

    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
    expect(await screen.findByText('1 coming up')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      items: [{ ...none, scheduled_for: TODAY, subject_id: hifz.id, page_from: 21, page_to: 24 }],
    });
  });

  it('spreads pages over days with a preview, and checks the plan', async () => {
    const fake = fakeRevision([]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/revisions/new`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('radio', { name: 'Spread pages over days' }));
    await person.type(await screen.findByLabelText('From page'), '20');
    await person.type(screen.getByLabelText('To page'), '10');
    await person.press(screen.getByRole('button', { name: 'Schedule revision' }));
    expect(screen.getByText('The last page cannot come before the first.')).toBeOnTheScreen();

    await person.clear(screen.getByLabelText('From page'));
    await person.type(screen.getByLabelText('From page'), '1');
    await person.clear(screen.getByLabelText('To page'));
    await person.type(screen.getByLabelText('To page'), '11');
    await person.clear(screen.getByLabelText('Over how many days (1 to 14)'));
    await person.type(screen.getByLabelText('Over how many days (1 to 14)'), '3');
    const preview = screen.getByTestId('plan-preview');
    expect(within(preview).getByText(`${formatDate(TODAY)}: Pages 1–4`)).toBeOnTheScreen();
    expect(
      within(preview).getByText(`${formatDate(addDays(TODAY, 2))}: Pages 9–11`),
    ).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Schedule 3 revisions' }));

    await screen.findByTestId('student-detail');
    const body = calls.find((c) => c.method === 'POST')?.body as {
      items: { scheduled_for: string; page_from: number; page_to: number }[];
    };
    expect(body.items.map((i) => [i.scheduled_for, i.page_from, i.page_to])).toEqual([
      [TODAY, 1, 4],
      [addDays(TODAY, 1), 5, 8],
      [addDays(TODAY, 2), 9, 11],
    ]);
  });
});

describe('revision results (MU-033)', () => {
  it('records done with a rating, then offers to correct it', async () => {
    const fake = fakeRevision([revision('r1', { scheduled_for: addDays(TODAY, -1) })]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/revisions/r1`,
      fake.routes,
    );
    const person = userEvent.setup();
    expect(await screen.findByText('Overdue')).toBeOnTheScreen();

    await person.press(screen.getByRole('button', { name: 'Record result' }));
    await person.press(screen.getByRole('button', { name: 'Save result' }));
    expect(screen.getByText('Choose how it went.')).toBeOnTheScreen();
    await person.press(screen.getByRole('radio', { name: 'Done' }));
    await person.press(screen.getByRole('radio', { name: '4' }));
    await person.type(screen.getByLabelText('Remarks (Optional)'), 'Fluent');
    await person.press(screen.getByRole('button', { name: 'Save result' }));

    expect(await screen.findByText(`Done ${formatDate(TODAY)}`)).toBeOnTheScreen();
    expect(screen.getByLabelText('Rated 4 out of 5')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Correct result' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      status: 'done',
      completed_on: TODAY,
      quality_rating: 4,
      remarks: 'Fluent',
    });
  });

  it('does not mark upcoming revision as missed', async () => {
    const fake = fakeRevision([revision('r1', { scheduled_for: addDays(TODAY, 3) })]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/revisions/r1`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Record result' }));
    await person.press(screen.getByRole('radio', { name: 'Missed' }));
    await person.press(screen.getByRole('button', { name: 'Save result' }));
    expect(
      screen.getByText('Only revision whose day has come can be missed. Cancel it instead.'),
    ).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('reschedules overdue revision and links both items', async () => {
    const fake = fakeRevision([revision('r1', { scheduled_for: addDays(TODAY, -2) })]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/revisions/r1`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Reschedule' }));
    expect(
      screen.getByText('This revision will be kept as missed, and a new one scheduled.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('New day')).toHaveDisplayValue(TODAY);
    await person.clear(screen.getByLabelText('New day'));
    await person.type(screen.getByLabelText('New day'), addDays(TODAY, 1));
    await person.press(screen.getByRole('button', { name: 'Reschedule' }));

    const moved = `Moved from ${formatDate(addDays(TODAY, -2))}`;
    expect(await screen.findByRole('button', { name: moved })).toBeOnTheScreen();
    expect(screen.getByText('Upcoming')).toBeOnTheScreen();
    expect(calls.find((c) => c.path.endsWith('/reschedule'))?.body).toEqual({
      scheduled_for: addDays(TODAY, 1),
      remarks: null,
    });

    await person.press(screen.getByRole('button', { name: moved }));
    expect(await screen.findByText('Missed')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: `Moved to ${formatDate(addDays(TODAY, 1))}` }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Correct result' })).toBeNull();
  });

  it('lists revision due across the class from More', async () => {
    const fake = fakeRevision([
      revision('r1', { scheduled_for: addDays(TODAY, -3) }),
      revision('r2'),
      revision('r3', { scheduled_for: addDays(TODAY, 1) }),
    ]);
    await openSignedIn('muallim', '/muallim/more', fake.routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Revision due' }));

    expect(await screen.findByRole('heading', { name: '1 overdue' })).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: '1 for today' })).toBeOnTheScreen();
    expect(screen.getAllByText('Aisha Khan · Pages 1–4')).toHaveLength(2);
    expect(screen.queryByTestId('revision-r3')).toBeNull();
  });
});

describe('parent and student revision (MU-038)', () => {
  const items = [
    revision('r1', { scheduled_for: addDays(TODAY, -1) }),
    revision('r2', { page_from: 5, page_to: 8 }),
    revision('r3', {
      scheduled_for: addDays(TODAY, 2),
      surah_from: 67,
      surah_to: 67,
      page_from: null,
      page_to: null,
    }),
    revision('r4', {
      scheduled_for: addDays(TODAY, -3),
      status: 'done',
      completed_on: addDays(TODAY, -3),
      quality_rating: 5,
      remarks: 'Excellent',
    }),
    revision('r5', {
      scheduled_for: addDays(TODAY, -4),
      status: 'missed',
      rescheduled_to: { id: 'r1', scheduled_for: addDays(TODAY, -1) },
    }),
  ];

  it('shows the parent upcoming revision by date and recent results', async () => {
    const fake = fakeRevision(items);
    await openSignedIn('parent', '/parent', {
      ...fake.routes,
      'GET /auth/me': {
        status: 200,
        body: {
          ...user('parent'),
          children: [{ id: AISHA, full_name: 'Aisha Khan', status: 'active' }],
        },
      },
    });
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: /^Revision overdue/ }));

    expect(await screen.findByRole('heading', { name: 'Upcoming (3)' })).toBeOnTheScreen();
    const overdue = screen.getByTestId(`revision-day-${addDays(TODAY, -1)}`);
    expect(
      within(overdue).getByText(`${formatDate(addDays(TODAY, -1))}, overdue`),
    ).toBeOnTheScreen();
    expect(within(overdue).getByText('Overdue')).toBeOnTheScreen();
    const today = screen.getByTestId(`revision-day-${TODAY}`);
    expect(within(today).getByText(`Today, ${formatDate(TODAY)}`)).toBeOnTheScreen();
    expect(within(today).getByText('Pages 5–8')).toBeOnTheScreen();
    expect(await screen.findByText('Al-Mulk')).toBeOnTheScreen();

    expect(screen.getByRole('heading', { name: 'Recent results' })).toBeOnTheScreen();
    const done = screen.getByTestId('revision-r4');
    expect(within(done).getByText(`Done ${formatDate(addDays(TODAY, -3))}`)).toBeOnTheScreen();
    expect(within(done).getByLabelText('Rated 5 out of 5')).toBeOnTheScreen();
    expect(within(done).getByText('Excellent')).toBeOnTheScreen();
    const missed = screen.getByTestId('revision-r5');
    expect(
      within(missed).getByText(`Moved to ${formatDate(addDays(TODAY, -1))}`),
    ).toBeOnTheScreen();
  });

  it('tells a student when nothing is scheduled', async () => {
    await openSignedIn('student', '/student/revision', {
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: AISHA } },
      [`GET /students/${AISHA}/revisions`]: page([]),
      'GET /quran/surahs': { status: 200, body: surahs },
    });
    expect(await screen.findByText('No revision scheduled')).toBeOnTheScreen();
  });
});
