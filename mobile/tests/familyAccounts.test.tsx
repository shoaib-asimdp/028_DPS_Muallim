import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { SELECTED_CHILD_KEY } from '@/features/children/SelectedChild';

import { openSignedIn, user, type Call, type Reply } from './appHarness';
import { mockSecureStore } from './secureStoreMock';

const TEMP = 'k7mp-x3qa-9fhd'; // test-only value

const aisha = {
  id: '11111111-1111-4111-8111-111111111111',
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
const bilal = { ...aisha, id: '22222222-2222-4222-8222-222222222222', full_name: 'Bilal Ahmed' };

const maryam = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  full_name: 'Maryam Siddiqui',
  login_id: 'maryam.s',
  phone: '+92 300 1234567',
  is_active: true,
  must_change_password: false,
  last_login_at: null,
  children: [{ id: aisha.id, full_name: 'Aisha Khan', status: 'active', relationship: 'mother' }],
};
const yusuf = {
  ...maryam,
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  full_name: 'Yusuf Ali',
  login_id: 'yusuf.a',
  phone: null,
  children: [],
};

const noLessons = {
  [`GET /students/${aisha.id}/progress`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${aisha.id}/revisions`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${aisha.id}/mistakes`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${aisha.id}/homework`]: {
    status: 200,
    body: { items: [], total: 0, limit: 3, offset: 0 },
  },
  [`GET /students/${aisha.id}/attendance`]: {
    status: 200,
    body: {
      student_id: aisha.id,
      date_from: '2026-12-01',
      date_to: '2026-12-31',
      days: [],
      summary: { present: 0, absent: 0, late: 0, excused: 0, marked: 0, rate: null },
    },
  },
};

const page = (items: unknown[]) => ({
  status: 200,
  body: { items, total: items.length, limit: 50, offset: 0 },
});
const error = (status: number, code: string, message: string, field?: string): Reply => ({
  status,
  body: {
    error: {
      code,
      message,
      details: field ? [{ field, issue: message }] : [],
      request_id: null,
    },
  },
});

/** Alert.alert stand-in that presses the destructive (confirm) button. */
function confirmAlerts() {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    const confirm = buttons?.find((button) => button.style === 'destructive');
    act(() => confirm?.onPress?.());
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Parents (MU-013)', () => {
  it('opens from More and lists parents with their children', async () => {
    const calls = await openSignedIn('muallim', '/muallim/more', {
      'GET /parents': page([maryam, yusuf]),
    });
    await screen.findByTestId('muallim-more');

    await userEvent.setup().press(screen.getByRole('button', { name: 'Parents' }));

    expect(await screen.findByText('Maryam Siddiqui')).toBeOnTheScreen();
    expect(screen.getByText('maryam.s · Aisha Khan')).toBeOnTheScreen();
    expect(screen.getByText('yusuf.a · No children linked')).toBeOnTheScreen();
    expect(calls.find((c) => c.path.startsWith('/parents'))?.query.get('active')).toBe('true');
  });

  it('creates a parent and shows the temporary password once', async () => {
    const created = { ...maryam, children: [], must_change_password: true };
    const calls = await openSignedIn('muallim', '/muallim/parents/new', {
      'POST /parents': { status: 201, body: { parent: created, temporary_password: TEMP } },
      [`GET /parents/${maryam.id}`]: { status: 200, body: created },
    });
    await screen.findByTestId('new-parent');
    const person = userEvent.setup();

    await person.type(screen.getByLabelText('Full name'), ' Maryam Siddiqui ');
    await person.type(screen.getByLabelText('Login ID'), 'maryam.s');
    await person.type(screen.getByLabelText('Phone (Optional)'), '+92 300 1234567');
    await person.press(screen.getByRole('button', { name: 'Add parent' }));

    expect(await screen.findByTestId('temporary-password')).toHaveTextContent(TEMP);
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      full_name: 'Maryam Siddiqui',
      login_id: 'maryam.s',
      phone: '+92 300 1234567',
    });

    await person.press(screen.getByRole('button', { name: 'I have noted it' }));

    expect(await screen.findByTestId('parent-detail')).toBeOnTheScreen();
    expect(screen.getByText('Not signed in yet')).toBeOnTheScreen();
    expect(screen.queryByText(TEMP)).toBeNull(); // gone for good
  });

  it('checks the form before sending', async () => {
    const calls = await openSignedIn('muallim', '/muallim/parents/new', {});
    await screen.findByTestId('new-parent');
    const person = userEvent.setup();

    await person.type(screen.getByLabelText('Login ID'), 'has space');
    await person.type(screen.getByLabelText('Phone (Optional)'), 'call me');
    await person.press(screen.getByRole('button', { name: 'Add parent' }));

    expect(screen.getByText('Enter the parent’s name.')).toBeOnTheScreen();
    expect(screen.getByText(/^Use 3–64 letters/)).toBeOnTheScreen();
    expect(screen.getByText(/^Enter digits/)).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('shows a taken login ID on the field', async () => {
    await openSignedIn('muallim', '/muallim/parents/new', {
      'POST /parents': error(409, 'CONFLICT', 'Choose a different login ID.', 'login_id'),
    });
    await screen.findByTestId('new-parent');
    const person = userEvent.setup();

    await person.type(screen.getByLabelText('Full name'), 'Maryam');
    await person.type(screen.getByLabelText('Login ID'), 'parent.a');
    await person.press(screen.getByRole('button', { name: 'Add parent' }));

    expect(await screen.findAllByText('Choose a different login ID.')).toHaveLength(2);
    expect(screen.queryByTestId('temporary-password-panel')).toBeNull();
  });
});

describe('managing access (MU-016)', () => {
  it('resets a parent’s password after confirmation and shows the new one', async () => {
    const calls = await openSignedIn('muallim', `/muallim/parents/${maryam.id}`, {
      [`GET /parents/${maryam.id}`]: { status: 200, body: maryam },
      [`POST /users/${maryam.id}/reset-password`]: {
        status: 200,
        body: { temporary_password: TEMP },
      },
    });
    await screen.findByTestId('parent-detail');
    const alert = confirmAlerts();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Reset password' }));

    expect(alert).toHaveBeenCalledWith(
      'Reset the password for Maryam Siddiqui?',
      expect.any(String),
      expect.any(Array),
    );
    expect(await screen.findByTestId('temporary-password')).toHaveTextContent(TEMP);
    expect(calls.some((c) => c.path === `/users/${maryam.id}/reset-password`)).toBe(true);
  });

  it('switches an account off and on again', async () => {
    let current = { ...maryam };
    const calls = await openSignedIn('muallim', `/muallim/parents/${maryam.id}`, {
      [`GET /parents/${maryam.id}`]: () => ({ status: 200, body: current }),
      [`PATCH /users/${maryam.id}`]: (call: Call) => {
        const { is_active } = call.body as { is_active: boolean };
        current = { ...current, is_active };
        return { status: 200, body: { id: maryam.id, is_active, must_change_password: false } };
      },
      'GET /parents': page([]),
    });
    await screen.findByTestId('parent-detail');
    confirmAlerts();
    const person = userEvent.setup();

    await person.press(screen.getByRole('button', { name: 'Switch off account' }));

    expect(await screen.findByText('Switched off')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeDisabled();
    await person.press(screen.getByRole('button', { name: 'Switch account on' }));
    expect(await screen.findByRole('button', { name: 'Switch off account' })).toBeOnTheScreen();
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([
      { is_active: false },
      { is_active: true },
    ]);
  });

  it('does nothing when the confirmation is cancelled', async () => {
    const calls = await openSignedIn('muallim', `/muallim/parents/${maryam.id}`, {
      [`GET /parents/${maryam.id}`]: { status: 200, body: maryam },
    });
    await screen.findByTestId('parent-detail');
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Switch off account' }));

    expect(calls.some((c) => c.method !== 'GET')).toBe(false);
  });
});

describe('a student’s parents and login (MU-014, MU-015)', () => {
  function studentRoutes(linked: unknown[], student: object = aisha) {
    return {
      [`GET /students/${aisha.id}`]: { status: 200, body: student },
      [`GET /students/${aisha.id}/parents`]: () => ({ status: 200, body: linked }),
      ...noLessons,
    };
  }
  const linkedMaryam = { ...maryam, relationship: 'mother' };

  it('links a parent with the chosen relationship', async () => {
    let linked: unknown[] = [];
    const calls = await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      [`GET /students/${aisha.id}`]: { status: 200, body: aisha },
      [`GET /students/${aisha.id}/parents`]: () => ({ status: 200, body: linked }),
      ...noLessons,
      'GET /parents': page([maryam, yusuf]),
      [`POST /students/${aisha.id}/parents`]: (call: Call) => {
        linked = [{ ...yusuf, relationship: 'father' }];
        return {
          status: 201,
          body: { ...yusuf, relationship: (call.body as never)['relationship'] },
        };
      },
    });
    expect(await screen.findByText('No parents linked yet.')).toBeOnTheScreen();
    const person = userEvent.setup();

    await person.press(screen.getByRole('button', { name: 'Link a parent' }));
    await screen.findByTestId('link-parent');
    await person.press(screen.getByRole('radio', { name: 'Father' }));
    await person.press(await screen.findByRole('button', { name: /^Yusuf Ali/ }));

    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
    expect(await screen.findByText('Father · yusuf.a')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      parent_id: yusuf.id,
      relationship: 'father',
    });
  });

  it('does not offer parents who are already linked', async () => {
    await openSignedIn('muallim', `/muallim/students/${aisha.id}/link-parent`, {
      ...studentRoutes([linkedMaryam]),
      'GET /parents': page([maryam, yusuf]),
    });
    expect(await screen.findByText('Yusuf Ali')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText('Maryam Siddiqui')).toBeNull());
  });

  it('unlinks after confirmation', async () => {
    let linked: unknown[] = [linkedMaryam];
    const calls = await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      [`GET /students/${aisha.id}`]: { status: 200, body: aisha },
      [`GET /students/${aisha.id}/parents`]: () => ({ status: 200, body: linked }),
      ...noLessons,
      [`DELETE /students/${aisha.id}/parents/${maryam.id}`]: () => {
        linked = [];
        return { status: 204 };
      },
    });
    const section = await screen.findByTestId('student-parents');
    await within(section).findByText('Mother · maryam.s');
    confirmAlerts();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Unlink Maryam Siddiqui' }));

    expect(await screen.findByText('No parents linked yet.')).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });

  it('creates a student login and shows the temporary password once', async () => {
    const calls = await openSignedIn('muallim', `/muallim/students/${aisha.id}`, {
      ...studentRoutes([]),
      [`POST /students/${aisha.id}/login`]: {
        status: 201,
        body: {
          login: {
            user_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            login_id: 'aisha.k',
            is_active: true,
            must_change_password: true,
            last_login_at: null,
          },
          temporary_password: TEMP,
        },
      },
    });
    await screen.findByTestId('student-detail');
    const person = userEvent.setup();

    await person.press(await screen.findByRole('button', { name: 'Create login' }));
    await screen.findByTestId('create-student-login');
    await person.press(screen.getByRole('button', { name: 'Create login' }));
    expect(screen.getByText(/^Use 3–64 letters/)).toBeOnTheScreen(); // empty login ID

    await person.type(screen.getByLabelText('Login ID'), 'aisha.k');
    await person.press(screen.getByRole('button', { name: 'Create login' }));

    expect(await screen.findByTestId('temporary-password')).toHaveTextContent(TEMP);
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ login_id: 'aisha.k' });
    await person.press(screen.getByRole('button', { name: 'I have noted it' }));
    expect(await screen.findByTestId('student-detail')).toBeOnTheScreen();
  });

  it('shows an existing login with reset and switch-off', async () => {
    const withLogin = {
      ...aisha,
      has_login: true,
      login: {
        user_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        login_id: 'aisha.k',
        is_active: true,
        must_change_password: false,
        last_login_at: '2026-03-01T08:00:00Z',
      },
    };
    await openSignedIn('muallim', `/muallim/students/${aisha.id}`, studentRoutes([], withLogin));

    const section = await screen.findByTestId('student-login');
    expect(within(section).getByText('aisha.k')).toBeOnTheScreen();
    expect(within(section).getByText('Active')).toBeOnTheScreen();
    expect(within(section).getByRole('button', { name: 'Reset password' })).toBeOnTheScreen();
    expect(within(section).queryByRole('button', { name: 'Create login' })).toBeNull();
  });
});

describe('parent home (MU-018)', () => {
  const parentMe = (children: unknown[]) => ({
    'GET /auth/me': { status: 200, body: { ...user('parent'), children } },
  });
  const kids = [
    { id: aisha.id, full_name: 'Aisha Khan', status: 'active' },
    { id: bilal.id, full_name: 'Bilal Ahmed', status: 'paused' },
  ];

  it('explains when no child is linked yet', async () => {
    await openSignedIn('parent', '/', parentMe([]));
    expect(await screen.findByText('No children linked yet')).toBeOnTheScreen();
  });

  it('shows the only child without a switcher', async () => {
    await openSignedIn('parent', '/', parentMe(kids.slice(0, 1)));
    expect(await screen.findByTestId('selected-child')).toHaveTextContent('Aisha Khan');
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('switches child and remembers the choice', async () => {
    await openSignedIn('parent', '/', parentMe(kids));
    expect(await screen.findByTestId('selected-child')).toHaveTextContent('Aisha Khan');

    await userEvent.setup().press(screen.getByRole('radio', { name: 'Bilal Ahmed' }));

    expect(screen.getByTestId('selected-child')).toHaveTextContent('Bilal Ahmed');
    expect(screen.getByText('Paused')).toBeOnTheScreen();
    await waitFor(() =>
      expect(mockSecureStore.get(SELECTED_CHILD_KEY)).toBe(`${user('parent').id}:${bilal.id}`),
    );
  });

  it('starts on the remembered child', async () => {
    mockSecureStore.set(SELECTED_CHILD_KEY, `${user('parent').id}:${bilal.id}`);
    await openSignedIn('parent', '/', parentMe(kids));
    await waitFor(() =>
      expect(screen.getByTestId('selected-child')).toHaveTextContent('Bilal Ahmed'),
    );
  });

  it('ignores a choice remembered for another parent or an unlinked child', async () => {
    mockSecureStore.set(SELECTED_CHILD_KEY, `someone-else:${bilal.id}`);
    await openSignedIn('parent', '/', parentMe(kids));
    expect(await screen.findByTestId('selected-child')).toHaveTextContent('Aisha Khan');
  });
});

describe('student profile (MU-019)', () => {
  it('shows the student’s own record, without private notes', async () => {
    const calls = await openSignedIn('student', '/student/profile', {
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: aisha.id } },
      [`GET /students/${aisha.id}`]: {
        status: 200,
        body: {
          id: aisha.id,
          full_name: 'Aisha Khan',
          enrolled_on: '2026-01-10',
          status: 'active',
          left_on: null,
        },
      },
    });

    expect(await screen.findByText('10 Jan 2026')).toBeOnTheScreen();
    expect(screen.getByText('Active')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeOnTheScreen();
    expect(calls.some((c) => c.path === `/students/${aisha.id}`)).toBe(true);
  });
});
