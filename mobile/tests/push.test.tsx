/** MU-065: phone notifications for parents and students. */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';

import { pushProjectId } from '@/features/push/config';

import { openAccount, openSignedIn, type Call } from './appHarness';
import {
  answerWith,
  receiveNotification,
  setPermission,
  tapNotification,
} from './notificationsMock';

jest.mock('@/features/push/config', () => ({
  ...jest.requireActual<object>('@/features/push/config'),
  pushProjectId: jest.fn(() => 'test-project-id'),
}));

const projectId = jest.mocked(pushProjectId);
const TOKEN = 'ExponentPushToken[test-phone-0001]';

const devices = {
  'PUT /devices': { status: 204 },
  'POST /devices/remove': { status: 204 },
  'POST /auth/logout': { status: 204 },
  'GET /notifications': { status: 200, body: { items: [], next_cursor: null } },
};

const sent = (calls: Call[], key: string) =>
  calls.filter((call) => `${call.method} ${call.path}` === key);

beforeEach(() => projectId.mockReturnValue('test-project-id'));

describe('phone notifications (MU-065)', () => {
  it('a parent turns them on from Profile; the phone is registered', async () => {
    const calls = await openSignedIn('parent', '/', devices);
    await openAccount('parent');
    expect(await screen.findByText(/^Off: turn them on/)).toBeOnTheScreen();
    expect(sent(calls, 'PUT /devices')).toHaveLength(0); // never asked at start-up

    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Turn on phone notifications' }));

    expect(await screen.findByText(/^On: new homework/)).toBeOnTheScreen();
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: 'test-project-id',
    });
    expect(sent(calls, 'PUT /devices').map((call) => call.body)).toEqual([
      { token: TOKEN, platform: 'ios' },
    ]);
  });

  it('registers again quietly on sign-in when already allowed, and removes it on sign-out', async () => {
    setPermission(true);
    const calls = await openSignedIn('student', '/', devices);
    await waitFor(() => expect(sent(calls, 'PUT /devices')).toHaveLength(1));
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();

    await openAccount('student');
    expect(await screen.findByText(/^On: new homework/)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() =>
      expect(sent(calls, 'POST /devices/remove').map((call) => call.body)).toEqual([
        { token: TOKEN },
      ]),
    );
    const order = calls.map((call) => `${call.method} ${call.path}`);
    expect(order.indexOf('POST /devices/remove')).toBeLessThan(order.indexOf('POST /auth/logout'));
  });

  it('says so when refused, and offers the phone settings once it cannot ask again', async () => {
    answerWith(false, false);
    const calls = await openSignedIn('parent', '/', devices);
    await openAccount('parent');
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Turn on phone notifications' }));

    expect(await screen.findByText("Turned off in this phone's settings.")).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open phone settings' })).toBeOnTheScreen();
    expect(sent(calls, 'PUT /devices')).toHaveLength(0);
  });

  it('offers to try again when the phone could not be registered', async () => {
    const calls = await openSignedIn('parent', '/', {
      ...devices,
      'PUT /devices': new TypeError('Network request failed'),
    });
    await openAccount('parent');
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Turn on phone notifications' }));

    expect(await screen.findByText(/could not be turned on/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Turn on phone notifications' })).toBeOnTheScreen();
    expect(sent(calls, 'PUT /devices')).toHaveLength(1);
  });

  it('is not offered to the Muallim', async () => {
    setPermission(true);
    const calls = await openSignedIn('muallim', '/', devices);
    await openAccount('muallim');
    expect(screen.queryByTestId('push-setting')).toBeNull();
    expect(sent(calls, 'PUT /devices')).toHaveLength(0);
  });

  it('is not offered without an Expo project', async () => {
    projectId.mockReturnValue(null);
    setPermission(true);
    const calls = await openSignedIn('parent', '/', devices);
    await openAccount('parent');
    expect(screen.queryByTestId('push-setting')).toBeNull();
    expect(sent(calls, 'PUT /devices')).toHaveLength(0);
  });

  it('opens the alerts when a notification is tapped, and refreshes when one arrives', async () => {
    const calls = await openSignedIn('parent', '/', devices);
    await screen.findByLabelText(/^Home, tab/);
    const counts = () => sent(calls, 'GET /notifications/unread-count').length;
    const before = counts();
    await act(async () => receiveNotification());
    await waitFor(() => expect(counts()).toBeGreaterThan(before));

    await act(async () => tapNotification());
    expect(await screen.findByTestId('parent-notifications')).toBeOnTheScreen();
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  });
});
