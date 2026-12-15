import { describe, expect, it } from 'vitest';
import { escapeRegExp } from './escapeRegExp';

describe('escapeRegExp', () => {
  it('makes every metacharacter match itself literally', () => {
    const source = '.*+?^${}()|[]\\';
    expect(new RegExp(`^${escapeRegExp(source)}$`).test(source)).toBe(true);
    expect(escapeRegExp('a[b]')).toBe('a\\[b\\]');
  });
});
