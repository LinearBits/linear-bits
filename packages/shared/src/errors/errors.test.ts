import { describe, expect, it } from 'vitest';
import {
  classifyError,
  classifyResponseError,
  collectEmptyBodyDiagnostics,
  parseApiErrorBody,
  parseRetryAfterMs,
} from './index';

describe('LinearError classification and PII-redacted Sentry messages', () => {
  it('classifies HTTP statuses and redacts user-facing message from sentryMessage', () => {
    const err = classifyResponseError({
      code: 403,
      message: 'User alice@example.com cannot open workspace secret-co',
      method: 'GET',
      endpoint: '/api/v1/workspaces/:id',
      errorCode: 'forbidden',
    });
    expect(err._tag).toBe('ForbiddenError');
    expect(err.fault).toBe('user');
    expect(err.retryable).toBe(false);
    expect(err.sentryMessage).toBe(
      'ForbiddenError GET /api/v1/workspaces/:id status=403 code=forbidden',
    );
    expect(err.sentryMessage).not.toContain('alice@example.com');
  });

  it('marks 503 retryable and validates error JSON via zod', () => {
    const err = classifyResponseError({ code: 503, message: 'busy' });
    expect(err._tag).toBe('PlatformError');
    expect(err.retryable).toBe(true);
    expect(parseApiErrorBody({ error: 'rate limited', code: 'rate_limit' })).toEqual({
      error: 'rate limited',
      code: 'rate_limit',
    });
    expect(parseApiErrorBody('not-an-object')).toBeNull();
  });

  it('parses Retry-After seconds and HTTP-dates and classifies fetch errors', () => {
    expect(parseRetryAfterMs('12')).toBe(12_000);
    const future = new Date(Date.now() + 5_000).toUTCString();
    expect((parseRetryAfterMs(future) ?? 0) > 0).toBe(true);
    expect(classifyError(new SyntaxError('Unexpected end of JSON'))._tag).toBe(
      'MalformedResponseError',
    );
    expect(classifyError(new TypeError('Failed to fetch'))._tag).toBe('NetworkUnreachableError');
  });

  it('collects only safe headers for empty-body diagnostics', () => {
    const headers = new Headers({
      'content-type': 'application/json',
      'x-request-id': 'req-123',
      authorization: 'Bearer should-never-appear',
    });
    const diag = collectEmptyBodyDiagnostics(headers);
    expect(diag.headers['header_content_type']).toBe('application/json');
    expect(diag.headers['header_x_request_id']).toBe('req-123');
    expect(Object.keys(diag.headers)).not.toContain('header_authorization');
  });
});
