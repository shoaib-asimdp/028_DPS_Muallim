/** MU-071: professional icons across the app. */
import { render, screen, userEvent, within } from '@testing-library/react-native';
import { I18nManager, StyleSheet } from 'react-native';

import { Button, EmptyState, ErrorState, Icon, ICONS, ListRow } from '@/components/ui';

import { openSignedIn } from './appHarness';

afterEach(() => {
  jest.restoreAllMocks();
});

// Every Material Symbol name expo-symbols can draw (its own list, read by path).
const androidSymbols = new Set(
  Object.keys(
    jest.requireActual<Record<string, unknown>>(
      '../node_modules/expo-symbols/build/android/symbols.json',
    ),
  ),
);

it('uses only Material Symbols that exist, so no icon is blank on Android', () => {
  const missing = Object.entries(ICONS)
    .filter(([, symbol]) => !androidSymbols.has(symbol.android))
    .map(([name]) => name);
  expect(missing).toEqual([]);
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
  it('show their icon, and a chevron only when they open something', async () => {
    await render(
      <>
        <ListRow testID="opens" title="Books" icon="books" onPress={() => undefined} />
        <ListRow testID="still" title="Plain" icon="lessons" />
      </>,
    );
    const opens = screen.getByTestId('opens');
    expect(within(opens).getByTestId('icon-books', { includeHiddenElements: true })).toBeTruthy();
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

it('marks empty and failed screens with an icon', async () => {
  await render(
    <>
      <EmptyState title="No books yet" />
      <ErrorState onRetry={() => undefined} />
    </>,
  );
  expect(screen.getByTestId('icon-inbox', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('icon-error', { includeHiddenElements: true })).toBeTruthy();
  expect(
    within(screen.getByRole('button', { name: 'Try again' })).getByTestId('icon-history', {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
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

  it("makes the Muallim's More tab a menu with icons", async () => {
    await openSignedIn('muallim', '/muallim/more', {
      'GET /books': { status: 200, body: [] },
      'GET /subjects': { status: 200, body: [] },
    });
    const books = await screen.findByRole('button', { name: 'Books' });
    expect(within(books).getByTestId('icon-books', { includeHiddenElements: true })).toBeTruthy();
    expect(within(books).getByTestId('icon-chevron', { includeHiddenElements: true })).toBeTruthy();
    for (const name of ['Homework due', 'Revision due', 'Parents', 'Subjects']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    }
    await userEvent.setup().press(books);
    expect(await screen.findByTestId('books-screen')).toBeOnTheScreen();
  });
});
