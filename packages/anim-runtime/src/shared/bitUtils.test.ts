import { describe, expect, it } from 'vitest';
import { exponentBitStrings, toBitNumbers, toBitStrings } from './bitUtils';

describe('bitUtils', () => {
  it('handles values >= 2^31 and widths >= 32 without signed int32 overflow', () => {
    expect(exponentBitStrings(0)).toEqual(['0']);
    expect(exponentBitStrings(13)).toEqual(['1', '1', '0', '1']);
    expect(exponentBitStrings(2147483648)).toEqual(['1', ...new Array(31).fill('0')]);
    expect(exponentBitStrings(4294967296)).toEqual(['1', ...new Array(32).fill('0')]);
    expect(toBitStrings(2147483648, 32)).toEqual(['1', ...new Array(31).fill('0')]);
    expect(toBitNumbers(4294967297, 33)).toEqual([1, ...new Array(31).fill(0), 1]);
  });
});
