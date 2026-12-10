import { screen, userEvent, waitFor, within } from '@testing-library/react-native';

import type { AppNotification } from '@/features/notifications/types';
import { formatDate, todayIso } from '@/utils/dates';

import { openSignedIn, user, type Call, type Route } from './appHarness';

const AISHA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';
const CREATED = '2026-03-14T08:00:00Z';
const empty = { status: 200, body: { items: [], total: 0, limit: 30, offset: 0 } };

function note(id: string, overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id,
    student_id: AISHA,
    type: 'progress_recorded',
    title: 'New lesson for Aisha Khan',
    body: 'Hifz · Sabaq · An-Naba 1–16 · completed',
    entity_type: 'progress_entry',
    entity_id: 'e1',
    read_at: null,
    created_at: CREATED,
    ...overrides,
  };
}

/** A fake backend that keeps which notifications are read. */
function fakeNotifications(initial: AppNotification[]) {
  let items = [...initial];
  const unread = () => items.filter((item) => !item.read_at).length;
  const routes: Record<string, Route> = {
    'GET /notifications': () => ({
      status: 200,
      body: { items, total: items.length, limit: 30, offset: 0 },
    }),
    'GET /notifications/unread-count': () => ({ status: 200, body: { count: unread() } }),
    'POST /notifications/read-all': () => {
      const updated = unread();
      items = items.map((item) => ({ ...item, read_at: item.read_at ?? CREATED }));
      return { status: 200, body: { updated } };
    },
  };
  for (const item of initial) {
    routes[`POST /notifications/${item.id}/read`] = () => {
      items = items.map((i) => (i.id === item.id ? { ...i, read_at: i.read_at ?? CREATED } : i));
      return { status: 200, body: items.find((i) => i.id === item.id) };
    };
  }
  return routes;
}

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

afterEach(() => {
  jest.restoreAllMocks();
});

describe('parent Alerts (MU-040)', () => {
  it('shows the unread count on the tab and lists notifications, unread in words', async () => {
    await openSignedIn('parent', '/parent', {
      ...parentMe,
      ...fakeNotifications([
        note('n1'),
        note('n2', {
          type: 'absence_recorded',
          title: 'Aisha Khan was absent',
          body: 'Marked absent on 13 Mar 2026.',
          read_at: CREATED,
        }),
        note('n3', { type: 'homework_assigned', title: 'Homework for Aisha Khan', body: 'Mulk' }),
      ]),
    });
    const tab = await screen.findByLabelText(/^Alerts, 2 unread/);
    expect(within(tab).getByTestId('alerts-badge')).toHaveTextContent('2');
    await userEvent.setup().press(tab);

    expect(await screen.findByText('2 unread')).toBeOnTheScreen();
    expect(screen.getByText('Aisha Khan was absent')).toBeOnTheScreen();
    expect(
      screen.getByText(
        `Hifz · Sabaq · An-Naba 1–16 · completed · ${formatDate(todayIso(new Date(CREATED)))}`,
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('New')).toHaveLength(2);
  });

  it("opens a notification on that child's screen and marks it read", async () => {
    const calls = await openSignedIn('parent', '/parent/notifications', {
      ...parentMe,
      ...fakeNotifications([
        note('n1', { student_id: BILAL, title: 'New lesson for Bilal Ahmed', entity_id: 'e9' }),
      ]),
      'GET /subjects': { status: 200, body: [] },
      'GET /quran/surahs': { status: 200, body: [] },
      [`GET /students/${BILAL}/progress`]: empty,
      [`GET /students/${AISHA}/progress`]: empty,
    });
    await userEvent.setup().press(await screen.findByText('New lesson for Bilal Ahmed'));

    expect(await screen.findByTestId('parent-progress')).toBeOnTheScreen();
    expect(await screen.findByText('Bilal Ahmed')).toBeOnTheScreen();
    await waitFor(() =>
      expect(
        calls.some((c: Call) => c.method === 'POST' && c.path === '/notifications/n1/read'),
      ).toBe(true),
    );
    expect(calls.some((c) => c.path.startsWith(`/students/${BILAL}/progress`))).toBe(true);
  });

  it('marks everything as read', async () => {
    const calls = await openSignedIn('parent', '/parent/notifications', {
      ...parentMe,
      ...fakeNotifications([note('n1'), note('n2')]),
    });
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Mark all as read' }));

    expect(await screen.findByText('All read')).toBeOnTheScreen();
    expect(screen.queryByText('New')).toBeNull();
    expect(calls.filter((c) => c.path === '/notifications/read-all')).toHaveLength(1);
  });

  it('explains when there is nothing yet', async () => {
    await openSignedIn('parent', '/parent/notifications', {
      ...parentMe,
      ...fakeNotifications([]),
    });
    expect(await screen.findByText('No notifications yet')).toBeOnTheScreen();
  });
});

describe('student Alerts (MU-040)', () => {
  it('opens from the header with the count and leads to the homework tab', async () => {
    await openSignedIn('student', '/student', {
      'GET /auth/me': { status: 200, body: { ...user('student'), student_id: AISHA } },
      ...fakeNotifications([
        note('n1', { type: 'homework_assigned', title: 'Homework for Aisha Khan', body: 'Mulk' }),
        note('n2', { type: 'revision_due', title: 'Revision scheduled for Aisha Khan' }),
      ]),
      [`GET /students/${AISHA}/homework`]: empty,
      'GET /subjects': { status: 200, body: [] },
    });
    const person = userEvent.setup();
    await person.press(await screen.findByRole('button', { name: 'Alerts (2)' }));

    await person.press(await screen.findByText('Homework for Aisha Khan'));
    expect(await screen.findByTestId('student-homework')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Alerts (1)' })).toBeOnTheScreen();
  });

  it('the Muallim does not ask for notifications', async () => {
    const calls = await openSignedIn('muallim', '/muallim', {});
    await screen.findByTestId('muallim-home');
    expect(calls.some((c) => c.path.startsWith('/notifications'))).toBe(false);
  });
});
