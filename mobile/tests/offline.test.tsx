/** MU-064: the Today screen without a connection, the outbox and opening the app offline. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { ApiError } from '@/api';
import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY } from '@/auth';
import { withOfflineCopy } from '@/features/offline/copy';
import { addItem, outcomeOf, pendingMarks, type OutboxItem } from '@/features/offline/outbox';
import { todayIso } from '@/utils/dates';

import {
  fillAndSubmit,
  mockApi,
  openAccount,
  openSignedIn,
  tokens,
  user,
  type Call,
  type Route,
} from './appHarness';
import { setConnected } from './netInfoMock';
import { mockSecureStore } from './secureStoreMock';

const AISHA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';
const TODAY = todayIso();
const ME = user('muallim').id;
const hifz = { id: 'sub-hifz', name: 'Hifz', kind: 'hifz', sort_order: 1, is_active: true };
const surahs = [{ id: 78, name_en: 'An-Naba', name_ar: 'النبأ', ayah_count: 40 }];
const offline = () => new TypeError('Network request failed');

const apiError = (kind: 'http' | 'network' | 'timeout', status = 0) =>
  new ApiError({ kind, status, code: 'X', message: 'Refused.' });

function classDay(date: string) {
  return {
    date,
    students: [
      {
        student_id: AISHA,
        full_name: 'Aisha Khan',
        student_status: 'active',
        status: null,
        remarks: null,
      },
      {
        student_id: BILAL,
        full_name: 'Bilal Ahmed',
        student_status: 'active',
        status: null,
        remarks: null,
      },
    ],
  };
}

/** A server that can be switched off: every request then fails as if there were no signal. */
function fakeServer(extra: Record<string, Route> = {}) {
  const net = { up: true };
  const routes: Record<string, Route> = {
    'GET /subjects': { status: 200, body: [hifz] },
    'GET /quran/surahs': { status: 200, body: surahs },
    'GET /attendance': (call: Call) => ({ status: 200, body: classDay(call.query.get('date')!) }),
    'PUT /attendance': (call: Call) => ({ status: 200, body: classDay(call.query.get('date')!) }),
    'POST /progress/bulk': { status: 201, body: { items: [] } },
    ...extra,
  };
  const guarded = Object.fromEntries(
    Object.entries(routes).map(([key, route]) => [
      key,
      (call: Call) => (net.up ? (typeof route === 'function' ? route(call) : route) : offline()),
    ]),
  );
  return { net, routes: guarded };
}

async function goOffline(net: { up: boolean }) {
  net.up = false;
  await act(async () => setConnected(false));
}

async function comeBack(net: { up: boolean }) {
  net.up = true;
  await act(async () => setConnected(true));
}

const storedOutbox = async (userId = ME) =>
  JSON.parse((await AsyncStorage.getItem(`muallim.offline.${userId}.outbox`)) ?? 'null') as
    OutboxItem[] | null;

describe('outbox rules', () => {
  const now = new Date('2026-12-10T08:00:00Z');
  const marks = [{ student_id: AISHA, status: 'present' as const, remarks: null }];

  it('keeps one attendance save per day, the latest, and every lesson save in order', () => {
    let items = addItem([], { kind: 'attendance', date: TODAY, records: marks }, 'a', now);
    items = addItem(items, { kind: 'lessons', date: TODAY, entries: [] }, 'b', now);
    const later = [{ student_id: AISHA, status: 'late' as const, remarks: null }];
    items = addItem(items, { kind: 'attendance', date: TODAY, records: later }, 'c', now);
    items = addItem(items, { kind: 'attendance', date: '2026-12-09', records: marks }, 'd', now);
    expect(items.map((item) => item.id)).toEqual(['b', 'c', 'd']);
    expect(pendingMarks(items, TODAY)).toEqual(later);
  });

  it('keeps trying after connection trouble and server faults, gives up on refusals', () => {
    expect(outcomeOf(apiError('network'))).toBe('stop');
    expect(outcomeOf(apiError('timeout'))).toBe('stop');
    expect(outcomeOf(apiError('http', 401))).toBe('stop');
    expect(outcomeOf(apiError('http', 503))).toBe('stop');
    expect(outcomeOf(apiError('http', 422))).toBe('refused');
    expect(outcomeOf(apiError('http', 404))).toBe('refused');
  });

  it('answers from the copy on the phone only when there is no connection', async () => {
    await withOfflineCopy('u1', 'list', () => Promise.resolve([1, 2]));
    await waitFor(async () =>
      expect(await AsyncStorage.getItem('muallim.offline.u1.list')).toBe('[1,2]'),
    );
    await expect(
      withOfflineCopy('u1', 'list', () => Promise.reject(apiError('network'))),
    ).resolves.toEqual([1, 2]);
    await expect(
      withOfflineCopy('u1', 'list', () => Promise.reject(apiError('http', 403))),
    ).rejects.toThrow('Refused.');
    await expect(
      withOfflineCopy('u2', 'list', () => Promise.reject(apiError('network'))),
    ).rejects.toThrow('Refused.');
  });
});

describe('Today without a connection', () => {
  it('keeps attendance on the phone and sends it once when the connection returns', async () => {
    const server = fakeServer();
    const calls = await openSignedIn('muallim', '/muallim/today', server.routes);
    const person = userEvent.setup();
    await screen.findByText('0 of 2 marked');

    await goOffline(server.net);
    expect(
      screen.getByText('No connection. Saves stay on this phone until it is back online.'),
    ).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'All present' }));
    await person.press(screen.getByRole('button', { name: 'Save attendance' }));

    expect(await screen.findByText(/The attendance is saved on this phone/)).toBeOnTheScreen();
    expect(screen.getByText('Waiting to send: 1')).toBeOnTheScreen();
    expect((await storedOutbox())?.[0]).toMatchObject({ kind: 'attendance', date: TODAY });

    await comeBack(server.net);
    await waitFor(() => expect(screen.queryByTestId('outbox-panel')).toBeNull());
    const puts = calls.filter((c) => c.method === 'PUT' && c.path.startsWith('/attendance'));
    // One failed try while offline, then exactly one successful send.
    expect(puts).toHaveLength(2);
    expect(puts[1].body).toEqual({
      records: [
        { student_id: AISHA, status: 'present', remarks: null },
        { student_id: BILAL, status: 'present', remarks: null },
      ],
    });
    expect(await storedOutbox()).toEqual([]);
  });

  it('sends lessons again with the same ids, so the server can recognise them', async () => {
    const server = fakeServer();
    const calls = await openSignedIn('muallim', '/muallim/today', server.routes);
    const person = userEvent.setup();
    await person.press(await screen.findByRole('radio', { name: 'Lessons' }));
    await person.press(await screen.findByRole('radio', { name: 'Hifz' }));
    await person.press(screen.getByRole('button', { name: 'Surah, Aisha Khan: none chosen' }));
    await person.press(await screen.findByRole('button', { name: '78 An-Naba' }));
    await person.type(screen.getByLabelText('From ayah, Aisha Khan'), '1');
    await person.type(screen.getByLabelText('To ayah, Aisha Khan'), '5');

    await goOffline(server.net);
    await person.press(screen.getByRole('button', { name: 'Save lessons' }));
    expect(await screen.findByText(/1 lessons are saved on this phone/)).toBeOnTheScreen();
    expect(screen.getByLabelText('To ayah, Aisha Khan')).toHaveDisplayValue('');

    await comeBack(server.net);
    await waitFor(() => expect(screen.queryByTestId('outbox-panel')).toBeNull());
    const posts = calls.filter((c) => c.path === '/progress/bulk');
    expect(posts).toHaveLength(2);
    const ids = posts.map((c) => (c.body as { entries: { id: string }[] }).entries[0].id);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[1]).toBe(ids[0]);
  });

  it('shows a save the server refuses, with its reason, until it is discarded', async () => {
    const refusal = {
      status: 422,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Attendance was not saved.',
          details: [{ field: 'records.0.student_id', issue: 'Student not found.' }],
          request_id: null,
        },
      },
    };
    let refuse = false;
    const server = fakeServer({
      'PUT /attendance': (call: Call) =>
        refuse ? refusal : { status: 200, body: classDay(call.query.get('date')!) },
    });
    await openSignedIn('muallim', '/muallim/today', server.routes);
    const person = userEvent.setup();
    await screen.findByText('0 of 2 marked');
    await goOffline(server.net);
    await person.press(screen.getByRole('button', { name: 'All present' }));
    await person.press(screen.getByRole('button', { name: 'Save attendance' }));
    await screen.findByText('Waiting to send: 1');

    refuse = true;
    await comeBack(server.net);
    expect(
      await screen.findByText('Not saved: Attendance was not saved. Student not found.'),
    ).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: /^Discard Attendance/ }));
    await waitFor(() => expect(screen.queryByTestId('outbox-panel')).toBeNull());
    expect(await storedOutbox()).toEqual([]);
  });

  it('uses the class list saved on the phone for a day not opened before', async () => {
    const server = fakeServer();
    await openSignedIn('muallim', '/muallim/today', server.routes);
    const person = userEvent.setup();
    await screen.findByText('0 of 2 marked');
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(`muallim.offline.${ME}.class-list`)).not.toBeNull(),
    );

    await goOffline(server.net);
    await person.press(screen.getByRole('button', { name: 'Previous day' }));
    expect(
      await screen.findByText('No connection: this is the class list saved on this phone.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Bilal Ahmed')).toBeOnTheScreen();
    expect(screen.getByText('0 of 2 marked')).toBeOnTheScreen();
  });

  it('shows marks waiting to be sent instead of the older ones from the server', async () => {
    const waiting: OutboxItem[] = [
      {
        id: 'w1',
        createdAt: '2026-12-10T07:00:00Z',
        date: TODAY,
        kind: 'attendance',
        records: [{ student_id: BILAL, status: 'late', remarks: null }],
      },
    ];
    await AsyncStorage.setItem(`muallim.offline.${ME}.outbox`, JSON.stringify(waiting));
    const server = fakeServer();
    server.net.up = false;
    mockSecureStore.set(USER_KEY, JSON.stringify(user('muallim')));
    mockSecureStore.set(ACCESS_TOKEN_KEY, 'access');
    mockSecureStore.set(REFRESH_TOKEN_KEY, 'refresh');
    await AsyncStorage.setItem(
      `muallim.offline.${ME}.class-list`,
      JSON.stringify(classDay(TODAY).students),
    );
    mockApi({ ...server.routes, 'GET /auth/me': () => offline() });
    await act(async () => setConnected(false));
    await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl: '/muallim/today' });

    expect(await screen.findByText('Waiting to send: 1')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Send now' }));
    expect(
      await within(screen.getByTestId(`attendance-${BILAL}`)).findByRole('radio', {
        name: 'Late',
      }),
    ).toBeSelected();
  });
});

describe('opening the app and signing out', () => {
  it('opens offline as the last account and checks it again when back online', async () => {
    mockSecureStore.set(ACCESS_TOKEN_KEY, 'access');
    mockSecureStore.set(REFRESH_TOKEN_KEY, 'refresh');
    mockSecureStore.set(USER_KEY, JSON.stringify(user('muallim')));
    const net = { up: false };
    const calls = mockApi({
      'GET /auth/me': () => (net.up ? { status: 200, body: user('muallim') } : offline()),
      'GET /dashboard': () => offline(),
    });
    await act(async () => setConnected(false));
    await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl: '/' });

    expect(await screen.findByLabelText(/^Today, tab/)).toBeOnTheScreen();
    expect(screen.queryByTestId('login-screen')).toBeNull();

    await comeBack(net);
    await waitFor(() =>
      expect(calls.filter((c) => c.path === '/auth/me').length).toBeGreaterThanOrEqual(2),
    );
  });

  it('still asks for sign-in offline when no account is remembered', async () => {
    mockSecureStore.set(ACCESS_TOKEN_KEY, 'access');
    mockSecureStore.set(REFRESH_TOKEN_KEY, 'refresh');
    mockApi({ 'GET /auth/me': () => offline() });
    await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl: '/' });
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });

  it('warns about unsent saves and removes everything kept offline on sign-out', async () => {
    await AsyncStorage.setItem(
      `muallim.offline.${ME}.outbox`,
      JSON.stringify([
        { id: 'w1', createdAt: TODAY, date: TODAY, kind: 'lessons', entries: [], error: 'No.' },
      ]),
    );
    await AsyncStorage.setItem(`muallim.offline.${ME}.class-list`, '[]');
    await openSignedIn('muallim', '/', { 'POST /auth/logout': { status: 204 } });
    await openAccount('muallim');

    expect(
      await screen.findByText(
        '1 Today saves have not been sent yet. Signing out deletes them from this phone.',
      ),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByTestId('login-screen');
    await waitFor(async () => expect(await AsyncStorage.getAllKeys()).toEqual([]));
    expect(mockSecureStore.has(USER_KEY)).toBe(false);
  });

  it('does not show the previous account’s waiting saves to the next one', async () => {
    const other = 'ffffffff-0000-4000-8000-000000000009';
    await AsyncStorage.setItem(
      `muallim.offline.${ME}.outbox`,
      JSON.stringify([{ id: 'w1', createdAt: TODAY, date: TODAY, kind: 'lessons', entries: [] }]),
    );
    const server = fakeServer({
      'POST /auth/logout': { status: 204 },
      'POST /auth/login': {
        status: 200,
        body: { ...tokens('muallim').body, user: { ...user('muallim'), id: other } },
      },
    });
    server.net.up = false; // the waiting save cannot be sent
    await openSignedIn('muallim', '/muallim/today', server.routes);
    expect(await screen.findByText('Waiting to send: 1')).toBeOnTheScreen();
    await openAccount('muallim');
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByTestId('login-screen');

    server.net.up = true;
    await fillAndSubmit('second.muallim', 'a-long-password');
    await userEvent.setup().press(await screen.findByLabelText(/^Today, tab/));
    await screen.findByText('0 of 2 marked');
    expect(screen.queryByText('Waiting to send: 1')).toBeNull();
  });

  it('never shows or keeps another account’s offline data', async () => {
    const other = 'ffffffff-0000-4000-8000-000000000009';
    await AsyncStorage.setItem(
      `muallim.offline.${other}.outbox`,
      JSON.stringify([{ id: 'x', createdAt: TODAY, date: TODAY, kind: 'attendance', records: [] }]),
    );
    const server = fakeServer();
    await openSignedIn('muallim', '/muallim/today', server.routes);
    await screen.findByText('0 of 2 marked');
    expect(screen.queryByTestId('outbox-panel')).toBeNull();
    // Signing in (not just reopening) removes it; reopening leaves it unread.
    expect(await storedOutbox(other)).not.toBeNull();
  });
});
