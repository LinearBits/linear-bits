import { describe, expect, it } from 'vitest';
import { formatTime } from '../puzzle/lib';
import { formatClock } from './clock';

describe('formatClock', () => {
  it('writes minutes and zero-padded seconds', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(30)).toBe('0:30');
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(600)).toBe('10:00');
  });

  it('drops fractions and never goes below zero', () => {
    expect(formatClock(59.9)).toBe('0:59');
    expect(formatClock(-3)).toBe('0:00');
  });

  it('backs the puzzles’ elapsed time', () => {
    expect(formatTime(61_500)).toBe('1:01');
  });
});
