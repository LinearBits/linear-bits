import { describe, expect, it } from 'vitest';
import { trimToNull } from './trimToNull';

describe('trimToNull', () => {
  it('returns the trimmed string, and null for blanks and non-strings', () => {
    expect(trimToNull('  two-sum \n')).toBe('two-sum');
    expect(trimToNull('   ')).toBeNull();
    expect(trimToNull('')).toBeNull();
    expect(trimToNull(undefined)).toBeNull();
    expect(trimToNull(null)).toBeNull();
    expect(trimToNull(42)).toBeNull();
  });
});
