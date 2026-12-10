/** MU-072, MU-074: a designed look: blue brand, welcome card, grouped lists, avatars. */
import { render, screen, userEvent, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { AVATAR_HUES, Avatar, hueIndex, initials, ListGroup, ListRow } from '@/components/ui';
import { colors, darkColors } from '@/theme';

import { emptyDashboard, openApp, openSignedIn } from './appHarness';

afterEach(() => {
  jest.restoreAllMocks();
});

it('puts the header on the page, not on a coloured bar', () => {
  expect(colors.header).toBe(colors.background);
  expect(darkColors.header).toBe(darkColors.background);
});

it('writes initials for a person', async () => {
  expect(initials('Aisha Khan')).toBe('AK');
  expect(initials('  Bilal  Ahmed Siddiqui ')).toBe('BS');
  expect(initials('Zainab')).toBe('Z');
  expect(initials('')).toBe('');
  await render(<Avatar name="Fatima Noor" />);
  expect(screen.getByText('FN', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('FN')).toBeNull(); // decorative: the name is said beside it
});

it('groups rows in one panel with a heading, and dividers between them', async () => {
  await render(
    <ListGroup title="Teaching" testID="group">
      <ListRow testID="row-1" title="Books" onPress={() => undefined} />
      <ListRow testID="row-2" title="Subjects" onPress={() => undefined} />
    </ListGroup>,
  );
  expect(screen.getByRole('heading', { name: 'Teaching' })).toBeOnTheScreen();
  // Grouped rows drop their own frame: the group draws it.
  expect(StyleSheet.flatten(screen.getByTestId('row-1').props.style).borderWidth).toBeUndefined();
  type Node = { props: { style?: unknown }; children: (Node | string)[] | null };
  const dividers: Node[] = [];
  const walk = (node: Node | string) => {
    if (typeof node === 'string') return;
    if ((StyleSheet.flatten(node.props.style as never)?.borderTopWidth ?? 0) > 0)
      dividers.push(node);
    node.children?.forEach(walk);
  };
  walk(screen.toJSON() as unknown as Node);
  expect(dividers).toHaveLength(1); // between the two rows, not above the first
});

it('frames a row that stands alone', async () => {
  await render(<ListRow testID="row" title="Books" />);
  expect(StyleSheet.flatten(screen.getByTestId('row').props.style).borderWidth).toBeGreaterThan(0);
});

it('shows a wordmark on the sign-in screen', async () => {
  await openApp();
  expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByText('Muallim').props.style).color).toBe(colors.primary);
});

it('marks each home tile with a blue icon square, red when it needs attention', async () => {
  await openSignedIn('muallim', '/', {
    'GET /dashboard': {
      status: 200,
      body: {
        ...emptyDashboard('muallim'),
        students: { active: 8, paused: 0 },
        homework: { today: 3, overdue: 2 },
      },
    },
  });
  const homework = await screen.findByTestId('tile-homework');
  const square = (tile: string, icon: string) =>
    StyleSheet.flatten(within(screen.getByTestId(tile)).getByTestId(`square-${icon}`).props.style)
      .backgroundColor;
  expect(square('tile-homework', 'homework')).toBe(colors.dangerMuted); // 2 overdue
  expect(square('tile-students', 'students')).toBe(colors.primaryMuted);
  expect(StyleSheet.flatten(within(homework).getByText('2 overdue').props.style).color).toBe(
    colors.danger,
  );
});

it('greets the Muallim by first name on a blue card, with quick actions', async () => {
  await openSignedIn('muallim', '/', {
    'GET /dashboard': { status: 200, body: emptyDashboard('muallim') },
  });
  const hero = await screen.findByTestId('home-hero');
  expect(within(hero).getByText('Muallim home')).toBeOnTheScreen();
  expect(within(hero).getByRole('heading', { name: /^Assalamu alaikum, \S+$/ })).toBeOnTheScreen();
  const quick = await screen.findByTestId('quick-actions');
  for (const name of ["Today's class", 'Students', 'Homework', 'Reports']) {
    expect(within(quick).getByRole('button', { name })).toBeOnTheScreen();
  }
  await userEvent.setup().press(within(quick).getByRole('button', { name: 'Students' }));
  expect(await screen.findByTestId('muallim-students')).toBeOnTheScreen();
});

describe('avatars', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it('keep one hue per person', () => {
    expect(hueIndex('Aisha Khan')).toBe(hueIndex('Aisha Khan'));
    const used = new Set(
      [
        'Aisha Khan',
        'Bilal Ahmed',
        'Fatima Noor',
        'Hamza Siddiqui',
        'Zainab Ali',
        'Omar Farooq',
      ].map(hueIndex),
    );
    expect(used.size).toBeGreaterThan(2); // a class is not all one colour
  });

  it('always pick a real hue, whatever the name', () => {
    const names = Array.from(
      { length: 500 },
      (_, i) => `Student ${i} ${String.fromCharCode(1570 + (i % 40))}`,
    );
    for (const name of [...names, '', 'Aisha Khan', 'Bilal Ahmed']) {
      const index = hueIndex(name);
      expect(Number.isInteger(index) && index >= 0 && index < AVATAR_HUES.light.length).toBe(true);
    }
  });

  it.each(['light', 'dark'] as const)('write readable initials in the %s theme', (scheme) => {
    for (const hue of AVATAR_HUES[scheme]) {
      expect(contrast(hue.text, hue.background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
