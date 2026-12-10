import { screen, userEvent, waitFor, within } from '@testing-library/react-native';

import { addDays, todayIso } from '@/utils/dates';

import { openSignedIn, user, type Call, type Route } from './appHarness';

const AISHA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';
const TODAY = todayIso();
const hifz = { id: 'sub-hifz', name: 'Hifz', kind: 'hifz', sort_order: 1, is_active: true };

function student(id: string, name: string) {
  return {
    id,
    full_name: name,
    enrolled_on: '2026-01-10',
    status: 'active',
    left_on: null,
    muallim_notes: null,
    has_login: false,
    login: null,
    created_at: '2026-01-10T08:00:00Z',
    updated_at: '2026-01-10T08:00:00Z',
  };
}

type Item = { id: string; [key: string]: unknown };

function homework(id: string, overrides: Record<string, unknown> = {}): Item {
  return {
    id,
    student_id: AISHA,
    subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
    title: 'Revise An-Naba 1-16',
    instructions: 'Recite three times. ما شاء الله',
    assigned_on: addDays(TODAY, -3),
    due_on: addDays(TODAY, 2),
    status: 'assigned',
    reviewed_on: null,
    quality_rating: null,
    review_remarks: null,
    created_at: '2026-03-14T08:00:00Z',
    seen_at: null,
    seen_by_name: null,
    voided_at: null,
    void_reason: null,
    recorded_by: 'm',
    updated_at: '2026-03-14T08:00:00Z',
    ...overrides,
  };
}

const page = (items: unknown[]) => ({
  status: 200,
  body: { items, total: items.length, limit: 30, offset: 0 },
});

/** A fake backend for Aisha's homework that keeps what is assigned and reviewed. */
function fakeHomework(initial: Item[]) {
  let items = [...initial];
  const find = (id: string) => items.find((item) => item.id === id);
  const routes: Record<string, Route> = {
    'GET /subjects': { status: 200, body: [hifz] },
    'GET /quran/surahs': { status: 200, body: [] },
    [`GET /students/${AISHA}`]: { status: 200, body: student(AISHA, 'Aisha Khan') },
    [`GET /students/${AISHA}/parents`]: { status: 200, body: [] },
    [`GET /students/${AISHA}/progress`]: page([]),
    [`GET /students/${AISHA}/revisions`]: {
      status: 200,
      body: { items: [], total: 0, limit: 3, offset: 0 },
    },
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
    [`GET /students/${AISHA}/homework`]: (call: Call) => {
      const statuses = call.query.getAll('status');
      const shown = items.filter(
        (item) =>
          (!statuses.length || statuses.includes(item.status as string)) &&
          (call.query.get('include_voided') === 'true' || !item.voided_at),
      );
      return page(shown.slice(0, Number(call.query.get('limit'))));
    },
    [`POST /students/${AISHA}/homework`]: (call: Call) => {
      const body = call.body as Record<string, unknown>;
      const created = homework(`h${items.length + 1}`, {
        ...body,
        subject: body.subject_id ? { id: hifz.id, name: 'Hifz', kind: 'hifz' } : null,
      });
      items = [created, ...items];
      return { status: 201, body: created };
    },
    'GET /audit-logs': {
      status: 200,
      body: [
        {
          id: 1,
          action: 'create',
          actor_name: 'Test Person',
          created_at: '2026-03-14T08:00:00Z',
          changes: { after: {} },
        },
      ],
    },
  };
  for (const id of ['h1', 'h2']) {
    const path = `/students/${AISHA}/homework/${id}`;
    routes[`GET ${path}`] = () => ({ status: 200, body: find(id) });
    routes[`PATCH ${path}`] = (call: Call) => {
      items = items.map((item) =>
        item.id === id ? { ...item, ...(call.body as Record<string, unknown>) } : item,
      );
      return { status: 200, body: find(id) };
    };
    routes[`POST ${path}/void`] = (call: Call) => {
      items = items.map((item) =>
        item.id === id
          ? {
              ...item,
              voided_at: '2026-03-15T08:00:00Z',
              void_reason: (call.body as { reason: string }).reason,
            }
          : item,
      );
      return { status: 200, body: find(id) };
    };
  }
  return { routes };
}

describe('the Muallim sees who marked homework as seen (MU-065)', () => {
  it.each([
    [{ seen_at: null, seen_by_name: null }, 'Not yet'],
    [{ seen_at: `${TODAY}T09:00:00Z`, seen_by_name: 'Fatima Khan' }, 'Fatima Khan, '],
    [{ seen_at: `${TODAY}T09:00:00Z`, seen_by_name: null }, 'A former parent account, '],
  ])('%j', async (seen, text) => {
    const { routes } = fakeHomework([homework('h1', seen)]);
    await openSignedIn('muallim', `/muallim/students/${AISHA}/homework/h1`, routes);
    await waitFor(() => expect(screen.getByText('Seen by a parent')).toBeOnTheScreen());
    const expected = seen.seen_at ? text + formatShort(todayIso(new Date(seen.seen_at))) : text;
    expect(screen.getByText(expected)).toBeOnTheScreen();
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Muallim assigns and reviews homework (MU-028, MU-029)', () => {
  it('assigns homework from the student screen', async () => {
    const fake = fakeHomework([]);
    const calls = await openSignedIn('muallim', `/muallim/students/${AISHA}`, fake.routes);
    const person = userEvent.setup();
    const section = await screen.findByTestId('student-homework');
    expect(await within(section).findByText('No homework yet')).toBeOnTheScreen();

    await person.press(within(section).getByRole('button', { name: 'Assign homework' }));
    await screen.findByTestId('assign-homework');
    await person.type(screen.getByLabelText('Title'), 'Learn dua before eating');
    await person.press(screen.getByRole('radio', { name: 'Hifz' }));
    await person.clear(screen.getByLabelText('Due on'));
    await person.type(screen.getByLabelText('Due on'), addDays(TODAY, 3));
    await person.press(screen.getByRole('button', { name: 'Assign homework' }));

    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
    expect(await screen.findByText('Learn dua before eating')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      title: 'Learn dua before eating',
      instructions: null,
      subject_id: hifz.id,
      assigned_on: TODAY,
      due_on: addDays(TODAY, 3),
    });
  });

  it('checks the title and dates before sending', async () => {
    const fake = fakeHomework([]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/homework/new`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.clear(await screen.findByLabelText('Due on'));
    await person.type(screen.getByLabelText('Due on'), addDays(TODAY, -1));
    await person.press(screen.getByRole('button', { name: 'Assign homework' }));

    expect(screen.getByText('Give the homework a title.')).toBeOnTheScreen();
    expect(screen.getByText('The due date cannot be before the assigned date.')).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('reviews homework with a status, rating and remarks', async () => {
    const fake = fakeHomework([homework('h1')]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/homework/h1`,
      fake.routes,
    );
    const person = userEvent.setup();
    expect(await screen.findByText(`Due ${formatShort(addDays(TODAY, 2))}`)).toBeOnTheScreen();
    expect(await screen.findByText(/· recorded · Test Person$/)).toBeOnTheScreen();

    await person.press(screen.getByRole('button', { name: 'Review homework' }));
    await screen.findByTestId('review-homework');
    await person.press(screen.getByRole('button', { name: 'Save review' }));
    expect(screen.getByText('Choose how the homework went.')).toBeOnTheScreen();

    await person.press(screen.getByRole('radio', { name: 'Completed' }));
    await person.press(screen.getByRole('radio', { name: '4' }));
    await person.type(screen.getByLabelText('Remarks (Optional)'), 'Fluent, ما شاء الله');
    await person.press(screen.getByRole('button', { name: 'Save review' }));

    expect(await screen.findByTestId('homework-item')).toBeOnTheScreen();
    expect(await screen.findByText('Fluent, ما شاء الله')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change review' })).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      status: 'completed',
      reviewed_on: TODAY,
      quality_rating: 4,
      review_remarks: 'Fluent, ما شاء الله',
    });
  });

  it('does not rate excused homework', async () => {
    const fake = fakeHomework([homework('h1')]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/homework/h1/review`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('radio', { name: '3' }));
    await person.press(screen.getByRole('radio', { name: 'Excused' }));
    expect(screen.queryByRole('radiogroup', { name: 'Rating' })).toBeNull();
    await person.press(screen.getByRole('button', { name: 'Save review' }));

    await screen.findByTestId('homework-item');
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({
      status: 'excused',
      quality_rating: null,
    });
  });

  it('voids homework only with a reason', async () => {
    const fake = fakeHomework([homework('h1')]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/homework/h1`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Void homework' }));
    await person.press(screen.getByRole('button', { name: 'Void this homework' }));
    expect(screen.getByText('Give a reason for voiding.')).toBeOnTheScreen();

    await person.type(screen.getByLabelText('Reason for voiding'), 'Set for the wrong student');
    await person.press(screen.getByRole('button', { name: 'Void this homework' }));

    expect(await screen.findByText('Voided')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Review homework' })).toBeNull();
    expect(calls.find((c) => c.path.endsWith('/void'))?.body).toEqual({
      reason: 'Set for the wrong student',
    });
  });
});

function formatShort(iso: string): string {
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} ${months[month - 1]} ${year}`;
}

describe('homework across the class (MU-028)', () => {
  it('lists overdue and due-today homework from More', async () => {
    const due = [
      { ...homework('h1', { due_on: addDays(TODAY, -2) }), student_name: 'Bilal Ahmed' },
      { ...homework('h2', { due_on: TODAY, title: 'Dua after wudu' }), student_name: 'Aisha Khan' },
    ];
    const fake = fakeHomework([homework('h2', { due_on: TODAY, title: 'Dua after wudu' })]);
    const calls = await openSignedIn('muallim', '/muallim/more', {
      ...fake.routes,
      'GET /homework/due': { status: 200, body: due },
    });
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Homework due' }));

    expect(await screen.findByRole('heading', { name: 'Overdue (1)' })).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'Due today (1)' })).toBeOnTheScreen();
    expect(screen.getByText('Bilal Ahmed: Revise An-Naba 1-16')).toBeOnTheScreen();
    expect(calls.find((c) => c.path.startsWith('/homework/due'))?.query.get('on')).toBe(TODAY);

    await person.press(screen.getByText('Aisha Khan: Dua after wudu'));
    expect(await screen.findByTestId('homework-item')).toBeOnTheScreen();
  });

  it('assigns the same homework to several students', async () => {
    const fake = fakeHomework([]);
    const calls = await openSignedIn('muallim', '/muallim/homework/new', {
      ...fake.routes,
      'GET /students': page([student(AISHA, 'Aisha Khan'), student(BILAL, 'Bilal Ahmed')]),
      'POST /homework': (call: Call) =>
        (call.body as { student_ids: string[] }).student_ids.length > 1
          ? {
              status: 422,
              body: {
                error: {
                  code: 'VALIDATION_ERROR',
                  message: 'No homework was assigned.',
                  details: [{ field: 'student_ids.1', issue: 'Bilal Ahmed is archived.' }],
                  request_id: null,
                },
              },
            }
          : { status: 201, body: { items: [] } },
    });
    const person = userEvent.setup();
    await person.type(await screen.findByLabelText('Title'), 'Memorise Surah Al-Asr');
    await person.press(screen.getByRole('button', { name: 'Assign to 0 students' }));
    expect(screen.getAllByText('Choose at least one student.').length).toBeGreaterThan(0);

    await person.press(screen.getByRole('button', { name: 'Choose all 2' }));
    expect(screen.getByRole('checkbox', { name: 'Bilal Ahmed' })).toBeChecked();
    await person.press(screen.getByRole('button', { name: 'Assign to 2 students' }));

    expect(await screen.findByText('Bilal Ahmed is archived.')).toBeOnTheScreen();
    expect(screen.getByText('No homework was assigned.')).toBeOnTheScreen();
    expect(
      calls.find((c) => c.path.endsWith('/homework') && c.method === 'POST')?.body,
    ).toMatchObject({
      title: 'Memorise Surah Al-Asr',
      student_ids: [AISHA, BILAL],
    });

    await person.press(screen.getByRole('checkbox', { name: 'Bilal Ahmed' }));
    await person.press(screen.getByRole('button', { name: 'Assign to 1 students' }));
    expect(await screen.findByTestId('homework-due')).toBeOnTheScreen();
  });
});

describe('parent and student Homework tabs (MU-034, MU-036)', () => {
  const items = [
    homework('h1', { title: 'Later', due_on: addDays(TODAY, 5) }),
    homework('h2', { title: 'Late', due_on: addDays(TODAY, -1) }),
    homework('h3', { title: 'Now', due_on: TODAY }),
    homework('h4', {
      title: 'Reviewed',
      status: 'incomplete',
      reviewed_on: TODAY,
      quality_rating: 2,
      review_remarks: 'Needs more practice',
    }),
  ];
  const listRoute = (call: Call) => {
    const statuses = call.query.getAll('status');
    return page(items.filter((item) => statuses.includes(item.status as string)));
  };

  it("shows the parent the child's to-do homework, earliest first, and the reviews", async () => {
    const calls = await openSignedIn('parent', '/parent/homework', {
      'GET /auth/me': {
        status: 200,
        body: {
          ...user('parent'),
          children: [{ id: AISHA, full_name: 'Aisha Khan', status: 'active' }],
        },
      },
      [`GET /students/${AISHA}/homework`]: listRoute,
    });

    expect(await screen.findByRole('heading', { name: 'To do (3)' })).toBeOnTheScreen();
    const titles = screen
      .getAllByTestId(/^homework-h/)
      .map((card) => within(card).getAllByText(/.+/)[0].props.children);
    expect(titles).toEqual(['Late', 'Now', 'Later', 'Reviewed']);
    expect(
      within(screen.getByTestId('homework-h2')).getByText(
        `Overdue · was due ${formatShort(addDays(TODAY, -1))}`,
      ),
    ).toBeOnTheScreen();
    expect(within(screen.getByTestId('homework-h3')).getByText('Due today')).toBeOnTheScreen();
    const reviewed = screen.getByTestId('homework-h4');
    expect(within(reviewed).getByText('Incomplete')).toBeOnTheScreen();
    expect(within(reviewed).getByText('Needs more practice')).toBeOnTheScreen();
    expect(within(reviewed).getByLabelText('Rated 2 out of 5')).toBeOnTheScreen();
    expect(calls.some((c) => c.query.has('include_voided'))).toBe(false);
  });

  it('lets a parent mark homework as seen, once (MU-065)', async () => {
    let shown = [homework('h1', { title: 'Later' }), homework('h3', { title: 'Now' })];
    const seenAt = `${TODAY}T09:00:00Z`;
    const calls = await openSignedIn('parent', '/parent/homework', {
      'GET /auth/me': {
        status: 200,
        body: {
          ...user('parent'),
          children: [{ id: AISHA, full_name: 'Aisha Khan', status: 'active' }],
        },
      },
      [`GET /students/${AISHA}/homework`]: (call: Call) => {
        const statuses = call.query.getAll('status');
        return page(shown.filter((item) => statuses.includes(item.status as string)));
      },
      [`POST /students/${AISHA}/homework/h3/seen`]: () => {
        shown = shown.map((item) => (item.id === 'h3' ? { ...item, seen_at: seenAt } : item));
        return { status: 200, body: shown[1] };
      },
    });

    const card = await screen.findByTestId('homework-h3');
    await userEvent.setup().press(within(card).getByRole('button', { name: 'Mark as seen' }));

    expect(
      await within(screen.getByTestId('homework-h3')).findByText(
        `Seen by a parent ${formatShort(todayIso(new Date(seenAt)))}`,
      ),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('homework-h3')).queryByRole('button', { name: 'Mark as seen' }),
    ).toBeNull();
    expect(
      within(screen.getByTestId('homework-h1')).getByRole('button', { name: 'Mark as seen' }),
    ).toBeOnTheScreen();
    expect(calls.filter((c) => c.path.endsWith('/seen'))).toHaveLength(1);
  });

  it('shows a student when a parent saw it, without the button', async () => {
    await openSignedIn('student', '/student/homework', {
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: AISHA } },
      [`GET /students/${AISHA}/homework`]: (call: Call) =>
        page(
          call.query.getAll('status').includes('assigned')
            ? [homework('h1', { seen_at: `${TODAY}T09:00:00Z` }), homework('h2')]
            : [],
        ),
    });
    await screen.findByTestId('homework-h1');
    expect(
      within(screen.getByTestId('homework-h1')).getByText(/^Seen by a parent /),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Mark as seen' })).toBeNull();
  });

  it('tells a student when there is no homework', async () => {
    await openSignedIn('student', '/student/homework', {
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: AISHA } },
      [`GET /students/${AISHA}/homework`]: page([]),
    });
    expect(await screen.findByText('No homework yet')).toBeOnTheScreen();
    expect(screen.getByText('Homework from your Muallim will appear here.')).toBeOnTheScreen();
  });
});
