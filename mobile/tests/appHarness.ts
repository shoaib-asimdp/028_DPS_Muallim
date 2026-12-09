/** Shared helpers for tests that run the real app against a faked backend. */
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import type { Role } from '@/session';

export const API = 'http://localhost:8010/api/v1';

export type Reply = { status: number; body?: unknown } | Error;

/** Fake backend: replies by "METHOD path"; records every request. */
export function mockApi(routes: Record<string, Reply>) {
  const calls: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body: unknown;
  }[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({
      method,
      url,
      headers,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const reply = routes[`${method} ${url.replace(API, '')}`];
    if (!reply) {
      return Promise.reject(new Error(`unexpected request ${method} ${url}`));
    }
    if (reply instanceof Error) {
      return Promise.reject(reply);
    }
    return Promise.resolve(
      new Response(JSON.stringify(reply.body), {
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
