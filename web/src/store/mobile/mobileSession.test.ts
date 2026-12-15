/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { clearMobileSession, loadMobileSession, saveMobileSession } from './mobileSession';

describe('mobileSession', () => {
  beforeEach(() => {
    localStorage.clear();
    clearMobileSession();
  });

  it('round-trips a saved session', () => {
    saveMobileSession({ topicId: 'browse-arrays', itemId: 'two-sum', pIdx: 2, cIdx: 1 });
    expect(loadMobileSession()).toMatchObject({
      topicId: 'browse-arrays',
      itemId: 'two-sum',
      pIdx: 2,
      cIdx: 1,
    });
  });

  it('returns a stable snapshot reference while the stored session is unchanged', () => {
    saveMobileSession({ topicId: 'browse-arrays', pIdx: 0, cIdx: 0 });
    const first = loadMobileSession();
    expect(loadMobileSession()).toBe(first);
    expect(loadMobileSession()).toBe(first);
  });

  it('returns null after the session is cleared', () => {
    saveMobileSession({ topicId: 'browse-arrays', pIdx: 0, cIdx: 0 });
    clearMobileSession();
    expect(loadMobileSession()).toBeNull();
  });
});
