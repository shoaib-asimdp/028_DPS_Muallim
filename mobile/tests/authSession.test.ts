import { ApiError, createApiClient } from '@/api';
import { AuthSession } from '@/auth';

/** TESTING-STRATEGY N6: 401 TOKEN_EXPIRED triggers one refresh + retry; failure signs out. */

type Reply = { status: number; body?: unknown } | Error;

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const expired = json.bind(null, 401, {
  error: { code: 'TOKEN_EXPIRED', message: 'x', details: [], request_id: null },
});
const unauthenticated = json.bind(null, 401, {
  error: {
    code: 'UNAUTHENTICATED',
    message: 'x',
    details: [],
    request_id: null,
  },
});

function pair(n: number) {
  return {
    access_token: `access-${n}`,
    refresh_token: `refresh-${n}`,
    token_type: 'bearer',
    expires_in: 900,
    user: {
      id: 'u',
      role: 'parent',
      login_id: 'p',
      full_name: 'P',
      must_change_password: false,
    },
  };
}

function setup(
  handler: (path: string, auth: string | undefined, body: unknown) => Reply | Response,
) {
  const fetchFn = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace('http://api.test/api/v1', '');
    const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const reply = handler(path, auth, body);
    if (reply instanceof Error) {
      return Promise.reject(reply);
    }
    return Promise.resolve(reply instanceof Response ? reply : json(reply.status, reply.body));
  });
  const client = createApiClient({
    baseUrl: 'http://api.test/api/v1',
    fetchFn,
  });
  const handlers = {
    saveTokens: jest.fn(() => Promise.resolve()),
    onSessionEnded: jest.fn(),
    onUser: jest.fn(),
  };
  const session = new AuthSession(
    client,
    { accessToken: 'access-0', refreshToken: 'refresh-0' },
    handlers,
  );
  const paths = () => fetchFn.mock.calls.map(([input]) => String(input).replace(/^.*\/v1/, ''));
  return { session, handlers, fetchFn, paths };
}

it('sends the access token and returns the result', async () => {
  const { session, fetchFn } = setup(() => json(200, { ok: true }));

  await expect(session.request('GET', '/students')).resolves.toEqual({
    ok: true,
  });
  expect(fetchFn.mock.calls[0][1]?.headers).toMatchObject({
    Authorization: 'Bearer access-0',
  });
});

it('refreshes once on TOKEN_EXPIRED, saves the new pair and retries', async () => {
  const { session, handlers, paths } = setup((path, auth, body) => {
    if (path === '/auth/refresh') {
      expect(body).toEqual({ refresh_token: 'refresh-0' });
      return json(200, pair(1));
    }
    return auth === 'Bearer access-1' ? json(200, { ok: true }) : expired();
  });

  await expect(session.request('GET', '/students')).resolves.toEqual({
    ok: true,
  });
  expect(paths()).toEqual(['/students', '/auth/refresh', '/students']);
  expect(handlers.saveTokens).toHaveBeenCalledWith({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
  });
  expect(handlers.onUser).toHaveBeenCalled();
  expect(session.refreshToken).toBe('refresh-1');
  expect(handlers.onSessionEnded).not.toHaveBeenCalled();
});

it('shares one refresh between requests that expire together', async () => {
  const { session, paths } = setup((path, auth) => {
    if (path === '/auth/refresh') {
      return json(200, pair(1));
    }
    return auth === 'Bearer access-1' ? json(200, path) : expired();
  });

  await Promise.all([
    session.request('GET', '/a'),
    session.request('GET', '/b'),
    session.request('GET', '/c'),
  ]);

  expect(paths().filter((path) => path === '/auth/refresh')).toHaveLength(1);
});

it('does not refresh again when the retried request still fails', async () => {
  const { session, handlers, paths } = setup((path) =>
    path === '/auth/refresh' ? json(200, pair(1)) : expired(),
  );

  await expect(session.request('GET', '/students')).rejects.toMatchObject({
    status: 401,
  });
  expect(paths()).toEqual(['/students', '/auth/refresh', '/students']);
  expect(handlers.onSessionEnded).toHaveBeenCalledTimes(1);
});

it('ends the session when the refresh is rejected', async () => {
  const { session, handlers } = setup((path) =>
    path === '/auth/refresh' ? unauthenticated() : expired(),
  );

  await expect(session.request('GET', '/students')).rejects.toBeInstanceOf(ApiError);
  expect(handlers.onSessionEnded).toHaveBeenCalledTimes(1);
  expect(handlers.saveTokens).not.toHaveBeenCalled();
});

it('ends the session on a 401 that is not an expiry, without refreshing', async () => {
  const { session, handlers, paths } = setup(() => unauthenticated());

  await expect(session.request('GET', '/students')).rejects.toMatchObject({
    status: 401,
  });
  expect(paths()).toEqual(['/students']);
  expect(handlers.onSessionEnded).toHaveBeenCalledTimes(1);
});

it('keeps the session when the refresh fails for network reasons', async () => {
  const { session, handlers } = setup((path) =>
    path === '/auth/refresh' ? new TypeError('Network request failed') : expired(),
  );

  await expect(session.request('GET', '/students')).rejects.toMatchObject({
    kind: 'network',
  });
  expect(handlers.onSessionEnded).not.toHaveBeenCalled();
  expect(session.refreshToken).toBe('refresh-0');
});

it('leaves other errors alone', async () => {
  const { session, handlers } = setup(() =>
    json(403, {
      error: { code: 'FORBIDDEN', message: 'x', details: [], request_id: null },
    }),
  );

  await expect(session.request('GET', '/students')).rejects.toMatchObject({
    status: 403,
  });
  expect(handlers.onSessionEnded).not.toHaveBeenCalled();
});

it('uses the new pair even if storing it fails', async () => {
  const { session, handlers } = setup((path, auth) => {
    if (path === '/auth/refresh') {
      return json(200, pair(1));
    }
    return auth === 'Bearer access-1' ? json(200, {}) : expired();
  });
  handlers.saveTokens.mockRejectedValueOnce(new Error('keystore unavailable'));

  await expect(session.request('GET', '/students')).resolves.toEqual({});
  expect(session.refreshToken).toBe('refresh-1');
});
