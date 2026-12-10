/** MU-072: a calm, designed look: one accent, the header on the page, grouped lists. */
import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Avatar, initials, ListGroup, ListRow } from '@/components/ui';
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

it('keeps home tiles plain, and says what needs attention in red words', async () => {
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
  const tile = await screen.findByTestId('tile-homework');
  expect(within(tile).queryAllByTestId(/^icon-/, { includeHiddenElements: true })).toEqual([]);
  expect(StyleSheet.flatten(within(tile).getByText('2 overdue').props.style).color).toBe(
    colors.danger,
  );
});
