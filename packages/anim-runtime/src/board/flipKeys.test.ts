import { describe, expect, it } from 'vitest';
import { flipKeys } from './flipKeys';

describe('flipKeys', () => {
  it('distinguishes numeric and string values with identical decimal text', () => {
    const keys = flipKeys([1, '1', 0, '0'], 'row:');
    expect(new Set(keys).size).toBe(4);
  });
});
