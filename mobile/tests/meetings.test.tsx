/** MU-069: each student's meeting link, invitations, and joining from the family's home. */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import { inAppMeetingUrl, meetingId, timeOf } from '@/features/meetings/format';
import { notificationTarget } from '@/features/notifications/target';

import { openSignedIn, user, type Call, type Route } from './appHarness';
import { receiveNotification } from './notificationsMock';

jest.mock('expo-linking', () => ({
  ...jest.requireActual<object>('expo-linking'),
  openURL: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('expo-web-browser', () => ({
  ...jest.requireActual<object>('expo-web-browser'),
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'dismiss' })),
}));
const openURL = jest.mocked(Linking.openURL);
const openBrowser = jest.mocked(WebBrowser.openBrowserAsync);
beforeEach(() => {
  openURL.mockClear();
  openBrowser.mockClear();
});
/** Meetings open inside the app, in Muallim's own task on Android (MU-077). */
const IN_APP = expect.objectContaining({ createTask: false, showInRecents: false });

const AISHA = '11111111-1111-4111-8111-111111111111';
const ZOOM_LINK = 'https://us02web.zoom.us/j/81234567890?pwd=AbC123';
/** Zoom's join-from-browser page for ZOOM_LINK, so the class stays in the app. */
const ZOOM_IN_APP = 'https://us02web.zoom.us/wc/join/81234567890?pwd=AbC123';
const MEET_LINK = 'https://meet.google.com/abc-defg-hij';
const student = (status = 'active') => ({
  id: AISHA,
  full_name: 'Aisha Khan',
  enrolled_on: '2026-01-10',
  status,
  left_on: status === 'left' ? '2026-12-01' : null,
  muallim_notes: null,
  has_login: true,
  login: null,
  created_at: '2026-01-10T08:00:00Z',
  updated_at: '2026-01-10T08:00:00Z',
});
const room = (provider = 'zoom', join_url = ZOOM_LINK) => ({
  student_id: AISHA,
  provider,
  join_url,
  updated_at: '2026-12-10T08:00:00Z',
});
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const invitation = (extra: Record<string, unknown> = {}) => ({
  id: 'inv-1',
  student_id: AISHA,
  student_name: 'Aisha Khan',
  provider: 'zoom',
  join_url: ZOOM_LINK,
  sent_at: new Date().toISOString(),
  expires_at: inMinutes(90),
  joined_at: null,
  ended_at: null,
  joined_by_name: null,
  ...extra,
});

/** A fake server for one student's meeting that keeps what the Muallim does. */
function fakeMeeting(initial: { room?: unknown; open?: unknown; status?: string } = {}) {
  const state = { room: initial.room ?? null, open: initial.open ?? null };
  const routes: Record<string, Route> = {
    [`GET /students/${AISHA}`]: { status: 200, body: student(initial.status) },
    [`GET /students/${AISHA}/meeting-room`]: () => ({ status: 200, body: state.room }),
    [`PUT /students/${AISHA}/meeting-room`]: (call: Call) => {
      const body = call.body as { provider: string; join_url: string };
      if (!body.join_url.includes(body.provider === 'zoom' ? 'zoom.us' : 'meet.google.com')) {
        return {
          status: 422,
          body: {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'The meeting link was not saved.',
              details: [{ field: 'join_url', issue: 'Paste a Google Meet meeting link.' }],
            },
          },
        };
      }
      state.room = room(body.provider, body.join_url);
      return { status: 200, body: state.room };
    },
    [`DELETE /students/${AISHA}/meeting-room`]: () => {
      state.room = null;
      state.open = null;
      return { status: 204 };
    },
    [`GET /students/${AISHA}/meeting-invitations/open`]: () => ({ status: 200, body: state.open }),
    [`POST /students/${AISHA}/meeting-invitations`]: (call: Call) => {
      const { minutes } = call.body as { minutes: number };
      state.open = invitation({ expires_at: inMinutes(minutes) });
      return { status: 201, body: state.open };
    },
    [`POST /students/${AISHA}/meeting-invitations/inv-1/end`]: () => {
      const ended = { ...(state.open as object), ended_at: new Date().toISOString() };
      state.open = null;
      return { status: 200, body: ended };
    },
  };
  return { state, routes };
}

async function openStudent(fake: ReturnType<typeof fakeMeeting>) {
  const calls = await openSignedIn('muallim', `/muallim/students/${AISHA}`, fake.routes);
  const section = await screen.findByTestId('student-meeting');
  return { calls, section, person: userEvent.setup() };
}

describe("the Muallim and a student's online class (MU-069)", () => {
  it("saves a student's link, showing the server's check on the field", async () => {
    const fake = fakeMeeting();
    const { calls, section, person } = await openStudent(fake);
    expect(await within(section).findByText(/^No meeting link yet/)).toBeOnTheScreen();
    expect(within(section).queryByRole('button', { name: /Send invitation/ })).toBeNull();
    await person.press(within(section).getByRole('button', { name: 'Add meeting link' }));

    await screen.findByTestId('meeting-link');
    expect(screen.getByRole('radio', { name: 'Zoom' })).toBeSelected();
    expect(screen.getByText(/Keep the waiting room on in Zoom/)).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Paste the meeting link.')).toBeOnTheScreen();
    await person.press(screen.getByRole('radio', { name: 'Google Meet' }));
    expect(screen.getByText(/admit only this student when they ask to join/)).toBeOnTheScreen();
    await person.type(screen.getByLabelText('Meeting link'), ZOOM_LINK);
    await person.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Paste a Google Meet meeting link.')).toBeOnTheScreen();

    await person.clear(screen.getByLabelText('Meeting link'));
    await person.type(screen.getByLabelText('Meeting link'), ` ${MEET_LINK} `);
    await person.press(screen.getByRole('button', { name: 'Save' }));
    const back = await screen.findByTestId('student-meeting');
    expect(await within(back).findByText('Google Meet link saved.')).toBeOnTheScreen();
    expect(calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([
      { provider: 'google_meet', join_url: ZOOM_LINK },
      { provider: 'google_meet', join_url: MEET_LINK },
    ]);
  });

  it('sends an invitation, starts the meeting and ends it', async () => {
    const fake = fakeMeeting({ room: room() });
    const { calls, section, person } = await openStudent(fake);
    expect(await within(section).findByText('Zoom link saved.')).toBeOnTheScreen();
    expect(within(section).getByRole('radio', { name: '60 min' })).toBeSelected();
    await person.press(within(section).getByRole('radio', { name: '90 min' }));
    await person.press(
      within(section).getByRole('button', { name: 'Send invitation to Aisha Khan' }),
    );

    expect(await within(section).findByText('Invitation open')).toBeOnTheScreen();
    expect(within(section).getByText('Not joined yet')).toBeOnTheScreen();
    const until = timeOf((fake.state.open as { expires_at: string }).expires_at);
    expect(within(section).getByText(`Aisha Khan can join until ${until}.`)).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ minutes: 90 });
    expect(within(section).queryByRole('button', { name: /Send invitation/ })).toBeNull();

    await person.press(within(section).getByRole('button', { name: 'Start Zoom meeting' }));
    expect(openBrowser).toHaveBeenCalledWith(ZOOM_IN_APP, IN_APP);
    await person.press(within(section).getByRole('button', { name: 'End invitation' }));
    expect(
      await within(section).findByRole('button', { name: 'Send invitation to Aisha Khan' }),
    ).toBeOnTheScreen();
    expect(within(section).queryByText('Invitation open')).toBeNull();
  });

  it('shows when the student joined', async () => {
    const joinedAt = new Date().toISOString();
    const fake = fakeMeeting({ room: room(), open: invitation({ joined_at: joinedAt }) });
    const { section } = await openStudent(fake);
    expect(await within(section).findByText(`Joined at ${timeOf(joinedAt)}`)).toBeOnTheScreen();
  });

  it('removes the link after asking', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.style === 'destructive')?.onPress?.();
    });
    const fake = fakeMeeting({ room: room() });
    const { calls, section, person } = await openStudent(fake);
    await person.press(
      await within(section).findByRole('button', { name: 'Change or remove link' }),
    );
    await screen.findByTestId('meeting-link');
    expect(screen.getByLabelText('Meeting link')).toHaveDisplayValue(ZOOM_LINK);
    await person.press(screen.getByRole('button', { name: 'Remove link' }));
    expect(alert).toHaveBeenCalledWith(
      "Remove Aisha Khan's meeting link?",
      'An open invitation ends with it.',
      expect.any(Array),
    );
    const back = await screen.findByTestId('student-meeting');
    expect(await within(back).findByText(/^No meeting link yet/)).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
    alert.mockRestore();
  });

  it('offers nothing new for an archived student', async () => {
    const fake = fakeMeeting({ room: room(), status: 'left' });
    const { section } = await openStudent(fake);
    expect(await within(section).findByText('Zoom link saved.')).toBeOnTheScreen();
    expect(within(section).queryByRole('button', { name: /Send invitation/ })).toBeNull();
    expect(within(section).queryByRole('button', { name: 'Change or remove link' })).toBeNull();
  });
});

describe('joining from home (MU-069)', () => {
  const joinRoute = `POST /students/${AISHA}/meeting-invitations/inv-1/joined`;

  it('shows the student their class and opens it after telling the Muallim', async () => {
    const item = invitation();
    const calls = await openSignedIn('student', '/student', {
      'GET /meeting-invitations/open': { status: 200, body: [item] },
      [joinRoute]: { status: 200, body: { ...item, joined_at: new Date().toISOString() } },
    });
    const card = await screen.findByTestId(`class-${AISHA}`);
    expect(within(card).getByText('Online class now')).toBeOnTheScreen();
    expect(
      within(card).getByText(
        `Aisha Khan is invited to a Zoom class until ${timeOf(item.expires_at)}.`,
      ),
    ).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(within(card).getByRole('button', { name: 'Join class for Aisha Khan' }));
    await waitFor(() => expect(openBrowser).toHaveBeenCalledWith(ZOOM_IN_APP, IN_APP));
    const joinedAt = calls.findIndex((c) => c.method === 'POST');
    expect(calls[joinedAt].path).toBe(`/students/${AISHA}/meeting-invitations/inv-1/joined`);
  });

  it('shows the class as soon as its notification arrives', async () => {
    let invited = false;
    await openSignedIn('student', '/student', {
      'GET /meeting-invitations/open': () => ({
        status: 200,
        body: invited ? [invitation()] : [],
      }),
    });
    await screen.findByTestId('student-home');
    expect(screen.queryByTestId('join-class')).toBeNull();
    invited = true;
    receiveNotification();
    expect(await screen.findByTestId(`class-${AISHA}`)).toBeOnTheScreen();
  });

  it('shows nothing without an open class', async () => {
    await openSignedIn('student', '/student', {
      'GET /meeting-invitations/open': { status: 200, body: [] },
    });
    await screen.findByTestId('student-home');
    expect(screen.queryByTestId('join-class')).toBeNull();
  });

  it("tells a parent when the child's class has already ended, and opens nothing", async () => {
    await openSignedIn('parent', '/parent', {
      'GET /auth/me': {
        status: 200,
        body: {
          ...user('parent'),
          children: [{ id: AISHA, full_name: 'Aisha Khan', status: 'active' }],
        },
      },
      'GET /meeting-invitations/open': { status: 200, body: [invitation()] },
      [joinRoute]: {
        status: 409,
        body: { error: { code: 'CONFLICT', message: 'This class invitation has ended.' } },
      },
    });
    const card = await screen.findByTestId(`class-${AISHA}`);
    await userEvent.setup().press(within(card).getByRole('button', { name: /^Join class/ }));
    expect(await within(card).findByText('This class invitation has ended.')).toBeOnTheScreen();
    expect(openBrowser).not.toHaveBeenCalled();
  });

  it('opens home from a class notification', () => {
    expect(notificationTarget('parent', { type: 'meeting_invitation' })).toBe('/parent');
    expect(notificationTarget('student', { type: 'meeting_invitation' })).toBe('/student');
  });

  it("shows times on the phone's clock", () => {
    expect(timeOf(new Date(2026, 11, 10, 9, 5).toISOString())).toBe('09:05');
    expect(timeOf('not a time')).toBe('not a time');
  });
});

describe('starting class in one tap (MU-076)', () => {
  it.each([
    ['https://us02web.zoom.us/j/81234567890?pwd=AbC123', 'Meeting ID 812 3456 7890'],
    ['https://zoom.us/j/8123456789', 'Meeting ID 812 345 6789'],
    ['https://zoom.us/j/812345678', 'Meeting ID 812 345 678'],
    ['https://zoom.us/my/ustad.aisha', 'Personal link ustad.aisha'],
    ['https://meet.google.com/abc-defg-hij', 'Meeting code abc-defg-hij'],
    ['not a link', null],
  ])('reads %s as %p', (url, expected) => {
    expect(meetingId(url)).toBe(expected);
  });

  it("shows the student's own meeting ID and goes straight into it, inviting them", async () => {
    const fake = fakeMeeting({ room: room() });
    const { calls, section, person } = await openStudent(fake);
    expect(await within(section).findByTestId('meeting-id')).toHaveTextContent(
      'Meeting ID 812 3456 7890',
    );
    await person.press(within(section).getByRole('radio', { name: '90 min' }));
    expect(
      within(section).getByText(
        "Opens Aisha Khan's own meeting here in Muallim and invites them for 90 min. Tap Done to come back.",
      ),
    ).toBeOnTheScreen();
    const start = within(section).getByRole('button', { name: 'Start Zoom meeting' });
    expect(within(start).getByTestId('brand-zoom', { includeHiddenElements: true })).toBeTruthy();

    await person.press(start);

    await waitFor(() => expect(openBrowser).toHaveBeenCalledWith(ZOOM_IN_APP, IN_APP));
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ minutes: 90 }]);
    expect(await within(section).findByText('Invitation open')).toBeOnTheScreen();
  });

  it('does not invite again when the class is already open', async () => {
    const fake = fakeMeeting({ room: room(), open: invitation() });
    const { calls, section, person } = await openStudent(fake);
    await within(section).findByText('Invitation open');
    await person.press(within(section).getByRole('button', { name: 'Start Zoom meeting' }));
    await waitFor(() => expect(openBrowser).toHaveBeenCalledWith(ZOOM_IN_APP, IN_APP));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it("still opens the meeting when the invitation can't be sent, and says so", async () => {
    const fake = fakeMeeting({ room: room() });
    fake.routes[`POST /students/${AISHA}/meeting-invitations`] = {
      status: 409,
      body: { error: { code: 'CONFLICT', message: 'Try again in a moment.' } },
    };
    const { section, person } = await openStudent(fake);
    await person.press(await within(section).findByRole('button', { name: 'Start Zoom meeting' }));
    await waitFor(() => expect(openBrowser).toHaveBeenCalledWith(ZOOM_IN_APP, IN_APP));
    expect(await within(section).findByRole('alert')).toHaveTextContent(
      'The meeting opened, but Aisha Khan was not invited: Try again in a moment.',
    );
  });

  it('offers no start for an archived student', async () => {
    const fake = fakeMeeting({ room: room(), status: 'left' });
    const { section } = await openStudent(fake);
    await within(section).findByText('Zoom link saved.');
    expect(within(section).queryByRole('button', { name: 'Start Zoom meeting' })).toBeNull();
  });

  it("starts a student's class from the student list with the meeting app's logo", async () => {
    const fake = fakeMeeting({ room: room() });
    const bilal = { ...student(), id: 'b', full_name: 'Bilal Ahmed', meeting_provider: null };
    const zainab = {
      ...student(),
      id: 'z',
      full_name: 'Zainab Ali',
      meeting_provider: 'google_meet',
    };
    const calls = await openSignedIn('muallim', '/muallim/students', {
      ...fake.routes,
      'GET /students': {
        status: 200,
        body: {
          items: [
            { ...student(), meeting_provider: 'zoom' },
            bilal,
            zainab,
            { ...student('left'), id: 'o', full_name: 'Omar Farooq', meeting_provider: 'zoom' },
          ],
          total: 4,
          limit: 20,
          offset: 0,
        },
      },
    });
    const start = await screen.findByRole('button', { name: 'Start Zoom meeting for Aisha Khan' });
    expect(within(start).getByTestId('brand-zoom', { includeHiddenElements: true })).toBeTruthy();
    expect(
      within(
        screen.getByRole('button', { name: 'Start Google Meet meeting for Zainab Ali' }),
      ).getByTestId('brand-googlemeet', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /meeting for Bilal Ahmed/ })).toBeNull(); // no link
    expect(screen.getByText('Omar Farooq')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /meeting for Omar Farooq/ })).toBeNull(); // archived

    await userEvent.setup().press(start);

    await waitFor(() => expect(openBrowser).toHaveBeenCalledWith(ZOOM_IN_APP, IN_APP));
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ minutes: 60 }]);
  });
});

describe('the meeting opens inside the app (MU-077)', () => {
  it.each([
    [ZOOM_LINK, ZOOM_IN_APP],
    ['https://zoom.us/j/8123456789', 'https://zoom.us/wc/join/8123456789'],
    ['https://zoom.us/my/ustad.aisha', 'https://zoom.us/my/ustad.aisha'],
    [MEET_LINK, MEET_LINK],
    ['https://example.com/j/81234567890', 'https://example.com/j/81234567890'],
    ['not a link', 'not a link'],
  ])('opens %s as %s', (url, expected) => {
    expect(inAppMeetingUrl(url)).toBe(expected);
  });

  it('opens Google Meet in the in-app browser as it is', async () => {
    const fake = fakeMeeting({ room: room('google_meet', MEET_LINK) });
    const { section, person } = await openStudent(fake);
    await person.press(
      await within(section).findByRole('button', { name: 'Start Google Meet meeting' }),
    );
    await waitFor(() => expect(openBrowser).toHaveBeenCalledWith(MEET_LINK, IN_APP));
    expect(openURL).not.toHaveBeenCalled();
  });

  it('falls back to opening the link outside when there is no in-app browser', async () => {
    openBrowser.mockRejectedValueOnce(new Error('no browser'));
    const fake = fakeMeeting({ room: room() });
    const { section, person } = await openStudent(fake);
    await person.press(await within(section).findByRole('button', { name: 'Start Zoom meeting' }));
    await waitFor(() => expect(openURL).toHaveBeenCalledWith(ZOOM_LINK));
  });
});
