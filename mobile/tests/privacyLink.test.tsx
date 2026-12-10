/** MU-063: the privacy policy link on the sign-in screen and in every account section. */
import { screen, userEvent } from '@testing-library/react-native';
import * as Linking from 'expo-linking';

import { privacyPolicyUrl } from '@/config';

import { openAccount, openApp, openSignedIn } from './appHarness';

jest.mock('expo-linking', () => ({
  ...jest.requireActual<object>('expo-linking'),
  openURL: jest.fn(() => Promise.resolve(true)),
}));

const openURL = jest.mocked(Linking.openURL);
// Tests use the development default API address, http://localhost:8010/api/v1.
const PAGE = 'http://localhost:8010/privacy';

beforeEach(() => openURL.mockClear());

describe('privacyPolicyUrl', () => {
  it('is the API server address with /privacy instead of /api/v1', () => {
    expect(privacyPolicyUrl('https://api.example.org/api/v1')).toBe(
      'https://api.example.org/privacy',
    );
    expect(privacyPolicyUrl('https://example.org:8443/muallim/api/v1')).toBe(
      'https://example.org:8443/muallim/privacy',
    );
  });
});

describe('privacy policy link', () => {
  it('opens the policy from the sign-in screen', async () => {
    await openApp();
    await userEvent.setup().press(screen.getByRole('link', { name: 'Privacy policy' }));
    expect(openURL).toHaveBeenCalledWith(PAGE);
  });

  it.each(['muallim', 'parent', 'student'] as const)(
    'opens the policy from the %s account section',
    async (role) => {
      await openSignedIn(role, '/', {});
      await openAccount(role);
      await userEvent.setup().press(screen.getByRole('link', { name: 'Privacy policy' }));
      expect(openURL).toHaveBeenCalledWith(PAGE);
    },
  );

  it('stays on the screen when no browser can open it', async () => {
    openURL.mockRejectedValueOnce(new Error('No browser'));
    await openApp();
    await userEvent.setup().press(screen.getByRole('link', { name: 'Privacy policy' }));
    expect(screen.getByTestId('login-screen')).toBeOnTheScreen();
  });
});
