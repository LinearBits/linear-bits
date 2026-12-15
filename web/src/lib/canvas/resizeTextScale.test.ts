import { describe, expect, it } from 'vitest';
import { resizeTextScale } from './resizeTextScale';

describe('resizeTextScale', () => {
  const base = { width: 100, height: 50 };

  it('keeps text at its drawn size at or below the natural box', () => {
    expect(resizeTextScale(base, base)).toBe(1);
    expect(resizeTextScale({ width: 60, height: 30 }, base)).toBe(1);
  });

  it('grows by the smaller side ratio so the text still fits', () => {
    expect(resizeTextScale({ width: 300, height: 100 }, base)).toBe(2);
    expect(resizeTextScale({ width: 150, height: 400 }, base)).toBe(1.5);
  });

  it('caps the growth', () => {
    expect(resizeTextScale({ width: 10_000, height: 10_000 }, base)).toBe(4);
    expect(resizeTextScale({ width: 10_000, height: 10_000 }, base, 8)).toBe(8);
  });

  it('stays at 1 without a usable size or base', () => {
    expect(resizeTextScale({ width: 300, height: 300 }, null)).toBe(1);
    expect(resizeTextScale({}, base)).toBe(1);
    expect(resizeTextScale({ width: 300, height: 300 }, { width: 0, height: 50 })).toBe(1);
  });
});
