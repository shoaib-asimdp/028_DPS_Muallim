/** Shared helpers for tests that run the real app against a faked backend. */
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY } from '@/auth';
import type { Role } from '@/session';

import { mockSecureStore } from './secureStoreMock';

export const API = 'http://localhost:8010/api/v1';

export type Reply = { status: number; body?: unknown } | Error;

/** Fake backend: replies by "METHOD path"; records every request. */
export type Call = {
  method: string;
  url: string;
  /** Path without the API base, e.g. `/students?status=current&limit=50&offset=0`. */
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: unknown;
  /** A multipart upload's form (MU-070). */
  form?: FormData;
};

/** A fixed reply, or one computed from the request. */
export type Route = Reply | ((call: Call) => Reply);

/**
 * Fake backend. Routes are keyed "METHOD /path"; a key with a query string must match
 * exactly, otherwise the path alone matches. Returns every request made, in order.
 */
export function mockApi(routes: Record<string, Route>) {
  const calls: Call[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const path = url.replace(API, '');
    const [pathname, search = ''] = path.split('?');
    const call: Call = {
      method,
      url,
      path,
      query: new URLSearchParams(search),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      form: init?.body instanceof FormData ? init.body : undefined,
    };
    calls.push(call);
    const route = routes[`${method} ${path}`] ?? routes[`${method} ${pathname}`];
    if (!route) {
      return Promise.reject(new Error(`unexpected request ${method} ${url}`));
    }
    const reply = typeof route === 'function' ? route(call) : route;
    if (reply instanceof Error) {
      return Promise.reject(reply);
    }
    return Promise.resolve(
      new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
        headers: { 'content-type': 'application/json' },
      }),
    );
  });
  return calls;
}

export const user = (role: Role, mustChangePassword = false) => ({
  id: '0b6f4c1e-0000-4000-8000-000000000001',
  role,
  login_id: `${role}.one`,
  full_name: 'Test Person',
  must_change_password: mustChangePassword,
});

export const tokens = (role: Role, mustChangePassword = false) => ({
  status: 200,
  body: {
    access_token: 'access-token-value',
    refresh_token: 'refresh-token-value',
    token_type: 'bearer',
    expires_in: 900,
    user: user(role, mustChangePassword),
  },
});

export const tokenExpired = {
  error: {
    code: 'TOKEN_EXPIRED',
    message: 'expired',
    details: [],
    request_id: null,
  },
};
export const sessionEnded = {
  error: {
    code: 'UNAUTHENTICATED',
    message: 'ended',
    details: [],
    request_id: null,
  },
};

export const invalidCredentials = {
  status: 401,
  body: {
    error: {
      code: 'INVALID_CREDENTIALS',
      message: 'The login ID or password is incorrect.',
      details: [],
      request_id: 'req-12345678',
    },
  },
};

/** The real app: real root layout, AuthProvider, API client; fetch and SecureStore faked. */
export async function openApp(initialUrl = '/') {
  await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl });
  return screen.findByTestId('login-screen');
}

export async function fillAndSubmit(loginId: string, password: string) {
  const person = userEvent.setup();
  if (loginId) {
    await person.type(screen.getByLabelText('Login ID'), loginId);
  }
  if (password) {
    await person.type(screen.getByLabelText('Password'), password);
  }
  await person.press(screen.getByRole('button', { name: 'Sign in' }));
}

/** Opens where account actions live: the More tab (Muallim) or Profile (parent, student). */
export async function openAccount(role: Role) {
  const person = userEvent.setup();
  if (role === 'muallim') {
    await person.press(await screen.findByLabelText(/^More, tab/));
    await screen.findByTestId('muallim-more');
  } else {
    await person.press(await screen.findByRole('button', { name: 'Profile' }));
    await screen.findByTestId(`${role}-profile`);
  }
}

/** A dashboard with nothing in it, as a new class or child would have. */
export function emptyDashboard(role: Role, studentId = 'c-1', name = 'Aisha Khan') {
  const none = { present: 0, absent: 0, late: 0, excused: 0 };
  if (role === 'muallim') {
    return {
      role,
      on: '2026-12-10',
      students: { active: 0, paused: 0 },
      attendance: { expected: 0, marked: 0, ...none },
      homework: { today: 0, overdue: 0 },
      revision: { today: 0, overdue: 0 },
      mistakes: { open: 0, open_major: 0 },
      recent: [],
    };
  }
  return {
    role,
    on: '2026-12-10',
    student: { id: studentId, full_name: name, status: 'active' },
    latest_lessons: [],
    lessons_last_30: 0,
    homework_pending: 0,
    homework_overdue: 0,
    next_homework: [],
    mistakes: { open: 0, open_major: 0 },
    attendance_month: { ...none, marked: 0, rate: null },
    revision_overdue: 0,
    next_revision: [],
  };
}

/** Start the app already signed in as `role` (stored tokens + /auth/me) at `initialUrl`. */
export async function openSignedIn(role: Role, initialUrl: string, routes: Record<string, Route>) {
  mockSecureStore.set(ACCESS_TOKEN_KEY, 'access-token-value');
  mockSecureStore.set(REFRESH_TOKEN_KEY, 'refresh-token-value');
  const calls = mockApi({
    'GET /auth/me': { status: 200, body: user(role) },
    // Parents and students see the unread count in the tab bar or header (MU-058).
    'GET /notifications/unread-count': { status: 200, body: { count: 0 } },
    // Every role lands on Home, which loads its dashboard (MU-059).
    'GET /dashboard': (call) => ({
      status: 200,
      body: emptyDashboard(role, call.query.get('student_id') ?? undefined),
    }),
    ...routes,
  });
  await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl });
  return calls;
}
