import {
  ForbiddenError,
  MalformedResponseError,
  NetworkUnreachableError,
  NotFoundError,
  PlatformError,
  RateLimitedError,
  RequestAbortedError,
  UnauthorizedError,
  UnclassifiedApiError,
  ValidationError,
  isLinearError,
  type LinearError,
  type LinearErrorInput,
} from './linearErrors';

export interface ApiErrorBody {
  error?: string | undefined;
  message?: string | undefined;
  code?: string | undefined;
  details?: unknown;
  [key: string]: unknown;
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

/** Lightweight runtime validator kept zod-free so cold boot does not pull in zod (~19 KiB gz). */
export const ApiErrorBodySchema = {
  safeParse(raw: unknown): { success: true; data: ApiErrorBody } | { success: false } {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return { success: false };
    }
    const record = raw as Record<string, unknown>;
    if (
      !isOptionalString(record.error) ||
      !isOptionalString(record.message) ||
      !isOptionalString(record.code)
    ) {
      return { success: false };
    }
    return { success: true, data: record as ApiErrorBody };
  },
};

export function parseApiErrorBody(raw: unknown): ApiErrorBody | null {
  const result = ApiErrorBodySchema.safeParse(raw);
  return result.success ? result.data : null;
}

export function parseRetryAfterMs(
  header: string | null | undefined,
  nowMs = Date.now(),
): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1_000);
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - nowMs);
  }
  return undefined;
}

export function classifyResponseError(input: LinearErrorInput): LinearError {
  const status = input.code;
  if (status === 401) return new UnauthorizedError(input);
  if (status === 403) return new ForbiddenError(input);
  if (status === 404) return new NotFoundError(input);
  if (status === 422 || status === 400) return new ValidationError(input);
  if (status === 429) return new RateLimitedError(input);
  if (status !== undefined && status >= 500) return new PlatformError(input);
  return new UnclassifiedApiError(input);
}

export function classifyError(
  err: unknown,
  context: Omit<LinearErrorInput, 'message' | 'cause'> = {},
): LinearError {
  if (isLinearError(err)) return err;
  if (err instanceof DOMException && err.name === 'AbortError') {
    return new RequestAbortedError({ ...context, message: err.message, cause: err });
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return new RequestAbortedError({ ...context, message: err.message, cause: err });
  }
  if (err instanceof SyntaxError) {
    return new MalformedResponseError({ ...context, message: err.message, cause: err });
  }
  if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
    return new NetworkUnreachableError({ ...context, message: err.message, cause: err });
  }
  const message = err instanceof Error ? err.message : String(err);
  return new UnclassifiedApiError({ ...context, message, cause: err });
}
