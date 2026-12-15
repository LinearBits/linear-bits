import { describe, expect, it } from 'vitest';
import { formatBeat, formatClock } from './clockFormat';

describe('formatBeat', () => {
  it('formats whole seconds as m:ss, letting minutes run past an hour', () => {
    expect(formatBeat(0)).toBe('0:00');
    expect(formatBeat(5)).toBe('0:05');
    expect(formatBeat(125)).toBe('2:05');
    expect(formatBeat(3661)).toBe('61:01');
  });

  it('floors fractions and never goes negative', () => {
    expect(formatBeat(59.9)).toBe('0:59');
    expect(formatBeat(-3)).toBe('0:00');
  });
});

describe('formatClock', () => {
  it('formats m:ss, letting minutes run past an hour', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(9_000)).toBe('0:09');
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(70 * 60_000)).toBe('70:00');
  });

  it('rounds to the nearest second and never goes negative', () => {
    expect(formatClock(1_499)).toBe('0:01');
    expect(formatClock(1_500)).toBe('0:02');
    expect(formatClock(-5_000)).toBe('0:00');
  });
});
