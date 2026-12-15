// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import './index';

describe('shell realtime account cleanup', () => {
  it('forgets cached room seats once a sign-out cleanup runs', () => {
    sessionStorage.setItem('linear-pad:room-pid:ROOM1', 'p-previous-guest');
    sessionStorage.setItem('unrelated', 'kept');

    announceAccountStateCleared();

    expect(sessionStorage.getItem('linear-pad:room-pid:ROOM1')).toBeNull();
    expect(sessionStorage.getItem('unrelated')).toBe('kept');
  });
});
