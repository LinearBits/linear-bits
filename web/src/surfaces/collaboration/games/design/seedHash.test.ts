import { describe, expect, it } from 'vitest';
import { seedHash } from './seedHash';

describe('seedHash', () => {
  it('matches the FNV-1a reference values', () => {
    expect(seedHash('')).toBe(2166136261);
    expect(seedHash('a')).toBe(0xe40c292c);
    expect(seedHash('foobar')).toBe(0xbf9cf968);
  });

  it('is stable and unsigned for any seed', () => {
    const value = seedHash('player-42');
    expect(seedHash('player-42')).toBe(value);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(value)).toBe(true);
  });
});
