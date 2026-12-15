import { describe, expect, it } from 'vitest';
import { unreadAfter } from './unread';

const log = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => ({ id: `m${from + i}` }));

describe('unreadAfter', () => {
  it('counts messages after the last read one', () => {
    expect(unreadAfter(log(0, 5), 'm2')).toBe(2);
    expect(unreadAfter(log(0, 5), 'm4')).toBe(0);
    expect(unreadAfter(log(0, 5), null)).toBe(5);
  });

  it('keeps counting once the capped log slides past the read point', () => {
    // A full 60-message log that has moved on by three.
    expect(unreadAfter(log(3, 63), 'm59')).toBe(3);
    expect(unreadAfter(log(70, 130), 'm59')).toBe(60);
  });
});
