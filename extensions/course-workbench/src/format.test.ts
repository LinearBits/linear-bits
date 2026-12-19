import { describe, expect, it } from 'vitest';
import { countOf, formatFixed, formatItemLabel, formatNumber, formatTermTitle } from './format';

describe('workbench number formatting', () => {
  it('groups digits like toLocaleString and pads fixed decimals', () => {
    expect(formatNumber(2500)).toBe((2500).toLocaleString());
    expect(formatNumber(1.23456)).toBe((1.23456).toLocaleString());
    expect(formatFixed(2, 4)).toBe(
      new Intl.NumberFormat(undefined, { minimumFractionDigits: 4 }).format(2),
    );
    expect(formatFixed(99.60059, 4)).toBe(
      new Intl.NumberFormat(undefined, {
        minimumFractionDigits: 4,
        maximumFractionDigits: 4,
      }).format(99.6006),
    );
  });

  it('never shows a negative zero', () => {
    expect(formatFixed(-0, 2)).toBe(formatFixed(0, 2));
    expect(formatNumber(-0)).toBe(formatNumber(0));
  });

  it('agrees the noun with the count', () => {
    expect(countOf(1, 'term')).toBe('1 term');
    expect(countOf(0, 'card')).toBe('0 cards');
    expect(countOf(2, 'reference deck')).toBe('2 reference decks');
    expect(countOf(3, 'person', 'people')).toBe('3 people');
  });

  it('humanizes catalog item slugs and softens screaming ALL-CAPS terms', () => {
    expect(formatItemLabel('java-micro-safe-comparator-chaining')).toBe(
      'Safe comparator chaining',
    );
    expect(formatItemLabel('go-tiny-full-slice-capacity')).toBe('Full slice capacity');
    expect(formatItemLabel('dp-2d-reconstruction')).toBe('DP 2D reconstruction');
    expect(formatItemLabel('pattern-bfs')).toBe('Pattern BFS');

    expect(formatTermTitle('BARE NODE')).toBe('Bare node');
    expect(formatTermTitle('CHOOSE, THEN UNDO')).toBe('Choose, then undo');
    expect(formatTermTitle('FIFO / LIFO')).toBe('FIFO / LIFO');
    expect(formatTermTitle('ArrayDeque: Safe Null-Returning vs Throwing Methods')).toBe(
      'ArrayDeque: Safe Null-Returning vs Throwing Methods',
    );
  });
});
