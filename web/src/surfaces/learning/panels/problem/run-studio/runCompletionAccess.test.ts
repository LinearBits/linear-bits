import { describe, expect, it } from 'vitest';
import { resolveRunCompletionAccess } from './runCompletionAccess';

const account = {
  loading: false,
  authUnavailable: false,
  profile: { id: 'profile-1' },
  isAnonymous: false,
} as Parameters<typeof resolveRunCompletionAccess>[0];

describe('resolveRunCompletionAccess', () => {
  it('keeps provider-less and signed-out Practice local', () => {
    expect(resolveRunCompletionAccess(null, false, false).mode).toBe('guest');
    expect(
      resolveRunCompletionAccess(
        { loading: false, authUnavailable: false, profile: null, isAnonymous: true },
        false,
        false,
      ).mode,
    ).toBe('guest');
  });

  it('fails closed while account auth is loading or unavailable', () => {
    expect(resolveRunCompletionAccess({ ...account!, loading: true }, true, true).mode).toBe(
      'unavailable',
    );
    expect(
      resolveRunCompletionAccess({ ...account!, authUnavailable: true }, true, true).mode,
    ).toBe('unavailable');
  });

  it('requires both v2 capability and an advertised judge pair', () => {
    expect(resolveRunCompletionAccess(account, false, true).mode).toBe('unavailable');
    const unsupported = resolveRunCompletionAccess(account, true, false);
    expect(unsupported.mode).toBe('unavailable');
    expect(unsupported.unavailableMessage).toContain('problem, version, and language');
    expect(resolveRunCompletionAccess(account, true, true).mode).toBe('trusted');
  });

  it('never tells the learner an unverified pass was recorded', () => {
    // startTrustedVerification returns before recordCompletion in this mode.
    const cases = [
      resolveRunCompletionAccess({ ...account!, loading: true }, true, true),
      resolveRunCompletionAccess(account, false, true),
      resolveRunCompletionAccess(account, true, false),
    ];
    for (const access of cases) {
      expect(access.mode).toBe('unavailable');
      expect(access.unavailableMessage).toContain('not added to My Learning');
      expect(access.unavailableMessage).not.toMatch(/\brecorded\b/);
    }
  });

  it('keeps Free account runs stateless instead of writing trusted solve evidence', () => {
    expect(resolveRunCompletionAccess(account, true, true, false).mode).toBe('guest');
  });
});
