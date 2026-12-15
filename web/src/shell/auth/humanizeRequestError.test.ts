import { describe, expect, it } from 'vitest';
import {
  REQUEST_ERROR_COPY,
  classifyRequestError,
  humanizeRequestError,
  humanizeThrownError,
} from './humanizeRequestError';

describe('humanizeRequestError', () => {
  it('turns a dead connection into connection copy', () => {
    expect(humanizeRequestError({ status: 0, error: 'Failed to fetch' })).toBe(
      REQUEST_ERROR_COPY.network,
    );
    expect(humanizeRequestError({ error: 'Network error — check your connection' })).toBe(
      REQUEST_ERROR_COPY.network,
    );
    expect(humanizeRequestError({ error: 'Network error' })).toBe(REQUEST_ERROR_COPY.network);
  });

  it('turns a 429 into wait copy', () => {
    expect(humanizeRequestError({ status: 429, error: 'rate limit exceeded' })).toBe(
      REQUEST_ERROR_COPY['rate-limited'],
    );
    expect(humanizeRequestError({ error: 'Request failed (429)' })).toBe(
      REQUEST_ERROR_COPY['rate-limited'],
    );
  });

  it.each([
    { status: 503, error: 'database unavailable' },
    { status: 500, error: 'Request failed (500)' },
    { error: 'Request failed (502)' },
    { error: 'activation failed' },
    { error: 'lookup failed' },
    { error: 'server busy' },
  ])('never shows an operator string: %o', (failure) => {
    expect(classifyRequestError(failure)).toBe('server');
    expect(humanizeRequestError(failure)).toBe(REQUEST_ERROR_COPY.server);
  });

  it('passes a 4xx sentence written for the learner through unchanged', () => {
    expect(humanizeRequestError({ status: 400, error: 'Activation link expired' })).toBe(
      'Activation link expired',
    );
    expect(humanizeRequestError({ status: 404, error: 'Invitation expired' })).toBe(
      'Invitation expired',
    );
  });

  it('uses the fallback for a 4xx with no message', () => {
    expect(humanizeRequestError({ status: 400, error: '' }, 'Could not do it.')).toBe(
      'Could not do it.',
    );
  });

  it('keeps thrown messages off the screen unless they name the transport', () => {
    expect(humanizeThrownError(new TypeError('Failed to fetch'), 'fallback')).toBe(
      REQUEST_ERROR_COPY.network,
    );
    expect(humanizeThrownError(new Error('Cannot read properties of undefined'), 'fallback')).toBe(
      'fallback',
    );
    expect(humanizeThrownError('Request failed (500)', 'fallback')).toBe(REQUEST_ERROR_COPY.server);
  });
});
