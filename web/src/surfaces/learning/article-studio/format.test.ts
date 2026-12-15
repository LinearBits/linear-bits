import { describe, expect, it } from 'vitest';
import {
  countOf,
  formatCount,
  formatDecimal,
  formatDuration,
  formatPercent,
  showingOf,
} from './format';

const decimals = (value: number, digits: number) =>
  new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);

describe('article studio number formatting', () => {
  it('pairs a count with the right noun form', () => {
    expect(countOf(1, 'room')).toBe('1 room');
    expect(countOf(3, 'room')).toBe('3 rooms');
    expect(countOf(2, 'series', 'series')).toBe('2 series');
    expect(countOf(Number.NaN, 'part')).toBe('0 parts');
  });

  it('says how much of a list is shown', () => {
    expect(showingOf(12, 12, 'article')).toBe('12 articles');
    expect(showingOf(1, 1, 'article')).toBe('1 article');
    expect(showingOf(3, 1340, 'article')).toBe(
      `Showing 3 of ${new Intl.NumberFormat().format(1340)} articles`,
    );
  });

  it('formats whole numbers and decimals in the reader locale', () => {
    expect(formatCount(1234)).toBe(new Intl.NumberFormat().format(1234));
    expect(formatDecimal(1.5)).toBe(decimals(1.5, 2));
    expect(formatDecimal(-0.256, 1)).toBe(decimals(-0.256, 1));
    expect(formatDecimal(Number.POSITIVE_INFINITY, 0)).toBe(decimals(0, 0));
    expect(formatDecimal(-0)).toBe(decimals(0, 2));
    expect(formatCount(-0)).toBe(formatCount(0));
  });

  it('formats a fraction as a percentage', () => {
    expect(formatPercent(0.425)).toBe(
      new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 }).format(
        0.425,
      ),
    );
    expect(formatPercent(0.1234, 1)).toBe(
      new Intl.NumberFormat(undefined, {
        style: 'percent',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(0.1234),
    );
  });

  it('writes reading time in hours and minutes', () => {
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(60)).toBe('1h 0m');
    expect(formatDuration(125)).toBe('2h 5m');
    expect(formatDuration(-4)).toBe('0m');
  });
});
