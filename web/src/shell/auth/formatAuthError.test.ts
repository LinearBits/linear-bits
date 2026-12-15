import { describe, expect, it } from 'vitest';
import { formatAuthError } from './formatAuthError';

const BACKEND_AUTH_ERRORS = [
  'invalid_state',
  'invalid_session',
  'denied',
  'invalid_code',
  'exchange_failed',
  'invalid_nonce',
  'identity_conflict',
  'server_error',
  'session_error',
  'invalid verification',
  'invalid or expired verification',
  'verification temporarily unavailable',
  'rate limit exceeded',
  'invalid username',
  'password must be at most 72 bytes',
  'account suspended',
  'signups_paused',
] as const;

describe('formatAuthError backend contract', () => {
  it.each(BACKEND_AUTH_ERRORS)('maps %s to user-facing copy', (error) => {
    expect(formatAuthError(error)).not.toBe(error);
  });

  it('gives a suspended OAuth sign-in and the opaque signup conflict their own copy', () => {
    const generic = formatAuthError('definitely-unknown');
    expect(formatAuthError('account_unavailable')).toBe(formatAuthError('account suspended'));
    expect(formatAuthError('could not create account with those details')).not.toBe(generic);
  });

  it('never echoes an unknown code back at the user', () => {
    // Unknown codes reach here from URL params, and the result is rendered in a
    // role=alert inside our own sign-in dialog — echoing it verbatim turns any
    // link into first-party-branded phishing.
    const attack = 'Your account is locked. Call 555-0100 to restore access.';
    expect(formatAuthError(attack)).not.toContain('555-0100');
  });

  it('names both identifiers the sign-in field accepts', () => {
    // The field is labeled "Email or username", so copy that only mentions the
    // email is wrong for everyone who signed in with a username.
    expect(formatAuthError('account not found')).toBe(
      'No account with that email or username. Try signing up instead.',
    );
  });

  it('gives provider guidance without revealing whether an account exists', () => {
    expect(formatAuthError('invalid credentials')).toBe(
      'Password sign-in failed. Check your details, or choose the provider you used to join.',
    );
  });

  it('keeps our infrastructure out of the accounts-unavailable message', () => {
    const copy = formatAuthError('not-configured');
    expect(copy).toBe('Accounts are temporarily unavailable. Try again shortly.');
    expect(copy).not.toMatch(/database|server/i);
  });

  it('states the password limit in the unit the input enforces', () => {
    expect(formatAuthError('password must be at most 72 bytes')).toBe(
      'Password must be at most 72 characters.',
    );
  });

  it('keeps the network-failure message readable', () => {
    expect(formatAuthError('Network error — check your connection')).toBe(
      'Network error — check your connection',
    );
  });
});
