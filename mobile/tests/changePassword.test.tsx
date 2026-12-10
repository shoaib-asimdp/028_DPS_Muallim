import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, validateChangePassword } from '@/auth';

import {
  API,
  fillAndSubmit,
  mockApi,
  openAccount,
  openApp,
  tokens,
  user,
  type Reply,
} from './appHarness';
import { mockSecureStore } from './secureStoreMock';

const NEW = 'my own new passphrase';

const changed = (role: 'muallim' | 'parent' | 'student') => ({
  status: 200,
  body: {
    ...tokens(role).body,
    access_token: 'access-after-change',
    refresh_token: 'refresh-after-change',
  },
});

const validationError = (field: string, issue: string) => ({
  status: 422,
  body: {
    error: {
      code: 'VALIDATION_ERROR',
      message: 'The password could not be changed.',
      details: [{ field, issue }],
      request_id: null,
    },
  },
});

async function signInWith(
  role: 'muallim' | 'parent' | 'student',
  forced: boolean,
  extra: Record<string, Reply> = {},
) {
  const calls = mockApi({ 'POST /auth/login': tokens(role, forced), ...extra });
  await openApp();
  await fillAndSubmit(`${role}.one`, 'temporary password');
  return calls;
}

async function fillChange(current: string, next: string, confirm = next) {
  const person = userEvent.setup();
  if (current) {
    await person.type(screen.getByLabelText('Current password'), current);
  }
  if (next) {
    await person.type(screen.getByLabelText('New password'), next);
  }
  if (confirm) {
    await person.type(screen.getByLabelText('Confirm new password'), confirm);
  }
  await person.press(screen.getByRole('button', { name: 'Save new password' }));
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('change-password form validation', () => {
  const valid = { currentPassword: 'old password!', newPassword: NEW, confirmPassword: NEW };

  it('accepts a valid change', () => {
    expect(validateChangePassword(valid)).toEqual({ ok: true, values: valid });
  });

  it.each([
    [{ currentPassword: '' }, 'currentPassword', 'Enter your current password.'],
    [{ newPassword: '', confirmPassword: '' }, 'newPassword', 'Enter a new password.'],
    [{ newPassword: '   ', confirmPassword: '   ' }, 'newPassword', 'Enter a new password.'],
    [
      { newPassword: 'short', confirmPassword: 'short' },
      'newPassword',
      'Use at least 10 characters.',
    ],
    [
      { newPassword: 'x'.repeat(73), confirmPassword: 'x'.repeat(73) },
      'newPassword',
      'This password is too long.',
    ],
    // 30 Arabic letters are 60 bytes (fine); 40 are 80 bytes (over the 72-byte limit).
    [
      { newPassword: 'ب'.repeat(40), confirmPassword: 'ب'.repeat(40) },
      'newPassword',
      'This password is too long.',
    ],
    [{ confirmPassword: 'something else' }, 'confirmPassword', "The passwords don't match."],
    [
      { newPassword: 'old password!', confirmPassword: 'old password!' },
      'newPassword',
      'Choose a password different from your current one.',
    ],
  ])('rejects %j', (override, field, message) => {
    const result = validateChangePassword({ ...valid, ...override });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[field as keyof typeof result.errors]).toBe(message);
  });

  it('allows non-English passwords within 72 bytes', () => {
    const arabic = 'ب'.repeat(30);
    expect(
      validateChangePassword({ ...valid, newPassword: arabic, confirmPassword: arabic }).ok,
    ).toBe(true);
  });
});

describe('forced change after signing in with a temporary password', () => {
  it('opens the change screen instead of the home', async () => {
    await signInWith('parent', true);

    expect(await screen.findByText('Choose your own password')).toBeOnTheScreen();
    expect(screen).toHavePathname('/change-password');
    expect(screen.queryByTestId('parent-home')).toBeNull();
  });

  it('keeps role areas closed until the password is changed', async () => {
    // Restored session of a student who still has a temporary password, opening a role URL.
    mockSecureStore.set(ACCESS_TOKEN_KEY, 'stored-access');
    mockSecureStore.set(REFRESH_TOKEN_KEY, 'stored-refresh');
    mockApi({ 'GET /auth/me': { status: 200, body: user('student', true) } });

    await renderRouter({ appDir: 'src/app', overrides: {} }, { initialUrl: '/student' });

    expect(await screen.findByTestId('change-password-screen')).toBeOnTheScreen();
    expect(screen).toHavePathname('/change-password');
    expect(screen.queryByTestId('student-home')).toBeNull();
  });

  it('saves the new pair and opens the home after a successful change', async () => {
    const calls = await signInWith('parent', true, {
      'POST /auth/change-password': changed('parent'),
    });
    await screen.findByTestId('change-password-screen');

    await fillChange('temporary password', NEW);

    expect(await screen.findByText('Parent home')).toBeOnTheScreen();
    expect(screen).toHavePathname('/parent');
    const request = calls.find((call) => call.url === `${API}/auth/change-password`);
    expect(request).toMatchObject({
      method: 'POST',
      headers: { Authorization: 'Bearer access-token-value' },
      body: { current_password: 'temporary password', new_password: NEW },
    });
    await waitFor(() => expect(mockSecureStore.get(ACCESS_TOKEN_KEY)).toBe('access-after-change'));
    expect(mockSecureStore.get(REFRESH_TOKEN_KEY)).toBe('refresh-after-change');
  });

  it('shows a wrong current password next to that field and stays on the screen', async () => {
    await signInWith('parent', true, {
      'POST /auth/change-password': validationError(
        'current_password',
        'The current password is incorrect.',
      ),
    });
    await screen.findByTestId('change-password-screen');

    await fillChange('not my password', NEW);

    expect(await screen.findByText('The current password is incorrect.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/change-password');
    expect(mockSecureStore.get(ACCESS_TOKEN_KEY)).toBe('access-token-value'); // still signed in
  });

  it('checks the form before calling the server', async () => {
    const calls = await signInWith('parent', true);
    await screen.findByTestId('change-password-screen');

    await fillChange('temporary password', NEW, 'a different one!!');

    expect(screen.getByText("The passwords don't match.")).toBeOnTheScreen();
    expect(calls.some((call) => call.url.endsWith('/auth/change-password'))).toBe(false);
  });

  it('offers signing out instead', async () => {
    await signInWith('parent', true, { 'POST /auth/logout': { status: 204 } });
    await screen.findByTestId('change-password-screen');

    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });
});

describe('voluntary change from the home screen', () => {
  it('opens from More and can be cancelled', async () => {
    await signInWith('muallim', false);
    await screen.findByTestId('muallim-home');
    await openAccount('muallim');

    await userEvent.setup().press(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByTestId('change-password-screen')).toBeOnTheScreen();
    expect(
      screen.getByText('Changing your password signs you out on your other devices.'),
    ).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByTestId('muallim-more')).toBeOnTheScreen();
  });

  it('returns to More after a successful change', async () => {
    await signInWith('muallim', false, { 'POST /auth/change-password': changed('muallim') });
    await screen.findByTestId('muallim-home');
    await openAccount('muallim');
    await userEvent.setup().press(screen.getByRole('button', { name: 'Change password' }));
    await screen.findByTestId('change-password-screen');

    await fillChange('temporary password', NEW);

    expect(await screen.findByTestId('muallim-more')).toBeOnTheScreen();
  });
});
