import { describe, expect, it } from 'vitest';
import { realtimeIdentityEpoch } from './realtimeIdentityEpoch';

describe('realtimeIdentityEpoch', () => {
  it('changes for sign-out, account replacement, and impersonation', () => {
    const account = realtimeIdentityEpoch({
      userId: 'one',
      isAnonymous: false,
      impersonating: false,
    });
    expect(
      realtimeIdentityEpoch({ userId: null, isAnonymous: true, impersonating: false }),
    ).not.toBe(account);
    expect(
      realtimeIdentityEpoch({ userId: 'two', isAnonymous: false, impersonating: false }),
    ).not.toBe(account);
    expect(
      realtimeIdentityEpoch({ userId: 'one', isAnonymous: false, impersonating: true }),
    ).not.toBe(account);
  });
});
