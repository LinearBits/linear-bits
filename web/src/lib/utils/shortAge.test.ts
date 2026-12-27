import { describe, expect, it } from 'vitest';
import { shortAge } from './shortAge';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('shortAge', () => {
  it('counts whole units, never rounding an age up', () => {
    const now = 100 * 24 * HOUR;
    expect(shortAge(now - 59_900, now)).toBe('just now');
    expect(shortAge(now - 59.9 * MINUTE, now)).toBe('59m');
    expect(shortAge(now - 90 * MINUTE, now)).toBe('1h');
    expect(shortAge(now - 36 * HOUR, now)).toBe('1d');
    expect(shortAge(now + HOUR, now)).toBe('just now');
  });
});
