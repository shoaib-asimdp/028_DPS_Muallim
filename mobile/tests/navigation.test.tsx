import { render, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { ErrorBoundary } from '@/app/_layout';
import { AuthProvider } from '@/auth';
import { RootNavigator } from '@/navigation/RootNavigator';
import { SessionProvider, type Session } from '@/session';

const APP_DIR = 'src/app';

/** Render the real route tree with the real root navigator and a given session. */
function renderApp(session: Session, initialUrl = '/') {
  // The real AuthProvider (sign-in screen needs it) with the session overridden: the
  // nearest SessionProvider wins, so the guards see the injected session.
  function TestRootLayout() {
    return (
      <AuthProvider>
        <SessionProvider session={session}>
          <RootNavigator />
        </SessionProvider>
      </AuthProvider>
    );
  }
  return renderRouter({ appDir: APP_DIR, overrides: { _layout: TestRootLayout } }, { initialUrl });
}

const signedIn = (role: 'muallim' | 'parent' | 'student'): Session => ({
  status: 'signedIn',
  role,
});

describe('root layout', () => {
  it('renders the app and lands a signed-out user on the sign-in placeholder', async () => {
    await renderRouter({ appDir: APP_DIR, overrides: {} }, { initialUrl: '/' });

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeOnTheScreen();
  });

  it('shows the loading screen while the session is being initialised', async () => {
    await renderApp({ status: 'loading' });

    expect(screen.getByTestId('loading-state')).toBeOnTheScreen();
    expect(screen.queryByTestId('login-screen')).toBeNull();
  });
});

describe('initial route', () => {
  it('redirects a signed-out user to /login', async () => {
    await renderApp({ status: 'signedOut' });

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it.each([
    ['muallim', '/muallim', 'Muallim home'],
    ['parent', '/parent', 'Parent home'],
    ['student', '/student', 'Student home'],
  ] as const)('sends a %s to %s', async (role, path, title) => {
    await renderApp(signedIn(role));

    expect(await screen.findByTestId(`${role}-home`)).toBeOnTheScreen();
    expect(screen).toHavePathname(path);
    expect(screen.getByText(title)).toBeOnTheScreen();
    // Muallim and student homes are placeholders until their dashboards (MU-041, MU-043).
    if (role !== 'parent') {
      expect(screen.getByText('Coming soon')).toBeOnTheScreen();
    }
  });
});

describe('role isolation (UX guard; the API enforces permissions)', () => {
  it.each([
    ['parent', '/muallim', '/parent'],
    ['student', '/parent', '/student'],
    ['muallim', '/student', '/muallim'],
  ] as const)('a %s opening %s is sent back to %s', async (role, foreignUrl, home) => {
    await renderApp(signedIn(role), foreignUrl);

    expect(await screen.findByTestId(`${role}-home`)).toBeOnTheScreen();
    expect(screen).toHavePathname(home);
    expect(screen.queryByTestId(`${foreignUrl.slice(1)}-home`)).toBeNull();
  });

  it('a signed-out user opening a role URL is sent to sign-in', async () => {
    await renderApp({ status: 'signedOut' }, '/muallim');

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    expect(screen.queryByTestId('muallim-home')).toBeNull();
  });

  it('a signed-in user opening /login goes to their own home', async () => {
    await renderApp(signedIn('student'), '/login');

    expect(await screen.findByTestId('student-home')).toBeOnTheScreen();
    expect(screen).toHavePathname('/student');
  });
});

describe('not-found route', () => {
  it('renders for an unknown URL', async () => {
    await renderApp({ status: 'signedOut' }, '/does-not-exist');

    expect(await screen.findByTestId('not-found')).toBeOnTheScreen();
    expect(screen.getAllByText('Page not found').length).toBeGreaterThan(0);
    expect(screen).toHavePathname('/does-not-exist');
  });

  it('offers a way back to the start screen', async () => {
    await renderApp({ status: 'signedOut' }, '/does-not-exist');

    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: 'Go to the start screen' }));

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });
});

describe('root error boundary', () => {
  it('shows a safe error screen without technical details and can retry', async () => {
    const retry = jest.fn(() => Promise.resolve());

    await render(<ErrorBoundary error={new Error('SQL secret stack trace')} retry={retry} />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('Something went wrong')).toBeOnTheScreen();
    expect(screen.queryByText(/SQL secret/)).not.toBeOnTheScreen();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
