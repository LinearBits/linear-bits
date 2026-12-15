import { afterEach, describe, expect, it, vi } from 'vitest';
import { clampedIsoDate, nonNegativeInt, normalizeRecordItemId } from './normalize';

describe('normalizeRecordItemId', () => {
  it('trims and caps, and rejects blanks, NULs, non-strings and prototype-named ids', () => {
    expect(normalizeRecordItemId('  two-sum  ', 200)).toBe('two-sum');
    expect(normalizeRecordItemId('abcdef', 3)).toBe('abc');
    expect(normalizeRecordItemId('   ', 200)).toBeNull();
    expect(normalizeRecordItemId('two\0sum', 200)).toBeNull();
    expect(normalizeRecordItemId(42, 200)).toBeNull();
    for (const id of ['__proto__', 'constructor', 'prototype']) {
      expect(normalizeRecordItemId(id, 200)).toBeNull();
    }
  });
});

describe('clampedIsoDate', () => {
  afterEach(() => vi.useRealTimers());

  it('never stamps ahead of now, and never below the epoch', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-09T12:00:00.000Z'));
    expect(clampedIsoDate(Date.now() + 60_000)).toBe('2026-07-09T12:00:00.000Z');
    expect(clampedIsoDate(Date.parse('2026-01-01T00:00:00.000Z'))).toBe('2026-01-01T00:00:00.000Z');
    expect(clampedIsoDate(-5)).toBe('1970-01-01T00:00:00.001Z');
  });
});

describe('nonNegativeInt', () => {
  it('rounds, floors at zero and zeroes anything non-finite', () => {
    expect(nonNegativeInt(2.6)).toBe(3);
    expect(nonNegativeInt(-4)).toBe(0);
    expect(nonNegativeInt(Number.NaN)).toBe(0);
    expect(nonNegativeInt('7')).toBe(0);
    expect(nonNegativeInt(undefined)).toBe(0);
  });
});
