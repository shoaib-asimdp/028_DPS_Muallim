import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, validateLoginForm } from '@/auth';

import {
  API,
  fillAndSubmit,
  invalidCredentials,
  mockApi,
  openAccount,
  openApp,
  sessionEnded,
  tokenExpired,
  tokens,
  user,
  type Reply,
} from './appHarness';
import { mockSecureStore, secureStoreModule } from './secureStoreMock';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('login form validation', () => {
  it('requires both fields and trims the login ID but not the password', () => {
    expect(validateLoginForm({ loginId: '  ', password: '' })).toEqual({
      ok: false,
      errors: {
        loginId: 'Enter your login ID.',
        password: 'Enter your password.',
      },
    });
    expect(validateLoginForm({ loginId: ' aisha ', password: ' pass word ' })).toEqual({
      ok: true,
      values: { loginId: 'aisha', password: ' pass word ' },
    });
  });

  it('limits the login ID length', () => {
    const result = validateLoginForm({
      loginId: 'x'.repeat(65),
      password: 'p',
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        loginId: 'Login ID is at most 64 characters.',
        password: undefined,
      },
    });
  });
});

describe('sign-in screen', () => {
  it('shows field errors and does not call the API when fields are empty', async () => {
    const calls = mockApi({});
    await openApp();

    await fillAndSubmit('', '');

    expect(screen.getByText('Enter your login ID.')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
    expect(calls).toEqual([]);
  });

  it.each([
    ['muallim', '/muallim', 'Muallim home'],
    ['parent', '/parent', 'Parent home'],
    ['student', '/student', 'Student home'],
  ] as const)(
    'signs a %s in, stores both tokens in SecureStore and opens %s',
    async (role, path, title) => {
      const calls = mockApi({ 'POST /auth/login': tokens(role) });
      await openApp();

      await fillAndSubmit(` ${role}.one `, 'correct horse battery');

      expect(await screen.findByText(title)).toBeOnTheScreen();
      expect(screen).toHavePathname(path);
      expect(calls[0]).toMatchObject({
        method: 'POST',
        url: `${API}/auth/login`,
        body: { login_id: `${role}.one`, password: 'correct horse battery' },
      });
      expect(mockSecureStore.get(ACCESS_TOKEN_KEY)).toBe('access-token-value');
      expect(mockSecureStore.get(REFRESH_TOKEN_KEY)).toBe('refresh-token-value');
    },
  );

  it('shows the server message for wrong credentials and stores nothing', async () => {
    mockApi({ 'POST /auth/login': invalidCredentials });
    await openApp();

    await fillAndSubmit('parent.one', 'wrong password');

    expect(await screen.findByText('The login ID or password is incorrect.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    expect(screen.getByLabelText('Password')).toHaveDisplayValue('');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(mockSecureStore.size).toBe(0);
  });

  it('shows server validation errors next to the field', async () => {
    mockApi({
      'POST /auth/login': {
        status: 422,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed.',
            details: [
              {
                field: 'login_id',
                issue: 'String should have at most 64 characters',
              },
            ],
            request_id: null,
          },
        },
      },
    });
    await openApp();

    await fillAndSubmit('parent.one', 'some password');

    expect(await screen.findByText('String should have at most 64 characters')).toBeOnTheScreen();
    expect(screen.getByText('Request validation failed.')).toBeOnTheScreen();
  });

  it('explains a network failure', async () => {
    mockApi({ 'POST /auth/login': new TypeError('Network request failed') });
    await openApp();

    await fillAndSubmit('parent.one', 'some password');

    expect(
      await screen.findByText("Can't reach the server. Check your connection and try again."),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it('does not sign in when the tokens cannot be stored securely', async () => {
    mockApi({ 'POST /auth/login': tokens('parent') });
    secureStoreModule.setItemAsync.mockRejectedValueOnce(new Error('keystore unavailable'));
    await openApp();

    await fillAndSubmit('parent.one', 'correct horse battery');

    expect(await screen.findByText(/couldn't store your session securely/)).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });
});

describe('restoring a session on start', () => {
  function seedTokens() {
    mockSecureStore.set(ACCESS_TOKEN_KEY, 'stored-access');
    mockSecureStore.set(REFRESH_TOKEN_KEY, 'stored-refresh');
  }

  it('opens the role home when the stored token is still valid', async () => {
    seedTokens();
    const calls = mockApi({
      'GET /auth/me': { status: 200, body: user('muallim') },
    });

    await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl: '/' });

    expect(await screen.findByText('Muallim home')).toBeOnTheScreen();
    expect(calls[0].headers.Authorization).toBe('Bearer stored-access');
  });

  it('refreshes an expired access token and stores the new pair', async () => {
    seedTokens();
    let meCalls = 0;
    jest.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input).replace(API, '');
      const reply = (status: number, body: unknown) =>
        Promise.resolve(
          new Response(JSON.stringify(body), {
            status,
            headers: { 'content-type': 'application/json' },
          }),
        );
      if (url === '/auth/me') {
        meCalls += 1;
        const auth = (init?.headers as Record<string, string>).Authorization;
        return auth === 'Bearer access-token-value'
          ? reply(200, user('parent'))
          : reply(401, tokenExpired);
      }
      if (url === '/auth/refresh') {
        expect(JSON.parse(String(init?.body))).toEqual({
          refresh_token: 'stored-refresh',
        });
        return reply(200, tokens('parent').body);
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl: '/' });

    expect(await screen.findByText('Parent home')).toBeOnTheScreen();
    expect(meCalls).toBe(2);
    expect(mockSecureStore.get(ACCESS_TOKEN_KEY)).toBe('access-token-value');
    expect(mockSecureStore.get(REFRESH_TOKEN_KEY)).toBe('refresh-token-value');
  });

  it('clears the tokens and shows sign-in when the refresh is rejected', async () => {
    seedTokens();
    mockApi({
      'GET /auth/me': { status: 401, body: tokenExpired },
      'POST /auth/refresh': { status: 401, body: sessionEnded },
    });

    await openApp();

    await waitFor(() => expect(mockSecureStore.size).toBe(0));
  });

  it('clears a token the server rejects outright', async () => {
    seedTokens();
    const calls = mockApi({
      'GET /auth/me': { status: 401, body: sessionEnded },
    });

    await openApp();

    await waitFor(() => expect(mockSecureStore.size).toBe(0));
    expect(calls).toHaveLength(1); // no refresh attempt for a non-expiry 401
  });

  it('keeps the tokens when the server cannot be reached', async () => {
    seedTokens();
    mockApi({ 'GET /auth/me': new TypeError('Network request failed') });

    await openApp();

    expect(mockSecureStore.get(ACCESS_TOKEN_KEY)).toBe('stored-access');
  });

  it('shows sign-in without calling the API when nothing is stored', async () => {
    const calls = mockApi({});
    await openApp();
    expect(calls).toEqual([]);
  });
});

describe('signing out', () => {
  async function signInAs(role: 'muallim' | 'parent' | 'student', extra: Record<string, Reply>) {
    const calls = mockApi({ 'POST /auth/login': tokens(role), ...extra });
    await openApp();
    await fillAndSubmit(`${role}.one`, 'correct horse battery');
    await screen.findByTestId(`${role}-home`);
    await openAccount(role);
    return calls;
  }

  it('revokes the refresh token, clears SecureStore and returns to sign-in', async () => {
    const calls = await signInAs('student', {
      'POST /auth/logout': { status: 204 },
    });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    await waitFor(() => expect(mockSecureStore.size).toBe(0));
    const logout = calls.find((call) => call.url.endsWith('/auth/logout'));
    expect(logout).toMatchObject({
      method: 'POST',
      headers: { Authorization: 'Bearer access-token-value' },
      body: { refresh_token: 'refresh-token-value' },
    });
  });

  it('signs out on all devices with ?all=true', async () => {
    const calls = await signInAs('parent', {
      'POST /auth/logout?all=true': { status: 204 },
    });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out on all devices' }));

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(calls.some((call) => call.url.endsWith('/auth/logout?all=true'))).toBe(true);
  });

  it('still clears the device when the server cannot be reached', async () => {
    await signInAs('muallim', {
      'POST /auth/logout': new TypeError('Network request failed'),
    });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    await waitFor(() => expect(mockSecureStore.size).toBe(0));
  });

  it('cannot reach a role area after signing out', async () => {
    await signInAs('muallim', { 'POST /auth/logout': { status: 204 } });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByTestId('login-screen');

    expect(screen.queryByTestId('muallim-home')).toBeNull();
    expect(screen).toHavePathname('/login');
  });
});
