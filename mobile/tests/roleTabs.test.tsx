import { screen, userEvent } from '@testing-library/react-native';

import {
  fillAndSubmit,
  mockApi,
  openAccount,
  openApp,
  openSignedIn,
  tokens,
  type Call,
} from './appHarness';

afterEach(() => {
  jest.restoreAllMocks();
});

function tabLabels(): string[] {
  return screen
    .getAllByLabelText(/, tab, \d of \d$/)
    .map((tab) => String(tab.props.accessibilityLabel).split(',')[0]);
}

describe('N2: each role lands on its own tabs', () => {
  it.each([
    ['muallim', ['Home', 'Students', 'Today', 'Reports', 'More']],
    ['parent', ['Home', 'Progress', 'Homework', 'Attendance', 'Alerts']],
    ['student', ['Home', 'Lessons', 'Homework', 'Mistakes', 'Revision']],
  ] as const)('%s', async (role, labels) => {
    await openSignedIn(role, '/', {});
    expect(await screen.findByTestId(`${role}-home`)).toBeOnTheScreen();
    expect(tabLabels()).toEqual(labels);
  });
});

it('placeholder tabs say what is coming', async () => {
  await openSignedIn('muallim', '/', {});
  await screen.findByTestId('muallim-home');

  await userEvent.setup().press(screen.getByLabelText(/^Reports, tab/));

  expect(await screen.findByText('Student and class reports will appear here.')).toBeOnTheScreen();
});

it('N3: a parent opening a Muallim URL lands on their own home', async () => {
  await openSignedIn('parent', '/muallim/students', {});
  expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
});

it.each(['parent', 'student'] as const)('%s reaches Profile from the header', async (role) => {
  await openSignedIn(role, '/', {});
  await screen.findByTestId(`${role}-home`);

  await openAccount(role);

  expect(screen.getByText('Test Person')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Change password' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeOnTheScreen();
});

it('the Muallim opens Subjects from More', async () => {
  await openSignedIn('muallim', '/', { 'GET /subjects': { status: 200, body: [] } });
  await screen.findByTestId('muallim-home');
  await openAccount('muallim');

  await userEvent.setup().press(screen.getByRole('button', { name: 'Subjects' }));

  expect(await screen.findByTestId('subjects-screen')).toBeOnTheScreen();
});

it('signing out empties the data cache, so the next sign-in fetches afresh', async () => {
  const studentRequests: Call[] = [];
  const calls = await openSignedIn('muallim', '/muallim/students', {
    'GET /students': (call: Call) => {
      studentRequests.push(call);
      return { status: 200, body: { items: [], total: 0, limit: 50, offset: 0 } };
    },
    'POST /auth/logout': { status: 204 },
    'POST /auth/login': tokens('muallim'),
  });
  await screen.findByText('No students yet');
  await openAccount('muallim');
  await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByTestId('login-screen');

  await fillAndSubmit('muallim.one', 'correct horse battery');
  await screen.findByTestId('muallim-home');
  await userEvent.setup().press(screen.getByLabelText(/^Students, tab/));
  await screen.findByText('No students yet');

  expect(studentRequests).toHaveLength(2); // served from the server again, not the old cache
  expect(calls.some((call) => call.path === '/auth/logout')).toBe(true);
});

it('shows the lockout message from the server', async () => {
  mockApi({
    'POST /auth/login': {
      status: 423,
      body: {
        error: {
          code: 'ACCOUNT_LOCKED',
          message: 'Too many wrong passwords. Try again in 15 minutes.',
          details: [],
          request_id: null,
        },
      },
    },
  });
  await openApp();

  await fillAndSubmit('parent.one', 'some password');

  expect(
    await screen.findByText('Too many wrong passwords. Try again in 15 minutes.'),
  ).toBeOnTheScreen();
});
