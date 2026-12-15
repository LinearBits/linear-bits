import { describe, expect, it } from 'vitest';
import { deadlineCountdown } from './deadline';

describe('deadlineCountdown', () => {
  it('shows a full ring before the host opens the window', () => {
    expect(deadlineCountdown(null, 5_000, 12_000)).toEqual({ progress: 1, secondsLeft: 12 });
  });

  it('counts down to the shared deadline, rounding seconds up', () => {
    expect(deadlineCountdown(10_000, 4_500, 12_000)).toEqual({
      progress: 5_500 / 12_000,
      secondsLeft: 6,
    });
  });

  it('stops at zero once the deadline has passed', () => {
    expect(deadlineCountdown(10_000, 11_000, 12_000)).toEqual({ progress: 0, secondsLeft: 0 });
  });
});
