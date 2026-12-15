import { describe, expect, it } from 'vitest';
import { countLabel, plural } from './plural';

describe('plural', () => {
  it('uses the singular for exactly one and the plural everywhere else', () => {
    expect(plural(1, 'problem')).toBe('problem');
    expect(plural(0, 'problem')).toBe('problems');
    expect(plural(2, 'problem')).toBe('problems');
  });

  it('takes an explicit plural for irregular nouns', () => {
    expect(plural(1, 'entry', 'entries')).toBe('entry');
    expect(plural(3, 'entry', 'entries')).toBe('entries');
  });
});

describe('countLabel', () => {
  it('renders the count beside the right form', () => {
    expect(countLabel(1, 'test')).toBe('1 test');
    expect(countLabel(0, 'test')).toBe('0 tests');
    expect(countLabel(35, 'test')).toBe('35 tests');
  });

  it('never leaks NaN or Infinity into copy', () => {
    expect(countLabel(Number.NaN, 'run')).toBe('0 runs');
    expect(countLabel(Number.POSITIVE_INFINITY, 'run')).toBe('0 runs');
  });
});
