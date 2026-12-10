import { screen, userEvent, within } from '@testing-library/react-native';

import { addDays, formatDate, todayIso } from '@/utils/dates';

import { openSignedIn, user, type Call, type Route } from './appHarness';

const AISHA = '11111111-1111-4111-8111-111111111111';
const TODAY = todayIso();
const hifz = { id: 'sub-hifz', name: 'Hifz', kind: 'hifz', sort_order: 1, is_active: true };
const surahs = [
  { id: 2, name_en: 'Al-Baqarah', name_ar: 'البقرة', ayah_count: 286 },
  { id: 78, name_en: 'An-Naba', name_ar: 'النبأ', ayah_count: 40 },
];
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
const page = (items: unknown[]) => ({
  status: 200,
  body: { items, total: items.length, limit: 30, offset: 0 },
});

type Item = { id: string; [key: string]: unknown };

function mistake(id: string, overrides: Record<string, unknown> = {}): Item {
  return {
    ...none,
    id,
    student_id: AISHA,
    subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
    noticed_on: addDays(TODAY, -5),
    category: 'tajweed',
    severity: 'major',
    surah_from: 78,
    surah_to: 78,
    ayah_from: 4,
    description: 'Ghunnah not held. غنة',
    status: 'open',
    corrected_on: null,
    created_at: '2026-03-14T08:00:00Z',
    corrections: [],
    progress_entry_id: null,
    voided_at: null,
    void_reason: null,
    recorded_by: 'm',
    updated_at: '2026-03-14T08:00:00Z',
    ...overrides,
  };
}

const lesson = {
  ...none,
  id: 'e1',
  student_id: AISHA,
  subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
  entry_date: addDays(TODAY, -2),
  lesson_type: 'sabaq',
  surah_from: 2,
  ayah_from: 1,
  surah_to: 2,
  ayah_to: 5,
  quality_rating: 3,
  outcome: 'partial',
  remarks: null,
  created_at: '2026-03-14T08:00:00Z',
  voided_at: null,
  void_reason: null,
  recorded_by: 'm',
  updated_at: '2026-03-14T08:00:00Z',
};

const STATUS = { not_corrected: 'open', improving: 'improving', corrected: 'corrected' } as const;

/** A fake backend for Aisha's mistakes, keeping what is recorded and checked. */
function fakeMistakes(initial: Item[]) {
  let items = [...initial];
  const find = (id: string) => items.find((item) => item.id === id);
  const replace = (id: string, changes: Record<string, unknown>) => {
    items = items.map((item) => (item.id === id ? { ...item, ...changes } : item));
    return { status: 200, body: find(id) };
  };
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
    [`GET /students/${AISHA}/progress/e1`]: { status: 200, body: lesson },
    [`GET /students/${AISHA}/revisions`]: {
      status: 200,
      body: { items: [], total: 0, limit: 3, offset: 0 },
    },
    [`GET /students/${AISHA}/homework`]: page([]),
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
    [`GET /students/${AISHA}/mistakes`]: (call: Call) => {
      const statuses = call.query.getAll('status');
      return page(
        items
          .filter((item) => !statuses.length || statuses.includes(item.status as string))
          .filter((item) => call.query.get('include_voided') === 'true' || !item.voided_at)
          .slice(0, Number(call.query.get('limit'))),
      );
    },
    [`POST /students/${AISHA}/mistakes`]: (call: Call) => {
      const created = mistake(`m${items.length + 1}`, call.body as Record<string, unknown>);
      items = [created, ...items];
      return { status: 201, body: created };
    },
    'GET /audit-logs': {
      status: 200,
      body: [
        {
          id: 2,
          action: 'check',
          actor_name: 'Test Person',
          created_at: '2026-03-15T08:00:00Z',
          changes: { after: { status: 'corrected' } },
        },
      ],
    },
  };
  for (const id of ['m1', 'm2']) {
    const path = `/students/${AISHA}/mistakes/${id}`;
    routes[`GET ${path}`] = () => ({ status: 200, body: find(id) });
    routes[`POST ${path}/void`] = (call: Call) =>
      replace(id, {
        voided_at: '2026-03-15T08:00:00Z',
        void_reason: (call.body as { reason: string }).reason,
      });
    routes[`POST ${path}/corrections`] = (call: Call) => {
      const body = call.body as {
        result: keyof typeof STATUS;
        checked_on: string;
        remarks: string;
      };
      const check = { id: `c-${id}`, created_at: '2026-03-15T08:00:00Z', ...body };
      const status = STATUS[body.result];
      return {
        ...replace(id, {
          status,
          corrected_on: status === 'corrected' ? body.checked_on : null,
          corrections: [check, ...((find(id)?.corrections as unknown[]) ?? [])],
        }),
        status: 201,
      };
    };
  }
  return { routes };
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Muallim records mistakes (MU-030)', () => {
  it('records a mistake with its location from the student screen', async () => {
    const fake = fakeMistakes([]);
    const calls = await openSignedIn('muallim', `/muallim/students/${AISHA}`, fake.routes);
    const person = userEvent.setup();
    const section = await screen.findByTestId('student-mistakes');
    expect(await within(section).findByText('Nothing to work on.')).toBeOnTheScreen();

    await person.press(within(section).getByRole('button', { name: 'Record mistake' }));
    await screen.findByTestId('record-mistake');
    await person.press(screen.getByRole('radio', { name: 'Tajweed' }));
    await person.press(screen.getByRole('radio', { name: 'Major' }));
    await person.type(screen.getByLabelText('What went wrong'), 'Ghunnah not held');
    await person.press(screen.getByRole('radio', { name: 'Ayahs' }));
    await person.press(screen.getByRole('button', { name: 'Surah: none chosen' }));
    await person.press(await screen.findByRole('button', { name: '78 An-Naba' }));
    await person.type(screen.getByLabelText('From ayah'), '4');
    await person.press(screen.getByRole('button', { name: 'Record mistake' }));

    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
    expect(await screen.findByText('1 to work on')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      ...none,
      category: 'tajweed',
      severity: 'major',
      description: 'Ghunnah not held',
      noticed_on: TODAY,
      subject_id: null,
      progress_entry_id: null,
      surah_from: 78,
      surah_to: 78,
      ayah_from: 4,
    });
  });

  it('checks the form before sending', async () => {
    const fake = fakeMistakes([]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/mistakes/new`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('radio', { name: 'Ayahs' }));
    await person.press(screen.getByRole('button', { name: 'Surah: none chosen' }));
    await person.press(await screen.findByRole('button', { name: '78 An-Naba' }));
    await person.type(screen.getByLabelText('From ayah'), '41');
    await person.press(screen.getByRole('button', { name: 'Record mistake' }));

    expect(screen.getByText('Choose what kind of mistake it is.')).toBeOnTheScreen();
    expect(screen.getByText('Describe the mistake.')).toBeOnTheScreen();
    expect(screen.getByText('Enter an ayah from 1 to 40.')).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('records a mistake from a lesson, linked and prefilled', async () => {
    const fake = fakeMistakes([]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/progress/e1`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(
      await screen.findByRole('button', { name: 'Record a mistake from this lesson' }),
    );

    expect(await screen.findByText('Linked to the lesson it was noticed in.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Surah: 2 Al-Baqarah' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Hifz' })).toBeSelected();
    await person.press(screen.getByRole('radio', { name: 'Makharij' }));
    await person.type(screen.getByLabelText('What went wrong'), 'ض from the wrong place');
    await person.press(screen.getByRole('button', { name: 'Record mistake' }));

    await screen.findByTestId('lesson-entry');
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      category: 'makharij',
      progress_entry_id: 'e1',
      subject_id: hifz.id,
      noticed_on: lesson.entry_date,
      surah_from: 2,
      ayah_from: 1,
      ayah_to: 5,
    });
  });
});

describe("the mistake's place in the Quran (MU-068)", () => {
  it('picks one ayah, starting from the lesson it was noticed in', async () => {
    const fake = fakeMistakes([]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/progress/e1`,
      fake.routes,
    );
    const person = userEvent.setup();
    await person.press(
      await screen.findByRole('button', { name: 'Record a mistake from this lesson' }),
    );
    await person.press(await screen.findByRole('button', { name: 'Choose the ayah in the Quran' }));
    // Opens at the lesson's first ayah (Al-Baqarah 1).
    await person.press(await screen.findByRole('button', { name: 'Al-Baqarah, ayah 2' }));
    await person.press(screen.getByRole('button', { name: 'Al-Baqarah, ayah 3' }));
    expect(screen.getByTestId('quran-selection')).toHaveTextContent(/^Al-Baqarah 3 · page 2$/);
    await person.press(screen.getByRole('button', { name: 'Use this portion' }));
    await person.press(screen.getByRole('radio', { name: 'Makharij' }));
    await person.type(screen.getByLabelText('What went wrong'), 'ق too light');
    await person.press(screen.getByRole('button', { name: 'Record mistake' }));

    await screen.findByTestId('lesson-entry');
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      surah_from: 2,
      ayah_from: 3,
      surah_to: 2,
      ayah_to: null,
    });
  });
});

describe('correction checks (MU-031)', () => {
  it('adds a check that corrects the mistake and shows the history', async () => {
    const fake = fakeMistakes([mistake('m1')]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}/mistakes/m1`,
      fake.routes,
    );
    const person = userEvent.setup();
    expect(await screen.findByText('Open')).toBeOnTheScreen();
    expect(screen.getByText('Not checked yet.')).toBeOnTheScreen();

    await person.press(screen.getByRole('button', { name: 'Add check' }));
    await person.press(screen.getByRole('button', { name: 'Save check' }));
    expect(screen.getByText('Choose how it went.')).toBeOnTheScreen();
    await person.clear(screen.getByLabelText('Checked on'));
    await person.type(screen.getByLabelText('Checked on'), addDays(TODAY, -9));
    await person.press(screen.getByRole('radio', { name: 'Corrected' }));
    await person.press(screen.getByRole('button', { name: 'Save check' }));
    expect(
      screen.getByText('The check cannot be before the mistake was noticed.'),
    ).toBeOnTheScreen();

    await person.clear(screen.getByLabelText('Checked on'));
    await person.type(screen.getByLabelText('Checked on'), TODAY);
    await person.type(screen.getByLabelText('Remarks (Optional)'), 'Clear now');
    await person.press(screen.getByRole('button', { name: 'Save check' }));

    expect(await screen.findByText(`Corrected ${formatDate(TODAY)}`)).toBeOnTheScreen();
    const check = screen.getByTestId('check-c-m1');
    expect(within(check).getByText('Clear now')).toBeOnTheScreen();
    expect(within(check).getByText('Corrected')).toBeOnTheScreen();
    expect(await screen.findByText(/· checked · Test Person$/)).toBeOnTheScreen();
    expect(calls.find((c) => c.path.endsWith('/corrections'))?.body).toEqual({
      result: 'corrected',
      checked_on: TODAY,
      remarks: 'Clear now',
    });
  });

  it('voids a mistake only with a reason', async () => {
    const fake = fakeMistakes([mistake('m1')]);
    await openSignedIn('muallim', `/muallim/students/${AISHA}/mistakes/m1`, fake.routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Void mistake' }));
    await person.press(screen.getByRole('button', { name: 'Void this mistake' }));
    expect(screen.getByText('Give a reason for voiding.')).toBeOnTheScreen();
    await person.type(screen.getByLabelText('Reason for voiding'), 'Wrong student');
    await person.press(screen.getByRole('button', { name: 'Void this mistake' }));

    expect(await screen.findByText('Voided')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Add check' })).toBeNull();
  });
});

describe('parent and student mistakes (MU-035, MU-037)', () => {
  const items = [
    mistake('m1', {
      corrections: [
        {
          id: 'c1',
          checked_on: addDays(TODAY, -1),
          result: 'improving',
          remarks: 'Better, keep practising',
          created_at: '2026-03-15T08:00:00Z',
        },
      ],
      status: 'improving',
    }),
    mistake('m2', {
      category: 'grammar',
      severity: 'minor',
      status: 'corrected',
      corrected_on: addDays(TODAY, -1),
      surah_from: null,
      surah_to: null,
      ayah_from: null,
      description: 'Verb agreement',
    }),
  ];

  it('shows the parent what to work on, corrected mistakes and the checks', async () => {
    const fake = fakeMistakes(items);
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
    await person.press(await screen.findByRole('button', { name: /^Mistakes to work on/ }));

    expect(await screen.findByRole('heading', { name: 'To work on (1)' })).toBeOnTheScreen();
    const open = screen.getByTestId('mistake-m1');
    expect(within(open).getByText('Major · Tajweed')).toBeOnTheScreen();
    expect(within(open).getByText('Improving')).toBeOnTheScreen();
    expect(
      await within(open).findByText(`An-Naba 4 · Hifz · Noticed ${formatDate(addDays(TODAY, -5))}`),
    ).toBeOnTheScreen();
    const fixed = screen.getByTestId('mistake-m2');
    expect(
      within(fixed).getByText(`Corrected ${formatDate(addDays(TODAY, -1))}`),
    ).toBeOnTheScreen();

    await person.press(within(open).getByRole('button', { name: 'Show checks' }));
    expect(await within(open).findByText('Better, keep practising')).toBeOnTheScreen();
  });

  it('tells a student when nothing is recorded', async () => {
    await openSignedIn('student', '/student/mistakes', {
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: AISHA } },
      [`GET /students/${AISHA}/mistakes`]: page([]),
      'GET /quran/surahs': { status: 200, body: surahs },
    });
    expect(await screen.findByText('No mistakes recorded')).toBeOnTheScreen();
  });
});
