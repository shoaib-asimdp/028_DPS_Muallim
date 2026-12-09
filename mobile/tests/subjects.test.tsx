import { screen, userEvent, waitFor, within } from '@testing-library/react-native';

import { openSignedIn, type Call } from './appHarness';

type Subject = { id: string; name: string; kind: string; sort_order: number; is_active: boolean };

function fakeSubjects(initial: Subject[]) {
  let subjects = [...initial];
  const sorted = () => [...subjects].sort((a, b) => a.sort_order - b.sort_order);
  return {
    'GET /subjects': () => ({ status: 200, body: sorted() }),
    'POST /subjects': (call: Call) => {
      const body = call.body as { name: string; kind: string };
      if (subjects.some((s) => s.name.toLowerCase() === body.name.toLowerCase())) {
        return {
          status: 409,
          body: {
            error: {
              code: 'CONFLICT',
              message: 'A subject with this name already exists.',
              details: [],
              request_id: null,
            },
          },
        };
      }
      const created = {
        id: `s${subjects.length + 1}`,
        sort_order: subjects.length + 1,
        is_active: true,
        ...body,
      };
      subjects.push(created);
      return { status: 201, body: created };
    },
    ...Object.fromEntries(
      initial.concat([{ id: 's4' } as Subject]).map((s) => [
        `PATCH /subjects/${s.id}`,
        (call: Call) => {
          subjects = subjects.map((item) =>
            item.id === s.id ? { ...item, ...(call.body as object) } : item,
          );
          return { status: 200, body: subjects.find((item) => item.id === s.id) };
        },
      ]),
    ),
  };
}

const DEFAULTS: Subject[] = [
  { id: 's1', name: 'Noorani Qaida', kind: 'qaida', sort_order: 1, is_active: true },
  { id: 's2', name: 'Nazra', kind: 'nazra', sort_order: 2, is_active: true },
  { id: 's3', name: 'Hifz', kind: 'hifz', sort_order: 3, is_active: true },
];

afterEach(() => {
  jest.restoreAllMocks();
});

async function openSubjects() {
  const calls = await openSignedIn('muallim', '/muallim/subjects', fakeSubjects(DEFAULTS));
  await screen.findByTestId('subject-Hifz'); // the list, not the "Noorani Qaida" type chip
  return calls;
}

function order(): string[] {
  return screen
    .getAllByTestId(/^subject-/)
    .map((row) => String(row.props.testID).replace('subject-', ''));
}

it('lists subjects in teaching order, including inactive ones', async () => {
  const calls = await openSubjects();
  expect(order()).toEqual(['Noorani Qaida', 'Nazra', 'Hifz']);
  expect(calls.find((c) => c.path.startsWith('/subjects'))?.query.get('include_inactive')).toBe(
    'true',
  );
});

it('adds a subject with its type', async () => {
  const calls = await openSubjects();
  const person = userEvent.setup();

  await person.type(screen.getByLabelText('Subject name'), ' Seerah ');
  await person.press(screen.getByRole('radio', { name: 'Other' }));
  await person.press(screen.getByRole('button', { name: 'Add subject' }));

  expect(await screen.findByText('Seerah')).toBeOnTheScreen();
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ name: 'Seerah', kind: 'other' });
});

it('explains a duplicate name', async () => {
  await openSubjects();
  const person = userEvent.setup();

  await person.type(screen.getAllByLabelText('Subject name')[0], 'hifz');
  await person.press(screen.getByRole('button', { name: 'Add subject' }));

  expect(await screen.findByText('A subject with this name already exists.')).toBeOnTheScreen();
});

it('asks for a name before adding', async () => {
  const calls = await openSubjects();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Add subject' }));
  expect(screen.getByText('Enter a subject name.')).toBeOnTheScreen();
  expect(calls.some((c) => c.method === 'POST')).toBe(false);
});

it('moves a subject up by swapping places', async () => {
  const calls = await openSubjects();

  await userEvent.setup().press(screen.getByRole('button', { name: 'Move Hifz up' }));

  await waitFor(() => expect(order()).toEqual(['Noorani Qaida', 'Hifz', 'Nazra']));
  const patches = calls.filter((c) => c.method === 'PATCH').map((c) => [c.path, c.body]);
  expect(patches).toEqual([
    ['/subjects/s3', { sort_order: 2 }],
    ['/subjects/s2', { sort_order: 3 }],
  ]);
  expect(screen.getByRole('button', { name: 'Move Noorani Qaida up' })).toBeDisabled();
});

it('deactivates and renames', async () => {
  const calls = await openSubjects();
  const person = userEvent.setup();
  const nazra = screen.getByTestId('subject-Nazra');

  await person.press(within(nazra).getByRole('button', { name: 'Deactivate' }));
  expect(await screen.findByText('Inactive')).toBeOnTheScreen();

  await person.press(
    within(screen.getByTestId('subject-Hifz')).getByRole('button', { name: 'Rename' }),
  );
  const field = screen.getAllByLabelText('Subject name')[1];
  await person.clear(field);
  await person.type(field, 'Hifz ul Quran');
  await person.press(
    within(screen.getByTestId('subject-Hifz')).getByRole('button', { name: 'Save' }),
  );

  expect(await screen.findByText('Hifz ul Quran')).toBeOnTheScreen();
  expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([
    { is_active: false },
    { name: 'Hifz ul Quran' },
  ]);
});
