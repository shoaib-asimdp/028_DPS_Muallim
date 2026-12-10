/** MU-075: WhatsApp for the Muallim, and the real Zoom, Google Meet and WhatsApp logos. */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { classOpenMessage } from '@/features/whatsapp/messages';
import { LOCAL_CALLING_CODE, whatsappNumber, whatsappUrl } from '@/features/whatsapp/whatsapp';

import { openSignedIn, type Route } from './appHarness';

const openURL = jest.spyOn(Linking, 'openURL');
beforeEach(() => openURL.mockReset().mockResolvedValue(undefined));

const AISHA = '11111111-1111-4111-8111-111111111111';
const ZOOM_LINK = 'https://us02web.zoom.us/j/81234567890?pwd=AbC123';
const student = {
  id: AISHA,
  full_name: 'Aisha Khan',
  enrolled_on: '2026-01-10',
  status: 'active',
  left_on: null,
  muallim_notes: null,
  has_login: true,
  login: null,
  created_at: '2026-01-10T08:00:00Z',
  updated_at: '2026-01-10T08:00:00Z',
};
const parent = (extra: Record<string, unknown> = {}) => ({
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  full_name: 'Aslam Khan',
  login_id: 'aslam.k',
  phone: '0300 1234567',
  is_active: true,
  relationship: 'father',
  ...extra,
});
const parentAccount = (phone: string | null) => ({
  ...parent({ phone }),
  must_change_password: false,
  last_login_at: null,
  children: [{ id: AISHA, full_name: 'Aisha Khan', status: 'active', relationship: 'father' }],
});
const invitation = {
  id: 'inv-1',
  student_id: AISHA,
  student_name: 'Aisha Khan',
  provider: 'zoom',
  join_url: ZOOM_LINK,
  sent_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
  joined_at: null,
  ended_at: null,
  joined_by_name: null,
};

describe('WhatsApp numbers', () => {
  it.each([
    ['+92 300 1234567', '923001234567'],
    ['0092 300 1234567', '923001234567'],
    ['0300-1234567', `${LOCAL_CALLING_CODE}3001234567`],
    ['(0300) 123 4567', '923001234567'],
    ['+44 7700 900123', '447700900123'],
    ['12345', null],
    ['', null],
    [null, null],
  ])('reads %p as %p', (phone, expected) => {
    expect(whatsappNumber(phone)).toBe(expected);
  });

  it('puts a ready message in the link, encoded', () => {
    expect(whatsappUrl('+92 300 1234567', 'Salaam & hello?')).toBe(
      'https://wa.me/923001234567?text=Salaam%20%26%20hello%3F',
    );
    expect(whatsappUrl('+92 300 1234567')).toBe('https://wa.me/923001234567');
    expect(whatsappUrl('123')).toBeNull();
  });

  it('never puts the class link in the class message', () => {
    const message = classOpenMessage('Aisha Khan', 'Zoom', '18:00');
    expect(message).toContain('Aisha');
    expect(message).toContain('Muallim app');
    expect(message).not.toMatch(/https?:/);
  });
});

describe('on the parent screen', () => {
  const open = (phone: string | null) =>
    openSignedIn('muallim', `/muallim/parents/${parent().id}`, {
      [`GET /parents/${parent().id}`]: { status: 200, body: parentAccount(phone) },
    });

  it('messages the parent on WhatsApp, with its logo', async () => {
    await open('0300 1234567');
    const button = await screen.findByRole('button', { name: 'Message Aslam Khan on WhatsApp' });
    expect(
      within(button).getByTestId('brand-whatsapp', { includeHiddenElements: true }),
    ).toBeTruthy();
    await userEvent.setup().press(button);
    expect(openURL).toHaveBeenCalledWith('https://wa.me/923001234567');
  });

  it('offers no WhatsApp without a phone number', async () => {
    await open(null);
    await screen.findByTestId('parent-detail');
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull();
  });

  it("says so when WhatsApp can't be opened", async () => {
    openURL.mockRejectedValue(new Error('no app'));
    await open('0300 1234567');
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Message Aslam Khan on WhatsApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't open WhatsApp. Check the phone number.",
    );
  });
});

describe('during an online class', () => {
  const routes = (parents: unknown[]): Record<string, Route> => ({
    [`GET /students/${AISHA}`]: { status: 200, body: student },
    [`GET /students/${AISHA}/parents`]: { status: 200, body: parents },
    [`GET /students/${AISHA}/meeting-room`]: {
      status: 200,
      body: {
        student_id: AISHA,
        provider: 'zoom',
        join_url: ZOOM_LINK,
        updated_at: '2026-12-10T08:00:00Z',
      },
    },
    [`GET /students/${AISHA}/meeting-invitations/open`]: { status: 200, body: invitation },
  });

  it('tells each parent with a number on WhatsApp, without the class link', async () => {
    await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}`,
      routes([parent(), parent({ id: 'b', full_name: 'Sana Khan', phone: null })]),
    );
    const section = await screen.findByTestId('student-meeting');
    const tell = await within(section).findByRole('button', {
      name: 'Message Aslam Khan on WhatsApp',
    });
    expect(within(tell).getByText('Tell Aslam on WhatsApp')).toBeOnTheScreen();
    expect(within(section).queryByText('Tell Sana on WhatsApp')).toBeNull(); // no number
    await userEvent.setup().press(tell);
    const url = openURL.mock.calls[0][0];
    expect(url.startsWith('https://wa.me/923001234567?text=')).toBe(true);
    const text = decodeURIComponent(url.split('?text=')[1]);
    expect(text).toContain("Aisha's Zoom class is open now");
    expect(text).not.toContain('zoom.us');
  });

  it('adds nothing when no parent has a WhatsApp number', async () => {
    await openSignedIn(
      'muallim',
      `/muallim/students/${AISHA}`,
      routes([parent({ phone: null }), parent({ id: 'b', phone: '123' })]),
    );
    const section = await screen.findByTestId('student-meeting');
    await within(section).findByText('Zoom link saved.');
    await waitFor(() => expect(within(section).queryByTestId('parents-whatsapp')).toBeNull());
  });

  it('shows the Zoom logo with the saved link and on the start button', async () => {
    await openSignedIn('muallim', `/muallim/students/${AISHA}`, routes([]));
    const section = await screen.findByTestId('student-meeting');
    await within(section).findByText('Zoom link saved.');
    const start = within(section).getByRole('button', { name: 'Start Zoom meeting' });
    expect(within(start).getByTestId('brand-zoom', { includeHiddenElements: true })).toBeTruthy();
    expect(
      within(section).getAllByTestId('brand-zoom', { includeHiddenElements: true }).length,
    ).toBe(2);
  });
});

it('shows each meeting app with its logo when the link is chosen', async () => {
  await openSignedIn('muallim', `/muallim/students/${AISHA}/meeting`, {
    [`GET /students/${AISHA}`]: { status: 200, body: student },
    [`GET /students/${AISHA}/meeting-room`]: { status: 200, body: null },
  });
  const zoom = await screen.findByRole('radio', { name: 'Zoom' });
  const meet = screen.getByRole('radio', { name: 'Google Meet' });
  expect(within(zoom).getByTestId('brand-zoom', { includeHiddenElements: true })).toBeTruthy();
  expect(
    within(meet).getByTestId('brand-googlemeet', { includeHiddenElements: true }),
  ).toBeTruthy();
});

it("shows the meeting app's logo on the family's Join button", async () => {
  await openSignedIn('parent', '/', {
    'GET /meeting-invitations/open': {
      status: 200,
      body: [{ ...invitation, provider: 'google_meet', join_url: 'https://meet.google.com/a' }],
    },
  });
  const join = await screen.findByRole('button', { name: 'Join class for Aisha Khan' });
  expect(
    within(join).getByTestId('brand-googlemeet', { includeHiddenElements: true }),
  ).toBeTruthy();
});

it('sends a recorded lesson to the parents on WhatsApp', async () => {
  const entry = {
    id: 'e1',
    student_id: AISHA,
    subject: { id: 's1', name: 'Hifz', kind: 'hifz' },
    book: null,
    surah_from: null,
    ayah_from: null,
    surah_to: null,
    ayah_to: null,
    page_from: null,
    page_to: null,
    book_lesson: null,
    portion_text: 'Juz 30 revision',
    entry_date: '2026-12-09',
    lesson_type: 'sabaq',
    quality_rating: 4,
    outcome: 'completed',
    remarks: null,
    voided_at: null,
    void_reason: null,
    created_at: '2026-12-09T08:00:00Z',
  };
  await openSignedIn('muallim', `/muallim/students/${AISHA}/progress/e1`, {
    [`GET /students/${AISHA}`]: { status: 200, body: student },
    [`GET /students/${AISHA}/parents`]: { status: 200, body: [parent()] },
    [`GET /students/${AISHA}/progress/e1`]: { status: 200, body: entry },
  });
  const send = await screen.findByRole('button', { name: 'Message Aslam Khan on WhatsApp' });
  expect(within(send).getByText('Send to Aslam on WhatsApp')).toBeOnTheScreen();
  await userEvent.setup().press(send);
  await waitFor(() => expect(openURL).toHaveBeenCalled());
  const text = decodeURIComponent(openURL.mock.calls[0][0].split('?text=')[1]);
  expect(text).toBe(
    "Assalamu alaikum. Aisha's lesson on 9 Dec 2026:\nJuz 30 revision\nCompleted · ★★★★☆",
  );
});
