import { screen, userEvent, waitFor, within } from '@testing-library/react-native';

import { addDays, addMonths, monthStart, todayIso } from '@/utils/dates';

import { openSignedIn, user, type Call, type Route } from './appHarness';
import { book, bookPages } from './bookFixtures';

const AISHA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';
const CHAND = '33333333-3333-4333-8333-333333333333';
const TODAY = todayIso();
const surahs = [
  { id: 1, name_en: 'Al-Fatiha', name_ar: 'الفاتحة', ayah_count: 7 },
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

type Mark = { status: string | null; remarks?: string | null };

function classRow(id: string, name: string, mark: Mark = { status: null }) {
  return {
    student_id: id,
    full_name: name,
    student_status: 'active',
    status: mark.status,
    remarks: mark.remarks ?? null,
  };
}

/** A fake class: GET returns the day's marks, PUT saves them. */
function fakeClass(initial: Record<string, Mark> = {}) {
  const days: Record<string, Record<string, Mark>> = { [TODAY]: { ...initial } };
  const names: [string, string][] = [
    [AISHA, 'Aisha Khan'],
    [BILAL, 'Bilal Ahmed'],
    [CHAND, 'Chand Bibi'],
  ];
  const body = (date: string) => ({
    date,
    students: names.map(([id, name]) => classRow(id, name, days[date]?.[id])),
  });
  return {
    days,
    routes: {
      'GET /subjects': { status: 200, body: [hifz, qaida] },
      'GET /quran/surahs': { status: 200, body: surahs },
      'GET /attendance': (call: Call) => ({ status: 200, body: body(call.query.get('date')!) }),
      'PUT /attendance': (call: Call) => {
        const date = call.query.get('date')!;
        for (const r of (call.body as { records: { student_id: string; status: string }[] })
          .records) {
          days[date] = { ...days[date], [r.student_id]: { status: r.status } };
        }
        return { status: 200, body: body(date) };
      },
      'POST /progress/bulk': { status: 201, body: { items: [] } },
    } as Record<string, Route>,
  };
}

const row = (id: string) => screen.getByTestId(`attendance-${id}`);

describe('Today: attendance (MU-023)', () => {
  it('marks the class and saves every mark together', async () => {
    const fake = fakeClass({ [CHAND]: { status: 'excused', remarks: 'Travelling' } });
    const calls = await openSignedIn('muallim', '/muallim/today', fake.routes);
    const person = userEvent.setup();

    expect(await screen.findByText('1 of 3 marked')).toBeOnTheScreen();
    expect(within(row(CHAND)).getByRole('radio', { name: 'Excused' })).toBeSelected();
    await person.press(screen.getByRole('button', { name: 'All present' }));
    await person.press(within(row(BILAL)).getByRole('radio', { name: 'Late' }));
    await person.press(within(row(CHAND)).getByRole('radio', { name: 'Excused' }));
    expect(screen.getByText('3 of 3 marked')).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Save attendance' }));

    expect(await screen.findByText('Attendance saved for 3 students.')).toBeOnTheScreen();
    const put = calls.find((c) => c.method === 'PUT');
    expect(put?.query.get('date')).toBe(TODAY);
    expect(put?.body).toEqual({
      records: [
        { student_id: AISHA, status: 'present', remarks: null },
        { student_id: BILAL, status: 'late', remarks: null },
        { student_id: CHAND, status: 'excused', remarks: 'Travelling' },
      ],
    });
    expect(within(row(BILAL)).getByRole('radio', { name: 'Late' })).toBeSelected();
  });

  it('asks for at least one mark and shows row errors from the server', async () => {
    const fake = fakeClass();
    await openSignedIn('muallim', '/muallim/today', {
      ...fake.routes,
      'PUT /attendance': {
        status: 422,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'The attendance could not be saved.',
            details: [{ field: 'records.1.student_id', issue: 'Bilal Ahmed is archived.' }],
            request_id: null,
          },
        },
      },
    });
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Save attendance' }));
    expect(screen.getByText('Mark at least one student.')).toBeOnTheScreen();

    await person.press(within(row(AISHA)).getByRole('radio', { name: 'Present' }));
    await person.press(within(row(BILAL)).getByRole('radio', { name: 'Absent' }));
    await person.press(screen.getByRole('button', { name: 'Save attendance' }));

    expect(await within(row(BILAL)).findByText('Bilal Ahmed is archived.')).toBeOnTheScreen();
    expect(within(row(AISHA)).queryByRole('alert')).toBeNull();
    expect(screen.getByText('The attendance could not be saved.')).toBeOnTheScreen();
  });

  it('moves to earlier days but not into the future', async () => {
    const fake = fakeClass();
    const calls = await openSignedIn('muallim', '/muallim/today', fake.routes);
    const person = userEvent.setup();
    expect(await screen.findByRole('button', { name: 'Next day' })).toBeDisabled();

    await person.press(screen.getByRole('button', { name: 'Previous day' }));

    await waitFor(() =>
      expect(calls.some((c) => c.query.get('date') === addDays(TODAY, -1))).toBe(true),
    );
    expect(screen.getByRole('button', { name: 'Next day' })).toBeEnabled();
  });
});

describe('Today: lessons for several students (MU-021)', () => {
  async function openLessons(fake: ReturnType<typeof fakeClass>, routes = {}) {
    const calls = await openSignedIn('muallim', '/muallim/today', { ...fake.routes, ...routes });
    const person = userEvent.setup();
    await person.press(await screen.findByRole('radio', { name: 'Lessons' }));
    await person.press(await screen.findByRole('radio', { name: 'Hifz' }));
    return { calls, person };
  }

  it('records filled rows in one request and leaves out absent students', async () => {
    const fake = fakeClass({ [CHAND]: { status: 'absent' } });
    const { calls, person } = await openLessons(fake);

    expect(screen.getByText('1 absent or excused students are not listed.')).toBeOnTheScreen();
    expect(screen.queryByText('Chand Bibi')).toBeNull();
    await person.press(screen.getByRole('button', { name: 'Surah, Aisha Khan: none chosen' }));
    await person.press(await screen.findByRole('button', { name: '78 An-Naba' }));
    await person.type(screen.getByLabelText('From ayah, Aisha Khan'), '1');
    await person.type(screen.getByLabelText('To ayah, Aisha Khan'), '16');
    await person.press(
      within(screen.getByTestId(`lesson-${AISHA}`)).getByRole('radio', { name: '5' }),
    );
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));

    expect(await screen.findByText('1 lessons saved.')).toBeOnTheScreen();
    expect(calls.find((c) => c.path.endsWith('/progress/bulk'))?.body).toEqual({
      entries: [
        expect.objectContaining({
          student_id: AISHA,
          subject_id: hifz.id,
          entry_date: TODAY,
          lesson_type: 'sabaq',
          surah_from: 78,
          surah_to: 78,
          ayah_from: 1,
          ayah_to: 16,
          quality_rating: 5,
        }),
      ],
    });
    expect(screen.getByLabelText('To ayah, Aisha Khan')).toHaveDisplayValue('');
  });

  it('fills a row from the Quran, across two surahs, from where the student stopped (MU-068)', async () => {
    const fake = fakeClass();
    const { calls, person } = await openLessons(fake, {
      [`GET /students/${AISHA}/progress/summary`]: {
        status: 200,
        body: [
          {
            subject: { id: hifz.id, name: 'Hifz', kind: 'hifz' },
            latest: { surah_from: 78, ayah_from: 31, surah_to: 78, ayah_to: 38 },
            entries_last_30_days: 1,
            average_rating_last_30_days: null,
          },
        ],
      },
    });
    await person.press(screen.getByRole('button', { name: 'Choose in the Quran, Aisha Khan' }));
    await person.press(await screen.findByRole('button', { name: 'An-Naba, ayah 39' }));
    await person.press(screen.getByRole('button', { name: 'Next surah' }));
    await person.press(screen.getByRole('button', { name: 'Surah 79, ayah 3' }));
    await person.press(screen.getByRole('button', { name: 'Use this portion' }));

    const aisha = screen.getByTestId(`lesson-${AISHA}`);
    expect(await within(aisha).findByText('Until Surah 79, ayah 3')).toBeOnTheScreen();
    expect(within(aisha).getByLabelText('From ayah, Aisha Khan')).toHaveDisplayValue('39');
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));
    expect(await screen.findByText('1 lessons saved.')).toBeOnTheScreen();
    expect(calls.find((c) => c.path.endsWith('/progress/bulk'))?.body).toEqual({
      entries: [
        expect.objectContaining({
          student_id: AISHA,
          surah_from: 78,
          ayah_from: 39,
          surah_to: 79,
          ayah_to: 3,
        }),
      ],
    });
  });

  it("marks the class in the subject's book, each student on their own pages (MU-070)", async () => {
    const fake = fakeClass();
    const calls = await openSignedIn('muallim', '/muallim/today', {
      ...fake.routes,
      'GET /books': { status: 200, body: [book()] },
      'GET /books/book-qaida': { status: 200, body: bookPages() },
      [`GET /students/${AISHA}/progress/summary`]: { status: 200, body: [] },
    });
    const person = userEvent.setup();
    await person.press(await screen.findByRole('radio', { name: 'Lessons' }));
    await person.press(await screen.findByRole('radio', { name: 'Noorani Qaida' }));
    expect(screen.getByRole('radio', { name: 'Pages' })).toBeSelected();
    expect(screen.getByRole('radio', { name: 'Qaida, Madani print' })).toBeSelected();

    await person.press(screen.getByRole('button', { name: 'Choose in the book, Aisha Khan' }));
    await person.press(await screen.findByRole('button', { name: 'Page 2' }));
    await person.press(screen.getByRole('button', { name: 'Use these pages' }));
    const aisha = screen.getByTestId(`lesson-${AISHA}`);
    expect(await within(aisha).findByLabelText('From page, Aisha Khan')).toHaveDisplayValue('2');
    await person.type(screen.getByLabelText('From page, Bilal Ahmed'), '7');
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));

    expect(await screen.findByText('2 lessons saved.')).toBeOnTheScreen();
    const entries = (
      calls.find((c) => c.path.endsWith('/progress/bulk'))?.body as { entries: object[] }
    ).entries;
    expect(entries).toEqual([
      expect.objectContaining({
        student_id: AISHA,
        book_id: 'book-qaida',
        page_from: 2,
        page_to: 2,
      }),
      expect.objectContaining({ student_id: BILAL, book_id: 'book-qaida', page_from: 7 }),
    ]);
  });

  it('drops the second surah when the ayahs are typed again (MU-068)', async () => {
    const fake = fakeClass();
    const { person } = await openLessons(fake);
    await person.press(screen.getByRole('button', { name: 'Choose in the Quran, Aisha Khan' }));
    await person.press(await screen.findByRole('button', { name: 'Al-Fatiha, ayah 7' }));
    await person.press(screen.getByRole('button', { name: 'Next surah' }));
    await person.press(screen.getByRole('button', { name: 'Surah 2, ayah 2' }));
    await person.press(screen.getByRole('button', { name: 'Use this portion' }));
    expect(await screen.findByText('Until Surah 2, ayah 2')).toBeOnTheScreen();
    await person.clear(screen.getByLabelText('To ayah, Aisha Khan'));
    await person.type(screen.getByLabelText('To ayah, Aisha Khan'), '7');
    expect(screen.queryByText(/^Until /)).toBeNull();
  });

  it('checks each row before sending and names the student', async () => {
    const fake = fakeClass();
    const { calls, person } = await openLessons(fake);
    await person.press(screen.getByRole('button', { name: 'Surah, Bilal Ahmed: none chosen' }));
    await person.press(await screen.findByRole('button', { name: '1 Al-Fatiha' }));
    await person.type(screen.getByLabelText('From ayah, Bilal Ahmed'), '1');
    await person.type(screen.getByLabelText('To ayah, Bilal Ahmed'), '9');
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));

    expect(
      within(screen.getByTestId(`lesson-${BILAL}`)).getByText('Enter an ayah from 1 to 7.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Some lessons need fixing. Nothing was saved.')).toBeOnTheScreen();
    expect(calls.some((c) => c.path.endsWith('/progress/bulk'))).toBe(false);
  });

  it('puts server errors on the right student', async () => {
    const fake = fakeClass();
    const { person } = await openLessons(fake, {
      'POST /progress/bulk': {
        status: 422,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'No lessons were saved.',
            details: [{ field: 'entries.1.subject_id', issue: 'This subject is not active.' }],
            request_id: null,
          },
        },
      },
    });
    await person.press(screen.getByRole('radio', { name: 'Description' }));
    await person.type(screen.getByLabelText('What was covered, Aisha Khan'), 'Dua for parents');
    await person.type(screen.getByLabelText('What was covered, Chand Bibi'), 'Dua after wudu');
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));

    expect(
      await within(screen.getByTestId(`lesson-${CHAND}`)).findByText('This subject is not active.'),
    ).toBeOnTheScreen();
    expect(within(screen.getByTestId(`lesson-${AISHA}`)).queryByRole('alert')).toBeNull();
  });

  it('uses lesson numbers for Qaida and asks for at least one row', async () => {
    const fake = fakeClass();
    const { calls, person } = await openLessons(fake);
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));
    expect(screen.getByText('Enter at least one lesson.')).toBeOnTheScreen();

    await person.press(screen.getByRole('radio', { name: 'Noorani Qaida' }));
    await person.type(screen.getByLabelText('Lesson number, Bilal Ahmed'), '12');
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));

    await screen.findByText('1 lessons saved.');
    expect(calls.find((c) => c.path.endsWith('/progress/bulk'))?.body).toEqual({
      entries: [expect.objectContaining({ student_id: BILAL, book_lesson: 12, surah_from: null })],
    });
  });
});

describe('attendance by month (MU-023, MU-025)', () => {
  const thisMonth = monthStart(TODAY);
  const lastMonth = addMonths(TODAY, -1);
  const month = (from: string) => ({
    student_id: AISHA,
    date_from: from,
    date_to: from,
    days:
      from === thisMonth
        ? [
            { date: thisMonth, status: 'present', remarks: null },
            { date: addDays(thisMonth, 1), status: 'absent', remarks: 'Unwell' },
          ]
        : [{ date: lastMonth, status: 'late', remarks: null }],
    summary:
      from === thisMonth
        ? { present: 1, absent: 1, late: 0, excused: 0, marked: 2, rate: 50 }
        : { present: 0, absent: 0, late: 1, excused: 0, marked: 1, rate: 100 },
  });
  const attendance = {
    [`GET /students/${AISHA}/attendance`]: (call: Call) => ({
      status: 200,
      body: month(call.query.get('from')!),
    }),
  };

  it("shows a parent the selected child's month, letters and rate", async () => {
    const calls = await openSignedIn('parent', '/parent/attendance', {
      'GET /auth/me': {
        status: 200,
        body: {
          ...user('parent'),
          children: [{ id: AISHA, full_name: 'Aisha Khan', status: 'active' }],
        },
      },
      ...attendance,
    });
    const person = userEvent.setup();

    const first = await screen.findByTestId(`day-${thisMonth}`);
    expect(within(first).getByText('P')).toBeOnTheScreen();
    for (const weekday of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      // MU-067: from the strings (the header is hidden from screen readers)
      expect(screen.getByText(weekday, { includeHiddenElements: true })).toBeOnTheScreen();
    }
    expect(screen.getByTestId(`day-${addDays(thisMonth, 1)}`)).toHaveProp(
      'accessibilityLabel',
      expect.stringMatching(/: Absent$/),
    );
    expect(screen.getByText('Present 1 · Absent 1 · Late 0 · Excused 0')).toBeOnTheScreen();
    expect(screen.getByText('Attendance 50%')).toBeOnTheScreen();
    expect(screen.getByText(/· Absent · Unwell$/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();

    await person.press(screen.getByRole('button', { name: 'Previous month' }));

    expect(await screen.findByText('Attendance 100%')).toBeOnTheScreen();
    expect(within(screen.getByTestId(`day-${lastMonth}`)).getByText('L')).toBeOnTheScreen();
    expect(calls.some((c) => c.query.get('from') === lastMonth)).toBe(true);
  });

  it('explains when nothing is marked', async () => {
    await openSignedIn('parent', '/parent/attendance', {
      'GET /auth/me': {
        status: 200,
        body: {
          ...user('parent'),
          children: [{ id: AISHA, full_name: 'Aisha Khan', status: 'active' }],
        },
      },
      [`GET /students/${AISHA}/attendance`]: {
        status: 200,
        body: {
          ...month(thisMonth),
          days: [],
          summary: { present: 0, absent: 0, late: 0, excused: 0, marked: 0, rate: null },
        },
      },
    });
    expect(await screen.findByText('No attendance marked this month.')).toBeOnTheScreen();
  });

  it('lets the Muallim open a student month from the student screen', async () => {
    await openSignedIn('muallim', `/muallim/students/${AISHA}`, {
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
      [`GET /students/${AISHA}/revisions`]: {
        status: 200,
        body: { items: [], total: 0, limit: 3, offset: 0 },
      },
      [`GET /students/${AISHA}/mistakes`]: {
        status: 200,
        body: { items: [], total: 0, limit: 3, offset: 0 },
      },
      [`GET /students/${AISHA}/homework`]: {
        status: 200,
        body: { items: [], total: 0, limit: 3, offset: 0 },
      },
      [`GET /students/${AISHA}/progress`]: {
        status: 200,
        body: { items: [], total: 0, limit: 3, offset: 0 },
      },
      'GET /quran/surahs': { status: 200, body: surahs },
      ...attendance,
    });
    const section = await screen.findByTestId('student-attendance');
    expect(
      await within(section).findByText(
        'Attendance 50% · Present 1 · Absent 1 · Late 0 · Excused 0',
      ),
    ).toBeOnTheScreen();

    await userEvent
      .setup()
      .press(within(section).getByRole('button', { name: 'View attendance by month' }));

    expect(await screen.findByTestId('student-attendance-month')).toBeOnTheScreen();
    expect(await screen.findByText('Attendance 50%')).toBeOnTheScreen();
  });
});
