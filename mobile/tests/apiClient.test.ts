import { ApiError, createApiClient, isApiError } from '@/api';

const BASE = 'https://api.example.org/api/v1';

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function setup(respond: (url: string, init: RequestInit) => Promise<Response> | Response) {
  const fetchFn = jest.fn((input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(respond(String(input), init ?? {})),
  );
  const client = createApiClient({ baseUrl: `${BASE}/`, fetchFn, timeoutMs: 1000 });
  return { client, fetchFn };
}

async function catchError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) {
      return error;
    }
    throw error;
  }
  throw new Error('expected the request to fail');
}

describe('successful responses', () => {
  it('GETs base URL + path and returns the parsed JSON', async () => {
    const { client, fetchFn } = setup(() => jsonResponse(200, { status: 'ok', db: 'ok' }));

    await expect(client.get<{ status: string }>('/health')).resolves.toEqual({
      status: 'ok',
      db: 'ok',
    });

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(`${BASE}/health`);
    expect(init?.method).toBe('GET');
    expect(init?.headers).toEqual({ Accept: 'application/json' });
    expect(init?.body).toBeUndefined();
  });

  it('sends a JSON body with a JSON content type', async () => {
    const { client, fetchFn } = setup(() => jsonResponse(201, { id: 'abc' }));

    await expect(client.post('/students', { full_name: 'Aisha' })).resolves.toEqual({ id: 'abc' });

    const init = fetchFn.mock.calls[0][1];
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"full_name":"Aisha"}');
    expect(init?.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });

  it('sends the access token as a bearer Authorization header when given', async () => {
    const { client, fetchFn } = setup(() => jsonResponse(200, {}));

    await client.get('/auth/me', { accessToken: 'abc.def.ghi' });
    await client.get('/health');

    expect(fetchFn.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer abc.def.ghi' });
    expect(fetchFn.mock.calls[1][1]?.headers).not.toHaveProperty('Authorization');
  });

  it('returns undefined for 204 No Content', async () => {
    const { client } = setup(() => new Response(null, { status: 204 }));

    await expect(client.delete('/things/1')).resolves.toBeUndefined();
  });

  it('refuses absolute URLs so requests never leave the API host', async () => {
    const { client, fetchFn } = setup(() => jsonResponse(200, {}));

    await expect(client.get('https://evil.example.com/x')).rejects.toThrow(TypeError);
    await expect(client.get('//evil.example.com/x')).rejects.toThrow(TypeError);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reports a 2xx body that is not JSON as an invalid response', async () => {
    const { client } = setup(
      () => new Response('<html>oops</html>', { status: 200, headers: { 'content-type': 'text/html' } }),
    );

    const error = await catchError(client.get('/health'));
    expect(error).toMatchObject({ kind: 'invalid_response', code: 'INVALID_RESPONSE', status: 200 });
  });
});

describe('error envelope', () => {
  it('converts the backend error envelope into an ApiError', async () => {
    const { client } = setup(() =>
      jsonResponse(422, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Some fields are invalid.',
          details: [
            { field: 'full_name', issue: 'Field required' },
            { field: 'full_name', issue: 'second issue is ignored' },
            { field: 'login_id', issue: 'Too short' },
            { bogus: true },
          ],
          request_id: 'req-12345678',
        },
      }),
    );

    const error = await catchError(client.post('/students', {}));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      kind: 'http',
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Some fields are invalid.',
      requestId: 'req-12345678',
    });
    expect(error.details).toHaveLength(3);
    expect(error.fieldErrors()).toEqual({ full_name: 'Field required', login_id: 'Too short' });
  });

  it('uses the X-Request-ID header when the body has no request id', async () => {
    const { client } = setup(() =>
      jsonResponse(503, { error: { code: 'SERVICE_UNAVAILABLE', message: 'Down.' } }, {
        'x-request-id': 'hdr-12345678',
      }),
    );

    const error = await catchError(client.get('/health'));
    expect(error).toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE', requestId: 'hdr-12345678' });
    expect(error.details).toEqual([]);
  });

  it('never shows a non-envelope error body (e.g. a proxy page) to users', async () => {
    const { client } = setup(
      () =>
        new Response('<h1>502 Bad Gateway</h1> nginx', {
          status: 502,
          headers: { 'content-type': 'text/html' },
        }),
    );

    const error = await catchError(client.get('/health'));
    expect(error).toMatchObject({ kind: 'http', status: 502, code: 'HTTP_502' });
    expect(error.message).not.toContain('nginx');
  });
});

describe('network failures', () => {
  it('turns a fetch rejection into a NETWORK_ERROR ApiError', async () => {
    const { client } = setup(() => {
      throw new TypeError('Network request failed');
    });

    const error = await catchError(client.get('/health'));
    expect(error).toMatchObject({ kind: 'network', status: 0, code: 'NETWORK_ERROR' });
    expect(error.message).toBe("Can't reach the server. Check your connection and try again.");
  });

  it('times out a request that never answers', async () => {
    jest.useFakeTimers();
    try {
      const { client } = setup(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      );

      const pending = catchError(client.get('/health', { timeoutMs: 50 }));
      jest.advanceTimersByTime(50);

      await expect(pending).resolves.toMatchObject({ kind: 'timeout', code: 'TIMEOUT', status: 0 });
    } finally {
      jest.useRealTimers();
    }
  });

  it('passes a caller cancellation through instead of reporting an error', async () => {
    const { client } = setup(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted by caller')));
        }),
    );
    const controller = new AbortController();

    const pending = client.get('/health', { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toThrow('aborted by caller');
  });
});
