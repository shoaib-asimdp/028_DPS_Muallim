import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { openSignedIn, user, type Call, type Route } from './appHarness';
import { book, bookPages } from './bookFixtures';

const STUDENT = '11111111-1111-4111-8111-111111111111';
const surahs = [
  { id: 1, name_en: 'Al-Fatiha', name_ar: 'الفاتحة', ayah_count: 7 },
  { id: 2, name_en: 'Al-Baqarah', name_ar: 'البقرة', ayah_count: 286 },
  { id: 78, name_en: 'An-Naba', name_ar: 'النبأ', ayah_count: 40 },
];
const hifz = { id: 'sub-hifz', name: 'Hifz', kind: 'hifz', sort_order: 1, is_active: true };
const qaida = {
  id: 'sub-qaida',
  name: 'Noorani Qaida',
  kind: 'qaida',
  sort_order: 2,
  is_active: true,
};
const student = {
  id: STUDENT,
  full_name: 'Aisha Khan',
  enrolled_on: '2026-01-10',
  status: 'active',
  left_on: null,
  muallim_notes: null,
  has_login: false,
  login: null,
  created_at: '2026-01-10T08:00:00Z',
  updated_at: '2026-01-10T08:00:00Z',
};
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

type Entry = { id: string; voided_at: string | null; [key: string]: unknown };

function entry(id: string, overrides: Record<string, unknown> = {}): Entry {
  return {
    ...portion,
    id,
    student_id: STUDENT,
    subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
    entry_date: '2026-03-14',
    lesson_type: 'sabaq',
    surah_from: 2,
    ayah_from: 1,
    surah_to: 2,
    ayah_to: 5,
    quality_rating: 4,
    outcome: 'completed',
    remarks: 'Good. ما شاء الله',
    created_at: '2026-03-14T08:00:00Z',
    voided_at: null,
    void_reason: null,
    recorded_by: 'm',
    updated_at: '2026-03-14T08:00:00Z',
    ...overrides,
  };
}

const page = (items: unknown[], total = items.length, offset = 0) => ({
  status: 200,
  body: { items, total, limit: 30, offset },
});

const reference: Record<string, Route> = {
  'GET /quran/surahs': { status: 200, body: surahs },
  'GET /subjects': { status: 200, body: [hifz, qaida] },
};

/** A fake backend for one student's lessons that keeps what is recorded. */
function fakeLessons(initial: Entry[]) {
  let entries = [...initial];
  return {
    get entries() {
      return entries;
    },
    routes: {
      ...reference,
      [`GET /students/${STUDENT}`]: { status: 200, body: student },
      [`GET /students/${STUDENT}/parents`]: { status: 200, body: [] },
      [`GET /students/${STUDENT}/revisions`]: {
        status: 200,
        body: { items: [], total: 0, limit: 3, offset: 0 },
      },
      [`GET /students/${STUDENT}/mistakes`]: {
        status: 200,
        body: { items: [], total: 0, limit: 3, offset: 0 },
      },
      [`GET /students/${STUDENT}/homework`]: {
        status: 200,
        body: { items: [], total: 0, limit: 3, offset: 0 },
      },
      [`GET /students/${STUDENT}/attendance`]: {
        status: 200,
        body: {
          student_id: STUDENT,
          date_from: '2026-12-01',
          date_to: '2026-12-31',
          days: [],
          summary: { present: 0, absent: 0, late: 0, excused: 0, marked: 0, rate: null },
        },
      },
      [`GET /students/${STUDENT}/progress`]: (call: Call) => {
        const limit = Number(call.query.get('limit'));
        const visible = entries.filter(
          (e) => call.query.get('include_voided') === 'true' || !e.voided_at,
        );
        return page(visible.slice(0, limit), visible.length);
      },
      [`POST /students/${STUDENT}/progress`]: (call: Call) => {
        const created = entry(`e${entries.length + 1}`, call.body as Record<string, unknown>);
        entries = [created, ...entries];
        return { status: 201, body: created };
      },
      ...Object.fromEntries(
        ['e1', 'e2'].flatMap((id) => [
          [
            `GET /students/${STUDENT}/progress/${id}`,
            () => ({ status: 200, body: entries.find((e) => e.id === id) }),
          ],
          [
            `PATCH /students/${STUDENT}/progress/${id}`,
            (call: Call) => {
              entries = entries.map((e) => (e.id === id ? { ...e, ...(call.body as object) } : e));
              return { status: 200, body: entries.find((e) => e.id === id) };
            },
          ],
          [
            `POST /students/${STUDENT}/progress/${id}/void`,
            (call: Call) => {
              const reason = (call.body as { reason: string }).reason;
              entries = entries.map((e) =>
                e.id === id ? { ...e, voided_at: '2026-03-15T08:00:00Z', void_reason: reason } : e,
              );
              return { status: 200, body: entries.find((e) => e.id === id) };
            },
          ],
        ]),
      ),
      'GET /audit-logs': {
        status: 200,
        body: [
          {
            id: 2,
            action: 'update',
            actor_name: 'Test Person',
            created_at: '2026-03-15T08:00:00Z',
            changes: { before: { ayah_to: 3 }, after: { ayah_to: 5 } },
          },
          {
            id: 1,
            action: 'create',
            actor_name: 'Test Person',
            created_at: '2026-03-14T08:00:00Z',
            changes: { after: {} },
          },
        ],
      },
    } as Record<string, Route>,
  };
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Muallim records lessons (MU-020)', () => {
  it('shows the latest lessons on the student screen', async () => {
    const lessons = fakeLessons(
      ['e1', 'e2', 'e3', 'e4'].map((id, i) => entry(id, { ayah_from: i + 1, ayah_to: i + 2 })),
    );
    await openSignedIn('muallim', `/muallim/students/${STUDENT}`, lessons.routes);

    const section = await screen.findByTestId('student-lessons');
    expect(await within(section).findByText('Al-Baqarah 1–2')).toBeOnTheScreen();
    expect(within(section).getAllByTestId(/^progress-/)).toHaveLength(3);
    expect(within(section).getByRole('button', { name: 'All lessons (4)' })).toBeOnTheScreen();
  });

  it('records a sabaq with a surah, ayahs, rating and Arabic remarks', async () => {
    const lessons = fakeLessons([]);
    const calls = await openSignedIn('muallim', `/muallim/students/${STUDENT}`, lessons.routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Record lesson' }));
    await screen.findByTestId('record-lesson');

    await person.press(await screen.findByRole('radio', { name: 'Hifz' }));
    await person.press(screen.getByRole('button', { name: 'Surah: none chosen' }));
    await person.type(await screen.findByLabelText('Search surahs by name or number'), 'baq');
    expect(screen.queryByRole('button', { name: '1 Al-Fatiha' })).toBeNull();
    await person.press(screen.getByRole('button', { name: '2 Al-Baqarah' }));
    await person.type(screen.getByLabelText('From ayah'), '6');
    await person.type(screen.getByLabelText('To ayah'), '10');
    await person.press(screen.getByRole('radio', { name: '5' }));
    await person.type(screen.getByLabelText('Remarks (Optional)'), 'ممتاز');
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));

    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
    expect(await screen.findByText('Al-Baqarah 6–10')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      ...portion,
      subject_id: hifz.id,
      entry_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      lesson_type: 'sabaq',
      outcome: 'completed',
      quality_rating: 5,
      remarks: 'ممتاز',
      surah_from: 2,
      surah_to: 2,
      ayah_from: 6,
      ayah_to: 10,
      book_id: null,
    });
  });

  it('checks the portion before sending', async () => {
    const lessons = fakeLessons([]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${STUDENT}/progress/new`,
      lessons.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Save lesson' }));
    expect(screen.getByText('Choose a subject.')).toBeOnTheScreen();
    expect(screen.getByText('Choose the surah.')).toBeOnTheScreen();

    await person.press(screen.getByRole('radio', { name: 'Hifz' }));
    await person.press(screen.getByRole('button', { name: 'Surah: none chosen' }));
    await person.press(await screen.findByRole('button', { name: '1 Al-Fatiha' }));
    await person.type(screen.getByLabelText('From ayah'), '5');
    await person.type(screen.getByLabelText('To ayah'), '8');
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));

    expect(screen.getByText('Enter an ayah from 1 to 7.')).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('measures a Qaida lesson by lesson number', async () => {
    const lessons = fakeLessons([]);
    const calls = await openSignedIn('muallim', `/muallim/students/${STUDENT}`, lessons.routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Record lesson' }));

    await person.press(await screen.findByRole('radio', { name: 'Noorani Qaida' }));
    await person.type(screen.getByLabelText('Lesson number'), '7');
    await person.press(screen.getByRole('radio', { name: 'Repeat' }));
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));

    expect(await screen.findByText('Lesson 7')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      subject_id: qaida.id,
      book_lesson: 7,
      surah_from: null,
      outcome: 'repeat',
    });
  });

  it('shows server problems on the fields', async () => {
    const lessons = fakeLessons([]);
    await openSignedIn('muallim', `/muallim/students/${STUDENT}/progress/new`, {
      ...lessons.routes,
      [`POST /students/${STUDENT}/progress`]: {
        status: 422,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'The lesson could not be recorded.',
            details: [{ field: 'entry_date', issue: 'The lesson date cannot be in the future.' }],
            request_id: null,
          },
        },
      },
    });
    const person = userEvent.setup();
    await person.press(await screen.findByRole('radio', { name: 'Hifz' }));
    await person.press(screen.getByRole('radio', { name: 'Description' }));
    await person.type(screen.getByLabelText('What was covered'), 'Revision of juz 30');
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));

    expect(await screen.findByText('The lesson date cannot be in the future.')).toBeOnTheScreen();
    expect(screen.getByText('The lesson could not be recorded.')).toBeOnTheScreen();
  });
});

describe('choosing the portion in the Quran (MU-068)', () => {
  const summary = (latest: Entry) => ({
    [`GET /students/${STUDENT}/progress/summary`]: {
      status: 200,
      body: [
        {
          subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
          latest,
          entries_last_30_days: 1,
          average_rating_last_30_days: 4,
        },
      ],
    },
  });

  async function openLessonForm(routes: Record<string, Route>) {
    const calls = await openSignedIn('muallim', `/muallim/students/${STUDENT}`, routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Record lesson' }));
    await screen.findByTestId('record-lesson');
    await person.press(await screen.findByRole('radio', { name: 'Hifz' }));
    return { calls, person };
  }

  it('opens after where the student stopped, and saves the tapped ayahs', async () => {
    const lessons = fakeLessons([]);
    const { calls, person } = await openLessonForm({
      ...lessons.routes,
      ...summary(entry('e0', { ayah_from: 1, ayah_to: 5 })),
    });

    await person.press(screen.getByRole('button', { name: 'Choose in the Quran' }));
    // The last lesson ended at Al-Baqarah 5: the reader opens at 6, with two ayahs before it.
    expect(await screen.findByRole('heading', { name: 'Al-Baqarah' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Al-Baqarah, ayah 4')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Al-Baqarah, ayah 3')).toBeNull();
    await person.press(screen.getByRole('button', { name: 'Al-Baqarah, ayah 6' }));
    await person.press(screen.getByRole('button', { name: 'Al-Baqarah, ayah 12' }));
    await person.press(screen.getByRole('button', { name: 'Use this portion' }));

    expect(await screen.findByDisplayValue('6')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('12')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Surah: 2 Al-Baqarah' })).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));
    await screen.findByTestId('student-detail');
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      surah_from: 2,
      ayah_from: 6,
      surah_to: 2,
      ayah_to: 12,
    });
  });

  it('opens at the ayahs already typed, and fills pages when measured in pages', async () => {
    const lessons = fakeLessons([]);
    const { calls, person } = await openLessonForm(lessons.routes);
    await person.press(screen.getByRole('radio', { name: 'Pages' }));
    await person.press(screen.getByRole('button', { name: 'Choose in the Quran' }));
    // Nothing typed and no earlier lesson: Al-Fatiha.
    expect(await screen.findByRole('heading', { name: 'Al-Fatiha' })).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Next surah' }));
    await person.press(screen.getByRole('button', { name: 'Al-Baqarah, ayah 1' }));
    await person.press(screen.getByRole('button', { name: 'Al-Baqarah, ayah 6' }));
    await person.press(screen.getByRole('button', { name: 'Use this portion' }));
    expect(await screen.findByDisplayValue('2')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('3')).toBeOnTheScreen();
    expect(calls.some((c) => c.path.endsWith('/progress/summary'))).toBe(true);
  });

  it('changes nothing when cancelled', async () => {
    const lessons = fakeLessons([]);
    const { person } = await openLessonForm(lessons.routes);
    await person.press(screen.getByRole('button', { name: 'Choose in the Quran' }));
    await person.press(await screen.findByRole('button', { name: 'Al-Fatiha, ayah 2' }));
    await person.press(
      within(screen.getByTestId('quran-pick-bar')).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByTestId('quran-reader')).toBeNull());
    expect(screen.getByRole('button', { name: 'Surah: none chosen' })).toBeOnTheScreen();
  });

  it('lets a parent open a lesson in the Quran, highlighted', async () => {
    await openSignedIn('parent', '/parent/progress', {
      ...reference,
      'GET /auth/me': {
        status: 200,
        body: { ...user('parent'), children: [{ id: STUDENT, full_name: 'Aisha Khan' }] },
      },
      [`GET /students/${STUDENT}/progress`]: page([
        entry('e1', { surah_from: 78, ayah_from: 1, surah_to: 78, ayah_to: 16 }),
        entry('e2', { ...portion, book_lesson: 4 }),
      ]),
    });
    const card = await screen.findByTestId('progress-e1');
    expect(within(screen.getByTestId('progress-e2')).queryByText('Open in the Quran')).toBeNull();
    await userEvent.setup().press(within(card).getByRole('button', { name: 'Open in the Quran' }));

    expect(await screen.findByTestId('quran-screen')).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'An-Naba' })).toBeOnTheScreen();
    expect(screen.getByLabelText('An-Naba, ayah 1')).toBeSelected();
    expect(screen.getByLabelText('An-Naba, ayah 12')).toBeSelected();
    expect(screen.queryByRole('button', { name: 'Use this portion' })).toBeNull();
  });
});

describe('marking a lesson in a book (MU-070)', () => {
  const books: Record<string, Route> = {
    'GET /books': { status: 200, body: [book()] },
    'GET /books/book-qaida': { status: 200, body: bookPages() },
  };

  async function openQaidaLesson(routes: Record<string, Route>) {
    const calls = await openSignedIn('muallim', `/muallim/students/${STUDENT}`, routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Record lesson' }));
    await screen.findByTestId('record-lesson');
    await person.press(await screen.findByRole('radio', { name: 'Noorani Qaida' }));
    return { calls, person };
  }

  it("starts a subject with a book in that book's pages, after where the student stopped", async () => {
    const lessons = fakeLessons([]);
    const { calls, person } = await openQaidaLesson({
      ...lessons.routes,
      ...books,
      [`GET /students/${STUDENT}/progress/summary`]: {
        status: 200,
        body: [
          {
            subject: { id: qaida.id, name: qaida.name, kind: 'qaida' },
            latest: entry('e0', {
              ...portion,
              book: { id: 'book-qaida', title: 'Qaida, Madani print' },
              page_from: 3,
              page_to: 4,
            }),
            entries_last_30_days: 1,
            average_rating_last_30_days: null,
          },
        ],
      },
    });
    expect(screen.getByRole('radio', { name: 'Pages' })).toBeSelected();
    expect(screen.getByRole('radio', { name: 'Qaida, Madani print' })).toBeSelected();
    expect(screen.queryByRole('button', { name: 'Choose in the Quran' })).toBeNull();

    await person.press(screen.getByRole('button', { name: 'Choose in the book' }));
    // The last lesson ended on page 4: the book opens at page 5.
    expect(await screen.findByLabelText('Page 5')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Page 1')).toBeNull();
    await person.press(screen.getByRole('button', { name: 'Page 6' }));
    await person.press(screen.getByRole('button', { name: 'Page 5' }));
    expect(screen.getByTestId('book-selection')).toHaveTextContent('Pages 5–6');
    await person.press(screen.getByRole('button', { name: 'Use these pages' }));

    expect(await screen.findByDisplayValue('5')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('6')).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));
    await screen.findByTestId('student-detail');
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      subject_id: qaida.id,
      book_id: 'book-qaida',
      page_from: 5,
      page_to: 6,
      book_lesson: null,
    });
  });

  it("checks the Quran's 604 pages only when no book is chosen", async () => {
    const lessons = fakeLessons([]);
    const { calls, person } = await openQaidaLesson({ ...lessons.routes, ...books });
    await person.press(screen.getByRole('radio', { name: 'Quran (Mushaf)' }));
    expect(screen.getByRole('button', { name: 'Choose in the Quran' })).toBeOnTheScreen();
    await person.type(screen.getByLabelText('From page'), '700');
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));
    expect(await screen.findByText('Enter a page from 1 to 604.')).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await person.press(screen.getByRole('radio', { name: 'Qaida, Madani print' }));
    await person.press(screen.getByRole('button', { name: 'Save lesson' }));
    await screen.findByTestId('student-detail');
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      book_id: 'book-qaida',
      page_from: 700,
    });
  });
});

describe('correcting a lesson (MU-022)', () => {
  it('shows the entry with Arabic surah name, rating and history', async () => {
    const lessons = fakeLessons([entry('e1')]);
    await openSignedIn('muallim', `/muallim/students/${STUDENT}/progress/e1`, lessons.routes);

    expect(await screen.findByText('Al-Baqarah 1–5')).toBeOnTheScreen();
    const arabic = screen.getByText('البقرة');
    expect(StyleSheet.flatten(arabic.props.style)).toMatchObject({
      writingDirection: 'rtl',
      textAlign: 'right',
      fontFamily: 'NotoNaskhArabic_400Regular',
    });
    expect(screen.getByLabelText('Rated 4 out of 5')).toBeOnTheScreen();
    expect(
      await screen.findByText('15 Mar 2026 · changed last ayah · Test Person'),
    ).toBeOnTheScreen();
    expect(screen.getByText('14 Mar 2026 · recorded · Test Person')).toBeOnTheScreen();
  });

  it('edits an entry from its screen', async () => {
    const lessons = fakeLessons([entry('e1')]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${STUDENT}/progress/e1`,
      lessons.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Edit' }));
    await screen.findByTestId('edit-lesson');
    expect(screen.getByLabelText('To ayah')).toHaveDisplayValue('5');

    await person.clear(screen.getByLabelText('To ayah'));
    await person.type(screen.getByLabelText('To ayah'), '7');
    await person.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByTestId('lesson-entry')).toBeOnTheScreen();
    expect(await screen.findByText('Al-Baqarah 1–7')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({
      ayah_to: 7,
      ayah_from: 1,
      surah_from: 2,
      remarks: 'Good. ما شاء الله',
    });
  });

  it('voids an entry only with a reason', async () => {
    const lessons = fakeLessons([entry('e1')]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${STUDENT}/progress/e1`,
      lessons.routes,
    );
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Void entry' }));
    await person.press(screen.getByRole('button', { name: 'Void this entry' }));
    expect(screen.getByText('Give a reason for voiding.')).toBeOnTheScreen();

    await person.type(
      screen.getByLabelText('Reason for voiding'),
      'Recorded for the wrong student',
    );
    await person.press(screen.getByRole('button', { name: 'Void this entry' }));

    expect(await screen.findByText('Voided')).toBeOnTheScreen();
    expect(screen.getByText('Recorded for the wrong student')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(calls.find((c) => c.path.endsWith('/void'))?.body).toEqual({
      reason: 'Recorded for the wrong student',
    });
  });

  it('shows voided entries in the full list only on request', async () => {
    const lessons = fakeLessons([
      entry('e1'),
      entry('e2', { voided_at: '2026-03-15T08:00:00Z', void_reason: 'dup', ayah_to: 9 }),
    ]);
    const calls = await openSignedIn(
      'muallim',
      `/muallim/students/${STUDENT}/progress`,
      lessons.routes,
    );
    expect(await screen.findByText('Al-Baqarah 1–5')).toBeOnTheScreen();
    expect(screen.queryByText('Al-Baqarah 1–9')).toBeNull();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Show voided entries' }));

    expect(await screen.findByText('Al-Baqarah 1–9')).toBeOnTheScreen();
    expect(screen.getByText('Voided')).toBeOnTheScreen();
    expect(calls.some((c) => c.query.get('include_voided') === 'true')).toBe(true);
  });
});

describe('parent Progress tab (MU-024)', () => {
  const parentMe = (children: unknown[]) => ({
    'GET /auth/me': { status: 200, body: { ...user('parent'), children } },
  });

  it("lists the selected child's lessons, filterable by subject", async () => {
    const qaidaEntry = entry('e2', {
      ...portion,
      subject: { id: qaida.id, name: 'Noorani Qaida', kind: 'qaida' },
      book_lesson: 4,
      remarks: null,
    });
    const calls = await openSignedIn('parent', '/parent/progress', {
      ...reference,
      ...parentMe([{ id: STUDENT, full_name: 'Aisha Khan', status: 'active' }]),
      [`GET /students/${STUDENT}/progress`]: (call: Call) =>
        page(call.query.get('subject_id') === qaida.id ? [qaidaEntry] : [entry('e1'), qaidaEntry]),
    });

    expect(await screen.findByText('Al-Baqarah 1–5')).toBeOnTheScreen();
    expect(screen.getByText('Good. ما شاء الله')).toBeOnTheScreen();
    expect(screen.getByText('14 Mar 2026 · Sabaq · Hifz')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Noorani Qaida' }));
    await waitFor(() => expect(screen.queryByText('Al-Baqarah 1–5')).toBeNull());
    expect(screen.getByText('Lesson 4')).toBeOnTheScreen();
    expect(calls.some((c) => c.query.has('include_voided'))).toBe(false);
  });

  it('explains when no child is linked', async () => {
    await openSignedIn('parent', '/parent/progress', { ...reference, ...parentMe([]) });
    expect(await screen.findByText('No children linked yet')).toBeOnTheScreen();
  });
});

describe('student Lessons and History (MU-026, MU-027)', () => {
  const studentMe = {
    'GET /auth/me': { status: 200, body: { ...user('student'), student_id: STUDENT } },
  };

  it('shows progress per subject and the latest lessons', async () => {
    await openSignedIn('student', '/student/lessons', {
      ...reference,
      ...studentMe,
      [`GET /students/${STUDENT}/progress/summary`]: {
        status: 200,
        body: [
          {
            subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
            latest: entry('e1'),
            entries_last_30_days: 6,
            average_rating_last_30_days: 4.2,
          },
        ],
      },
      [`GET /students/${STUDENT}/progress`]: page([entry('e1')]),
    });

    const card = await screen.findByTestId('subject-progress-Hifz');
    expect(within(card).getByText('Al-Baqarah 1–5')).toBeOnTheScreen();
    expect(
      within(card).getByText('6 lessons in the last 30 days · average rating 4.2'),
    ).toBeOnTheScreen();
    expect(await screen.findByText('Good. ما شاء الله')).toBeOnTheScreen();
  });

  it('groups the history by month', async () => {
    await openSignedIn('student', '/student/lessons', {
      ...reference,
      ...studentMe,
      [`GET /students/${STUDENT}/progress/summary`]: { status: 200, body: [] },
      [`GET /students/${STUDENT}/progress`]: page([
        entry('e1', { entry_date: '2026-03-14' }),
        entry('e2', { entry_date: '2026-03-02', ayah_to: 9 }),
        entry('e3', { entry_date: '2026-02-20', ayah_to: 12 }),
      ]),
    });
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'My learning history' }));

    expect(await screen.findByTestId('student-history')).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'March 2026' })).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'February 2026' })).toBeOnTheScreen();
    expect(screen.getByText('Al-Baqarah 1–12')).toBeOnTheScreen();
  });
});
