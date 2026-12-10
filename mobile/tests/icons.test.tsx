/** MU-071: professional icons across the app. */
import { render, screen, userEvent, within } from '@testing-library/react-native';
import { I18nManager, StyleSheet } from 'react-native';

import { Button, EmptyState, ErrorState, Icon, ICONS, ListRow } from '@/components/ui';

import { colors } from '@/theme';

import { openSignedIn } from './appHarness';

afterEach(() => {
  jest.restoreAllMocks();
});

// MU-073: the icons are Lucide SVGs, downloaded into assets/icons/lucide with their licence.
declare const __dirname: string;
const fs = jest.requireActual<{
  readFileSync: (file: string, encoding: 'utf8') => string;
  existsSync: (file: string) => boolean;
}>('fs');
const lucide = `${__dirname}/../assets/icons/lucide`;

it('draws every icon from a downloaded Lucide SVG, licence included', () => {
  const listed = fs
    .readFileSync(`${lucide}/icons.txt`, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((row: string) => row.split(' '));
  expect(listed.map(([name]) => name).sort()).toEqual(Object.keys(ICONS).sort());
  for (const [, file] of listed) {
    expect(fs.existsSync(`${lucide}/${file}.svg`)).toBe(true);
  }
  expect(fs.readFileSync(`${lucide}/LICENSE`, 'utf8')).toContain('ISC License');
  for (const shapes of Object.values(ICONS)) expect(shapes.length).toBeGreaterThan(0);
});

it('draws in the theme colour, or the tint it is given', async () => {
  await render(
    <>
      <Icon name="books" color="primary" />
      <Icon name="home" tint="#123456" />
    </>,
  );
  const books = screen.getByTestId('icon-books', { includeHiddenElements: true });
  const home = screen.getByTestId('icon-home', { includeHiddenElements: true });
  expect(books.props.stroke).toBe(colors.primary);
  expect(home.props.stroke).toBe('#123456');
});

it('hides icons from screen readers: the text beside them says the same', async () => {
  await render(<Icon name="books" />);
  const icon = screen.getByTestId('icon-books', { includeHiddenElements: true });
  expect(icon.props.accessible).toBe(false);
  expect(icon.props.importantForAccessibility).toBe('no-hide-descendants');
  expect(screen.queryByTestId('icon-books')).toBeNull(); // not reachable by default queries
});

it('gives buttons a leading icon without changing their name', async () => {
  const press = jest.fn();
  await render(<Button title="Save lesson" icon="save" onPress={press} />);
  const button = screen.getByRole('button', { name: 'Save lesson' });
  expect(within(button).getByTestId('icon-save', { includeHiddenElements: true })).toBeTruthy();
  await userEvent.setup().press(button);
  expect(press).toHaveBeenCalledTimes(1);
});

it('shows no icon while a button is busy, only the spinner', async () => {
  await render(<Button title="Save" icon="save" loading />);
  expect(screen.getByTestId('button-spinner')).toBeOnTheScreen();
  expect(screen.queryByTestId('icon-save', { includeHiddenElements: true })).toBeNull();
});

describe('list rows', () => {
  it('show a chevron only when they open something', async () => {
    await render(
      <>
        <ListRow testID="opens" title="Books" onPress={() => undefined} />
        <ListRow testID="still" title="Plain" />
      </>,
    );
    const opens = screen.getByTestId('opens');
    expect(within(opens).getByTestId('icon-chevron', { includeHiddenElements: true })).toBeTruthy();
    expect(
      within(screen.getByTestId('still')).queryByTestId('icon-chevron', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
  });

  it('point the chevron the other way in Urdu (right-to-left)', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', true);
    await render(<ListRow title="Books" onPress={() => undefined} />);
    const chevron = screen.getByTestId('icon-chevron', { includeHiddenElements: true });
    expect(StyleSheet.flatten(chevron.props.style)).toMatchObject({
      transform: [{ scaleX: -1 }],
    });
  });
});

it('marks empty and failed screens with a quiet icon, and retries in words', async () => {
  await render(
    <>
      <EmptyState title="No books yet" />
      <ErrorState onRetry={() => undefined} />
    </>,
  );
  expect(screen.getByTestId('icon-inbox', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('icon-offline', { includeHiddenElements: true })).toBeTruthy();
  expect(
    within(screen.getByRole('button', { name: 'Try again' })).queryByTestId('icon-history', {
      includeHiddenElements: true,
    }),
  ).toBeNull();
});

describe('in the app', () => {
  it.each([
    ['muallim', ['home', 'students', 'today', 'reports', 'more']],
    ['parent', ['home', 'progress', 'homework', 'attendance', 'alerts']],
    ['student', ['home', 'lessons', 'homework', 'mistakes', 'revision']],
  ] as const)('gives every %s tab an icon', async (role, icons) => {
    await openSignedIn(role, '/', {});
    await screen.findByTestId(`${role}-home`);
    for (const [index, icon] of icons.entries()) {
      const tab = screen.getByLabelText(new RegExp(`, tab, ${index + 1} of 5$`));
      // The tab bar draws an active and an inactive copy and fades between them.
      expect(
        within(tab).getAllByTestId(`icon-${icon}`, { includeHiddenElements: true }).length,
      ).toBeGreaterThan(0);
    }
  });

  it("makes the Muallim's More tab a plain menu", async () => {
    await openSignedIn('muallim', '/muallim/more', {
      'GET /books': { status: 200, body: [] },
      'GET /subjects': { status: 200, body: [] },
    });
    const books = await screen.findByRole('button', { name: 'Books' });
    expect(within(books).queryByTestId('icon-books', { includeHiddenElements: true })).toBeNull();
    expect(within(books).getByTestId('icon-chevron', { includeHiddenElements: true })).toBeTruthy();
    for (const name of ['Homework due', 'Revision due', 'Parents', 'Subjects']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    }
    await userEvent.setup().press(books);
    expect(await screen.findByTestId('books-screen')).toBeOnTheScreen();
  });
});
