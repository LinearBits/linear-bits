import { describe, expect, it } from 'vitest';
import {
  assembleGameSeconds,
  createAssembleGameStats,
  isBetterAssembleTime,
  parseAssembleBestSeconds,
} from './types';

describe('assemble game helpers', () => {
  it('creates clamped completion stats', () => {
    expect(createAssembleGameStats(1000, 1750)).toEqual({ mistakes: 0, ms: 750, perfect: true });
    expect(createAssembleGameStats(2000, 1500, 1)).toEqual({ mistakes: 1, ms: 0, perfect: false });
  });

  it('parses persisted best seconds defensively', () => {
    expect(assembleGameSeconds({ mistakes: 0, ms: 1250, perfect: true })).toBe(1.25);
    expect(parseAssembleBestSeconds('3.5')).toBe(3.5);
    expect(parseAssembleBestSeconds('0')).toBeNull();
    expect(parseAssembleBestSeconds(null)).toBeNull();
  });

  it('compares new runs against the stored best', () => {
    expect(isBetterAssembleTime(2.9, 3)).toBe(true);
    expect(isBetterAssembleTime(3.1, 3)).toBe(false);
    expect(isBetterAssembleTime(0, null)).toBe(false);
  });
});
