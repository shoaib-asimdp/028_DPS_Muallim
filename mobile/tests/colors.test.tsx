/** MU-072: a branded colour scheme, colour per area, readable header. */
import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { IconBadge, toneOf } from '@/components/ui';
import { colors } from '@/theme';

import { emptyDashboard, openApp, openSignedIn } from './appHarness';

afterEach(() => {
  jest.restoreAllMocks();
});

const background = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

it('gives each area its own colour', () => {
  expect(toneOf('lessons')).toBe('primary');
  expect(toneOf('homework')).toBe('info');
  expect(toneOf('mistakes')).toBe('danger');
  expect(toneOf('revision')).toBe('violet');
  expect(toneOf('attendance')).toBe('success');
  expect(toneOf('alerts')).toBe('accent');
  expect(toneOf('video')).toBe('accent');
});

it('draws a badge in its area colour, or the tone asked for', async () => {
  await render(
    <>
      <IconBadge name="revision" />
      <IconBadge name="homework" />
      <IconBadge name="lessons" tone="danger" />
    </>,
  );
  expect(background('badge-revision')).toBe(colors.violetMuted);
  expect(background('badge-homework')).toBe(colors.infoMuted);
  expect(background('badge-lessons')).toBe(colors.dangerMuted);
});

it('keeps header buttons readable on the brand header bar', async () => {
  await openSignedIn('parent', '/', {
    'GET /auth/me': {
      status: 200,
      body: {
        id: 'p',
        role: 'parent',
        login_id: 'parent.one',
        full_name: 'Test Person',
        must_change_password: false,
        children: [],
      },
    },
  });
  await screen.findByTestId('parent-home');
  const profile = screen.getByRole('button', { name: 'Profile' });
  const label = within(profile).getByText('Profile');
  expect(StyleSheet.flatten(label.props.style).color).toBe(colors.onHeader);
});

it('shows the brand on the sign-in screen', async () => {
  await openApp();
  expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  expect(screen.getByTestId('badge-lessons')).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByText('Muallim').props.style).color).toBe(colors.primary);
});

it('colours home tiles by area, and red when they need attention', async () => {
  await openSignedIn('muallim', '/', {
    'GET /dashboard': {
      status: 200,
      body: {
        ...emptyDashboard('muallim'),
        students: { active: 8, paused: 0 },
        homework: { today: 3, overdue: 2 },
        revision: { today: 4, overdue: 0 },
      },
    },
  });
  await screen.findByTestId('tile-students');
  const badge = (tile: string, icon: string) =>
    StyleSheet.flatten(within(screen.getByTestId(tile)).getByTestId(`badge-${icon}`).props.style)
      .backgroundColor;
  expect(badge('tile-students', 'students')).toBe(colors.primaryMuted);
  expect(badge('tile-homework', 'homework')).toBe(colors.dangerMuted); // 2 overdue
  expect(badge('tile-revision', 'revision')).toBe(colors.violetMuted);
});
