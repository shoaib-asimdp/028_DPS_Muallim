import { t } from '@/i18n';

/** One entry of the backend error envelope's `details` list (docs/ARCHITECTURE.md §7.2). */
export type ApiErrorDetail = { field: string; issue: string };

/**
 * Where the failure happened:
 * - http: the server answered with a non-2xx status
 * - network: no response (offline, DNS, refused connection)
 * - timeout: no response within the time limit
 * - invalid_response: a 2xx response whose body was not the expected JSON
 */
export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'invalid_response';

/** Every API failure is thrown as an ApiError. Messages are safe to show to users. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP status, or 0 when there was no response. */
  readonly status: number;
  /** Machine-readable code, e.g. VALIDATION_ERROR, NETWORK_ERROR. */
  readonly code: string;
  readonly details: ApiErrorDetail[];
  readonly requestId: string | null;

  constructor(init: {
    kind: ApiErrorKind;
    status: number;
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string | null;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? [];
    this.requestId = init.requestId ?? null;
  }

  /** Field errors keyed by field name, for showing 422 errors next to form inputs. */
  fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const { field, issue } of this.details) {
      result[field] ??= issue;
    }
    return result;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseDetails(value: unknown): ApiErrorDetail[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) =>
    isRecord(item) && typeof item.field === 'string' && typeof item.issue === 'string'
      ? [{ field: item.field, issue: item.issue }]
      : [],
  );
}

/** Build an ApiError from a non-2xx response body (parsed JSON or undefined). */
export function errorFromResponse(
  status: number,
  body: unknown,
  headerRequestId: string | null,
): ApiError {
  const envelope = isRecord(body) && isRecord(body.error) ? body.error : undefined;
  if (envelope && typeof envelope.code === 'string' && typeof envelope.message === 'string') {
    return new ApiError({
      kind: 'http',
      status,
      code: envelope.code,
      message: envelope.message,
      details: parseDetails(envelope.details),
      requestId: typeof envelope.request_id === 'string' ? envelope.request_id : headerRequestId,
    });
  }
  // Not our envelope (e.g. a proxy error page): never show its raw body.
  return new ApiError({
    kind: 'http',
    status,
    code: `HTTP_${status}`,
    message: t('error.unexpected'),
    requestId: headerRequestId,
  });
}
