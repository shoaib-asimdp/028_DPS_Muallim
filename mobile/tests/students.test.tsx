import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { openSignedIn, type Call, type Reply } from './appHarness';

const aisha = {
  id: '11111111-1111-4111-8111-111111111111',
  full_name: 'Aisha Khan',
  enrolled_on: '2026-01-10',
  status: 'active',
  left_on: null,
  muallim_notes: 'Needs help with makharij',
  has_login: false,
  created_at: '2026-01-10T08:00:00Z',
  updated_at: '2026-01-10T08:00:00Z',
};
const bilal = {
  ...aisha,
  id: '22222222-2222-4222-8222-222222222222',
  full_name: 'Bilal Ahmed',
  muallim_notes: null,
};

const noLessons = (id: string) => ({
  [`GET /students/${id}/progress`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${id}/revisions`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${id}/mistakes`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${id}/homework`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${id}/attendance`]: {
    status: 200,
    body: {
      student_id: id,
      date_from: '2026-12-01',
      date_to: '2026-12-31',
      days: [],
      summary: { present: 0, absent: 0, late: 0, excused: 0, marked: 0, rate: null },
    },
  },
});
const noParents = {
  [`GET /students/${aisha.id}/parents`]: { status: 200, body: [] },
  ...noLessons(aisha.id),
};

const page = (items: unknown[], total = items.length, offset = 0) => ({
  status: 200,
  body: { items, total, limit: 50, offset },
});

const validation = (field: string, issue: string): Reply => ({
  status: 422,
  body: {
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      details: [{ field, issue }],
      request_id: null,
    },
  },
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Students tab', () => {
  it('lists current students with status and enrolment date', async () => {
    const calls = await openSignedIn('muallim', '/muallim/students', {
      'GET /students': page([aisha, bilal]),
    });

    expect(await screen.findByText('Aisha Khan')).toBeOnTheScreen();
    expect(screen.getByText('Bilal Ahmed')).toBeOnTheScreen();
    expect(screen.getAllByText('Enrolled 10 Jan 2026')).toHaveLength(2);
    expect(screen.getByText('2 of 2')).toBeOnTheScreen();
    const list = calls.find((call) => call.path.startsWith('/students'));
    expect(list?.query.get('status')).toBe('current');
    expect(list?.headers.Authorization).toBe('Bearer access-token-value');
  });

  it('searches by name after typing pauses', async () => {
    const calls = await openSignedIn('muallim', '/muallim/students', {
      'GET /students': (call: Call) =>
        page(call.query.get('q') === 'bil' ? [bilal] : [aisha, bilal]),
    });
    await screen.findByText('Aisha Khan');

    await userEvent.setup().type(screen.getByLabelText('Search by name'), 'bil');

    await waitFor(() => expect(screen.queryByText('Aisha Khan')).toBeNull());
    expect(await screen.findByText('Bilal Ahmed')).toBeOnTheScreen();
    const searches = calls.filter((call) => call.query.get('q'));
    expect(searches.map((call) => call.query.get('q'))).toEqual(['bil']); // one request, not three
  });

  it('filters archived students', async () => {
    const archived = { ...bilal, status: 'left', left_on: '2026-06-30' };
    const calls = await openSignedIn('muallim', '/muallim/students', {
      'GET /students': (call: Call) =>
        page(call.query.get('status') === 'left' ? [archived] : [aisha]),
    });
    await screen.findByText('Aisha Khan');

    await userEvent.setup().press(screen.getByRole('radio', { name: 'Archived' }));

    expect(await screen.findByText('Bilal Ahmed')).toBeOnTheScreen();
    expect(screen.getAllByText('Archived')).toHaveLength(2); // the filter chip and the row's status
    expect(calls.some((call) => call.query.get('status') === 'left')).toBe(true);
  });

  it('loads more when there are more students than one page', async () => {
    const calls = await openSignedIn('muallim', '/muallim/students', {
      'GET /students': (call: Call) =>
        call.query.get('offset') === '2'
          ? page([{ ...bilal, full_name: 'Zainab' }], 3, 2)
          : page([aisha, bilal], 3),
    });
    await screen.findByText('Aisha Khan');
    expect(screen.getByText('2 of 3')).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('Zainab')).toBeOnTheScreen();
    expect(screen.getByText('3 of 3')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(
      calls.filter((call) => call.path.startsWith('/students')).map((c) => c.query.get('offset')),
    ).toEqual(['0', '2']);
  });

  it('invites adding the first student when there are none', async () => {
    await openSignedIn('muallim', '/muallim/students', { 'GET /students': page([]) });

    expect(await screen.findByText('No students yet')).toBeOnTheScreen();
  });

  it('shows an error with a retry', async () => {
    let attempts = 0;
    await openSignedIn('muallim', '/muallim/students', {
      'GET /students': () => {
        attempts += 1;
        return attempts === 1 ? new TypeError('Network request failed') : page([aisha]);
      },
    });

    expect(
      await screen.findByText("Can't reach the server. Check your connection and try again."),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Aisha Khan')).toBeOnTheScreen();
  });
});

describe('adding a student', () => {
  it('creates the student and opens their screen', async () => {
    const created = {
      ...aisha,
      id: '33333333-3333-4333-8333-333333333333',
      full_name: 'Zaid Ali',
      muallim_notes: null,
    };
    const calls = await openSignedIn('muallim', '/muallim/students/new', {
      'POST /students': { status: 201, body: created },
      'GET /students': page([created]),
      [`GET /students/${created.id}/parents`]: { status: 200, body: [] },
      ...noLessons(created.id),
    });
    await screen.findByTestId('new-student');
    const person = userEvent.setup();

    await person.type(screen.getByLabelText('Full name'), '  Zaid Ali ');
    await person.clear(screen.getByLabelText('Enrolment date'));
    await person.type(screen.getByLabelText('Enrolment date'), '2026-03-01');
    await person.press(screen.getByRole('button', { name: 'Add student' }));

    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
    expect(
      await screen.findByText('This student has no login. Older students can have their own.'),
    ).toBeOnTheScreen();
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      full_name: 'Zaid Ali',
      enrolled_on: '2026-03-01',
      muallim_notes: null,
    });
  });

  it('checks the form before sending', async () => {
    const calls = await openSignedIn('muallim', '/muallim/students/new', {});
    await screen.findByTestId('new-student');
    const person = userEvent.setup();

    await person.clear(screen.getByLabelText('Enrolment date'));
    await person.type(screen.getByLabelText('Enrolment date'), '2026-02-30');
    await person.press(screen.getByRole('button', { name: 'Add student' }));

    expect(screen.getByText('Enter the student’s name.')).toBeOnTheScreen();
    expect(screen.getByText('Enter a date like 2026-03-01.')).toBeOnTheScreen();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('shows server field errors next to the field', async () => {
    await openSignedIn('muallim', '/muallim/students/new', {
      'POST /students': validation('full_name', 'String should have at most 120 characters'),
    });
    await screen.findByTestId('new-student');
    const person = userEvent.setup();

    await person.type(screen.getByLabelText('Full name'), 'Zaid');
    await person.press(screen.getByRole('button', { name: 'Add student' }));

    expect(await screen.findByText('String should have at most 120 characters')).toBeOnTheScreen();
    expect(screen.getByTestId('new-student')).toBeOnTheScreen();
  });
});

describe('a student’s screen', () => {
  it('shows details and private notes', async () => {
    await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      ...noParents,
      [`GET /students/${aisha.id}`]: { status: 200, body: aisha },
    });

    expect(await screen.findByText('Needs help with makharij')).toBeOnTheScreen();
    expect(screen.getByText('Enrolled 10 Jan 2026')).toBeOnTheScreen();
    expect(screen.getByText('Active')).toBeOnTheScreen();
  });

  it('says so when the student does not exist', async () => {
    await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      ...noParents,
      [`GET /students/${aisha.id}`]: {
        status: 404,
        body: {
          error: {
            code: 'NOT_FOUND',
            message: 'Student not found.',
            details: [],
            request_id: null,
          },
        },
      },
    });

    expect(await screen.findByText('This student could not be found.')).toBeOnTheScreen();
  });

  it('archives after confirmation and can restore', async () => {
    let current: Record<string, unknown> = { ...aisha };
    const calls = await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      ...noParents,
      [`GET /students/${aisha.id}`]: () => ({ status: 200, body: current }),
      [`PATCH /students/${aisha.id}`]: (call: Call) => {
        const changes = call.body as Record<string, unknown>;
        current = {
          ...current,
          ...changes,
          left_on: changes.status === 'left' ? changes.left_on : null,
        };
        return { status: 200, body: current };
      },
    });
    await screen.findByTestId('student-detail');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      const confirm = buttons?.find((button) => button.style === 'destructive');
      act(() => confirm?.onPress?.());
    });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Archive student' }));

    expect(alert).toHaveBeenCalledWith(
      'Archive Aisha Khan?',
      expect.any(String),
      expect.any(Array),
    );
    expect(await screen.findByRole('button', { name: 'Restore student' })).toBeOnTheScreen();
    const archive = calls.find((call) => call.method === 'PATCH');
    expect(archive?.body).toMatchObject({
      status: 'left',
      left_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Restore student' }));
    expect(await screen.findByRole('button', { name: 'Archive student' })).toBeOnTheScreen();
    expect(calls.filter((call) => call.method === 'PATCH').at(-1)?.body).toEqual({
      status: 'active',
    });
  });

  it('does nothing when the archive is cancelled', async () => {
    const calls = await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      ...noParents,
      [`GET /students/${aisha.id}`]: { status: 200, body: aisha },
    });
    await screen.findByTestId('student-detail');
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Archive student' }));

    expect(calls.some((call) => call.method === 'PATCH')).toBe(false);
  });

  it('edits details and returns to the student', async () => {
    let current: Record<string, unknown> = { ...aisha };
    const calls = await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      ...noParents,
      [`GET /students/${aisha.id}`]: () => ({ status: 200, body: current }),
      [`PATCH /students/${aisha.id}`]: (call: Call) => {
        current = { ...current, ...(call.body as object) };
        return { status: 200, body: current };
      },
    });
    await screen.findByTestId('student-detail');
    const person = userEvent.setup();

    await person.press(screen.getByRole('button', { name: 'Edit' }));
    await screen.findByTestId('edit-student');
    await person.clear(screen.getByLabelText('Full name'));
    await person.type(screen.getByLabelText('Full name'), 'Aisha K.');
    await person.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
    expect(await screen.findAllByText('Aisha K.')).not.toHaveLength(0);
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      full_name: 'Aisha K.',
      enrolled_on: '2026-01-10',
      muallim_notes: 'Needs help with makharij',
    });
  });
});
