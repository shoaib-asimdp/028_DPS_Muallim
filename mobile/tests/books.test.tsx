import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';

import { pdfPart } from '@/features/books/api';

import { openSignedIn, user, type Call, type Route } from './appHarness';
import { book, bookPages } from './bookFixtures';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: jest.fn((uri: string) => ({
    bytes: () => Promise.resolve(new TextEncoder().encode(`%PDF from ${uri}`)),
  })),
}));

const pick = DocumentPicker.getDocumentAsync as jest.Mock;
const STUDENT = '11111111-1111-4111-8111-111111111111';
const subjects = [
  { id: 'sub-hifz', name: 'Hifz', kind: 'hifz', sort_order: 1, is_active: true },
  { id: 'sub-qaida', name: 'Noorani Qaida', kind: 'qaida', sort_order: 2, is_active: true },
];

afterEach(() => {
  jest.restoreAllMocks();
  pick.mockReset();
});

/** A fake backend for the Muallim's books that keeps what is added and changed. */
function fakeBooks(initial = [book()]) {
  let books = [...initial];
  const routes: Record<string, Route> = {
    'GET /subjects': { status: 200, body: subjects },
    'GET /books': (call: Call) => ({
      status: 200,
      body: books.filter((b) => call.query.get('include_archived') === 'true' || !b.archived_at),
    }),
    'POST /books/upload': (call: Call) => {
      const added = book({
        id: 'book-new',
        title: call.form?.get('title'),
        subject: null,
        page_count: 40,
      });
      books = [...books, added];
      return { status: 201, body: added };
    },
    'POST /books/link': (call: Call) => {
      const { title, url } = call.body as { title: string; url: string };
      if (url.includes('10.0.0.1')) {
        return {
          status: 422,
          body: {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'The book was not added.',
              details: [
                {
                  field: 'url',
                  issue: 'Links to private or local network addresses are not allowed.',
                },
              ],
            },
          },
        };
      }
      const added = book({ id: 'book-link', title, source: 'link', source_url: url });
      books = [...books, added];
      return { status: 201, body: added };
    },
    'PATCH /books/book-qaida': (call: Call) => {
      const changes = call.body as { archived?: boolean; title?: string };
      books = books.map((b) =>
        b.id === 'book-qaida'
          ? {
              ...b,
              ...('title' in changes ? { title: changes.title } : {}),
              ...('archived' in changes
                ? { archived_at: changes.archived ? '2026-12-10T08:00:00Z' : null }
                : {}),
            }
          : b,
      );
      return { status: 200, body: books.find((b) => b.id === 'book-qaida') };
    },
  };
  return { routes };
}

async function openBooks(routes: Record<string, Route>) {
  const calls = await openSignedIn('muallim', '/muallim/books', routes);
  await screen.findByTestId('books-screen');
  return { calls, person: userEvent.setup() };
}

describe('the Muallim adds books (MU-070)', () => {
  it('is reached from More and lists the books', async () => {
    await openSignedIn('muallim', '/muallim/more', fakeBooks().routes);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Books' }));
    expect(await screen.findByTestId('book-Qaida, Madani print')).toBeOnTheScreen();
    expect(screen.getByText('Noorani Qaida · 12 pages · PDF')).toBeOnTheScreen();
  });

  it('uploads a chosen PDF, titled after the file', async () => {
    pick.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cache/Tajweed Rules.pdf', name: 'Tajweed Rules.pdf', size: 5000 }],
    });
    const { calls, person } = await openBooks(fakeBooks().routes);
    await person.press(screen.getByRole('button', { name: 'Choose a PDF' }));
    expect(await screen.findByText('Tajweed Rules.pdf')).toBeOnTheScreen();
    expect(screen.getByLabelText('Title')).toHaveDisplayValue('Tajweed Rules');
    await person.press(screen.getByRole('button', { name: 'Add book' }));

    expect(await screen.findByText('Tajweed Rules added (40 pages).')).toBeOnTheScreen();
    const sent = calls.find((c) => c.path === '/books/upload');
    expect(sent?.form?.get('title')).toBe('Tajweed Rules');
    expect(sent?.form?.has('file')).toBe(true);
    expect(sent?.form?.has('subject_id')).toBe(false);
    expect(sent?.headers['Content-Type']).toBeUndefined();
    expect(pick).toHaveBeenCalledWith({ type: 'application/pdf', copyToCacheDirectory: true });
    expect(await screen.findByTestId('book-Tajweed Rules')).toBeOnTheScreen();
  });

  it('refuses a PDF over 30 MB before sending it, and asks for a file', async () => {
    pick.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///big.pdf', name: 'big.pdf', size: 31 * 1024 * 1024 }],
    });
    const { calls, person } = await openBooks(fakeBooks().routes);
    await person.type(screen.getByLabelText('Title'), 'Big');
    await person.press(screen.getByRole('button', { name: 'Add book' }));
    expect(await screen.findByText('Choose a PDF first.')).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Choose a PDF' }));
    expect(await screen.findByText('The PDF is larger than 30 MB.')).toBeOnTheScreen();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('adds a book from a link for a subject, and shows why a link was refused', async () => {
    const { calls, person } = await openBooks(fakeBooks().routes);
    await person.press(screen.getByRole('radio', { name: 'Link' }));
    await person.type(screen.getByLabelText('Title'), 'Qaida (web)');
    await person.type(screen.getByLabelText('Link to the PDF'), 'www.example.com/q.pdf');
    await person.press(screen.getByRole('button', { name: 'Add book' }));
    expect(await screen.findByText('Paste a link that starts with https://')).toBeOnTheScreen();

    await person.clear(screen.getByLabelText('Link to the PDF'));
    await person.type(screen.getByLabelText('Link to the PDF'), 'https://10.0.0.1/q.pdf');
    await person.press(screen.getByRole('button', { name: 'Add book' }));
    expect(
      await screen.findByText(
        'The book was not added. Links to private or local network addresses are not allowed.',
      ),
    ).toBeOnTheScreen();

    await person.clear(screen.getByLabelText('Link to the PDF'));
    await person.type(screen.getByLabelText('Link to the PDF'), 'https://books.example/q.pdf');
    await person.press(screen.getAllByRole('radio', { name: 'Noorani Qaida' })[0]);
    await person.press(screen.getByRole('button', { name: 'Add book' }));
    expect(await screen.findByText('Qaida (web) added (12 pages).')).toBeOnTheScreen();
    expect(calls.filter((c) => c.path === '/books/link').pop()?.body).toEqual({
      title: 'Qaida (web)',
      subject_id: 'sub-qaida',
      url: 'https://books.example/q.pdf',
    });
  });

  it('renames, archives and restores a book', async () => {
    const { calls, person } = await openBooks(fakeBooks().routes);
    const row = await screen.findByTestId('book-Qaida, Madani print');
    await person.press(within(row).getByRole('button', { name: 'Archive, Qaida, Madani print' }));
    expect(await screen.findByText('Archived')).toBeOnTheScreen();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ archived: true });
    await person.press(screen.getByRole('button', { name: 'Restore, Qaida, Madani print' }));
    await waitFor(() => expect(screen.queryByText('Archived')).toBeNull());

    await person.press(screen.getByRole('button', { name: 'Edit, Qaida, Madani print' }));
    const edit = screen.getByTestId('book-Qaida, Madani print');
    await person.clear(within(edit).getByLabelText('Title'));
    await person.type(within(edit).getByLabelText('Title'), 'Qaida');
    await person.press(within(edit).getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('book-Qaida')).toBeOnTheScreen();
    expect(calls.filter((c) => c.method === 'PATCH').pop()?.body).toEqual({
      title: 'Qaida',
      subject_id: 'sub-qaida',
    });
  });
});

describe('reading a book (MU-070)', () => {
  it("lets a parent open a lesson's pages in the book, highlighted", async () => {
    const lesson = {
      id: 'e1',
      student_id: STUDENT,
      subject: { id: 'sub-qaida', name: 'Noorani Qaida', kind: 'qaida' },
      book: { id: 'book-qaida', title: 'Qaida, Madani print' },
      entry_date: '2026-12-09',
      lesson_type: 'sabaq',
      surah_from: null,
      ayah_from: null,
      surah_to: null,
      ayah_to: null,
      page_from: 3,
      page_to: 4,
      book_lesson: null,
      portion_text: null,
      quality_rating: null,
      outcome: 'completed',
      remarks: null,
      created_at: '2026-12-09T08:00:00Z',
    };
    const calls = await openSignedIn('parent', '/parent/progress', {
      'GET /quran/surahs': { status: 200, body: [] },
      'GET /subjects': { status: 200, body: subjects },
      'GET /auth/me': {
        status: 200,
        body: { ...user('parent'), children: [{ id: STUDENT, full_name: 'Aisha Khan' }] },
      },
      [`GET /students/${STUDENT}/progress`]: {
        status: 200,
        body: { items: [lesson], total: 1, limit: 30, offset: 0 },
      },
      'GET /books/book-qaida': { status: 200, body: bookPages() },
    });
    const card = await screen.findByTestId('progress-e1');
    expect(within(card).getByText('Qaida, Madani print · Pages 3–4')).toBeOnTheScreen();
    expect(within(card).queryByText('Open in the Quran')).toBeNull();
    const person = userEvent.setup();
    await person.press(
      within(card).getByRole('button', { name: 'Open in the book, Qaida, Madani print' }),
    );

    expect(await screen.findByTestId('book-screen')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Page 3')).toBeSelected();
    expect(screen.getByLabelText('Page 4')).toBeSelected();
    // It opens at the lesson: page 5 follows, unselected; page 1 is not drawn yet.
    expect(screen.getByLabelText('Page 5')).not.toBeSelected();
    expect(screen.queryByLabelText('Page 1')).toBeNull();
    const uri = screen.getByTestId('book-image-3').props.source.uri as string;
    expect(uri).toMatch(/\/books\/book-qaida\/pages\/3\?t=exp\.sig%2F%2B%3D&w=\d+$/);
    expect(screen.queryByRole('button', { name: 'Use these pages' })).toBeNull();
    expect(calls.some((c) => c.path === '/books/book-qaida')).toBe(true);

    await person.type(screen.getByLabelText('Go to page'), '13');
    await person.press(screen.getByRole('button', { name: 'Go' }));
    expect(await screen.findByText('Enter a page from 1 to 12.')).toBeOnTheScreen();
  });
});

describe('sending the PDF (MU-070)', () => {
  it("is a part Expo's fetch can send: a name, a type and the file's bytes", async () => {
    const part = pdfPart({ uri: 'file:///cache/qaida.pdf', name: 'qaida.pdf' }) as unknown as {
      name: string;
      type: string;
      bytes: () => Promise<Uint8Array>;
    };
    expect(part.name).toBe('qaida.pdf');
    expect(part.type).toBe('application/pdf');
    expect(new TextDecoder().decode(await part.bytes())).toBe('%PDF from file:///cache/qaida.pdf');
  });
});
