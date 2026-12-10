/** A book as the API returns it (MU-070). */
export function book(overrides: Record<string, unknown> = {}) {
  return {
    id: 'book-qaida',
    title: 'Qaida, Madani print',
    subject: { id: 'sub-qaida', name: 'Noorani Qaida', kind: 'qaida' } as {
      id: string;
      name: string;
      kind: string;
    } | null,
    source: 'upload',
    source_url: null as string | null,
    page_count: 12,
    size_bytes: 120000,
    archived_at: null as string | null,
    created_at: '2026-12-01T08:00:00Z',
    ...overrides,
  };
}

/** The same book with its pages, for the reader. */
export function bookPages(overrides: Record<string, unknown> = {}) {
  const base = book(overrides);
  return {
    ...base,
    page_sizes: Array.from({ length: base.page_count }, () => [300, 400]),
    page_token: 'exp.sig/+=',
    page_token_expires_at: '2026-12-10T14:00:00Z',
  };
}
