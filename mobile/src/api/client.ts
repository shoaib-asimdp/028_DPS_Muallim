import { getConfig } from '@/config';
import { t } from '@/i18n';

import { ApiError, errorFromResponse } from './errors';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type RequestOptions = {
  /** Serialised as JSON. */
  body?: unknown;
  headers?: Record<string, string>;
  /** Overrides the client's default timeout for this request. */
  timeoutMs?: number;
  /** Lets the caller cancel, e.g. when a screen unmounts. */
  signal?: AbortSignal;
  /** Sent as `Authorization: Bearer <token>`. */
  accessToken?: string;
};

export type ApiClientOptions = {
  /** Absolute base URL ending in /api/v1. */
  baseUrl: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
};

export type ApiClient = {
  request<T>(method: HttpMethod, path: string, options?: RequestOptions): Promise<T>;
  get<T>(path: string, options?: Omit<RequestOptions, 'body'>): Promise<T>;
  post<T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>): Promise<T>;
  delete<T>(path: string, options?: Omit<RequestOptions, 'body'>): Promise<T>;
};

export const DEFAULT_TIMEOUT_MS = 15_000;

function isJson(response: Response): boolean {
  return (response.headers.get('content-type') ?? '').toLowerCase().includes('json');
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  return text.length === 0 ? undefined : (JSON.parse(text) as unknown);
}

/**
 * Small JSON client for the Muallim API. Paths are relative to the base URL
 * (e.g. '/health'); absolute URLs are refused so requests never leave the API host.
 * Pass `accessToken` for endpoints that need a signed-in user; token refresh is MU-006.
 */
export function createApiClient({
  baseUrl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchFn = (input, init) => fetch(input, init),
}: ApiClientOptions): ApiClient {
  const root = baseUrl.replace(/\/+$/, '');

  async function request<T>(
    method: HttpMethod,
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    if (!path.startsWith('/') || path.startsWith('//')) {
      throw new TypeError(`API path must start with a single "/": ${path}`);
    }

    const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
    if (options.accessToken) {
      headers.Authorization = `Bearer ${options.accessToken}`;
    }
    let body: string | FormData | undefined;
    if (options.body instanceof FormData) {
      // A file upload (MU-070): fetch sets the multipart Content-Type with its boundary.
      body = options.body;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs ?? timeoutMs);
    const onCallerAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onCallerAbort);

    let response: Response;
    try {
      if (options.signal?.aborted) {
        controller.abort();
      }
      response = await fetchFn(`${root}${path}`, {
        method,
        headers,
        body,
        signal: controller.signal,
      });
    } catch (cause) {
      if (timedOut) {
        throw new ApiError({
          kind: 'timeout',
          status: 0,
          code: 'TIMEOUT',
          message: t('error.timeout'),
        });
      }
      if (options.signal?.aborted) {
        throw cause; // cancelled by the caller: not an error to show
      }
      throw new ApiError({
        kind: 'network',
        status: 0,
        code: 'NETWORK_ERROR',
        message: t('error.network'),
      });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCallerAbort);
    }

    const requestId = response.headers.get('x-request-id');

    if (!response.ok) {
      let errorBody: unknown;
      if (isJson(response)) {
        try {
          errorBody = await readJson(response);
        } catch {
          errorBody = undefined;
        }
      }
      throw errorFromResponse(response.status, errorBody, requestId);
    }

    if (response.status === 204) {
      return undefined as T;
    }
    try {
      if (!isJson(response)) {
        throw new SyntaxError('Response is not JSON');
      }
      return (await readJson(response)) as T;
    } catch {
      throw new ApiError({
        kind: 'invalid_response',
        status: response.status,
        code: 'INVALID_RESPONSE',
        message: t('error.invalidResponse'),
        requestId,
      });
    }
  }

  return {
    request,
    get: (path, options) => request('GET', path, options),
    post: (path, body, options) => request('POST', path, { ...options, body }),
    patch: (path, body, options) => request('PATCH', path, { ...options, body }),
    delete: (path, options) => request('DELETE', path, options),
  };
}

let defaultClient: ApiClient | undefined;

/** The app-wide client, configured from EXPO_PUBLIC_API_URL on first use. */
export function getApiClient(): ApiClient {
  defaultClient ??= createApiClient({ baseUrl: getConfig().apiUrl });
  return defaultClient;
}
