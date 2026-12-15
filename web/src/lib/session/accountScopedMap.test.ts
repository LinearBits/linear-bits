import { afterEach, describe, expect, it } from 'vitest';
import { accountScopedMap } from './accountScopedMap';
import { publishAccountSession, resetAccountSessionForTests } from './accountSession';

afterEach(() => {
  resetAccountSessionForTests();
});

describe('accountScopedMap', () => {
  it('carries guest entries into the account that signs in, then drops them when it leaves', () => {
    const drafts = accountScopedMap<string, string>();
    publishAccountSession({ id: 'guest-1', anonymous: true });
    drafts.set('two-sum', 'guest draft');

    publishAccountSession({ id: 'account-a', anonymous: false });
    expect(drafts.get('two-sum')).toBe('guest draft');

    publishAccountSession({ id: 'account-b', anonymous: false });
    expect(drafts.size).toBe(0);
  });

  it('drops entries on every identity change when asked', () => {
    const seen = accountScopedMap<string, number>('identity');
    publishAccountSession({ id: 'guest-1', anonymous: true });
    seen.set('hint', 2);
    publishAccountSession({ id: 'account-a', anonymous: false });
    expect(seen.has('hint')).toBe(false);
  });
});
