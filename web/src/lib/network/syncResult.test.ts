import { describe, expect, it } from 'vitest';
import { syncFailure } from './syncResult';

describe('syncFailure', () => {
  it.each([
    [0, 'offline', 'network_error'],
    [0, 'request timeout', 'timeout'],
    [408, '', 'timeout'],
    [429, '', 'rate_limited'],
    [503, '', 'server_error'],
  ])('marks transient status %s as retryable', (status, error, code) => {
    expect(syncFailure(status, error)).toEqual({
      ok: false,
      retryable: true,
      status,
      code,
    });
  });

  it.each([
    [400, 'bad_request'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'conflict'],
  ])('keeps permanent status %s dirty without automatic retry', (status, code) => {
    expect(syncFailure(status)).toEqual({
      ok: false,
      retryable: false,
      status,
      code,
    });
  });

  it.each([
    ['guest import already used', 'guest_import_used'],
    ['guest import window closed', 'guest_import_closed'],
    ['idempotency key reused with a different body', 'conflict'],
  ])('names the spent guest import apart from other conflicts: %s', (error, code) => {
    expect(syncFailure(409, error)).toMatchObject({ retryable: false, code });
  });
});
