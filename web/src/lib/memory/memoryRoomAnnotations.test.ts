import { describe, expect, it } from 'vitest';
import { clampMemoryRoomPercent, isMemoryRoomPercentOnPlate } from './memoryRoomAnnotations';

describe('memory room plate percents', () => {
  it('accepts coordinates on the plate and rejects the rest', () => {
    expect(isMemoryRoomPercentOnPlate(0)).toBe(true);
    expect(isMemoryRoomPercentOnPlate(100)).toBe(true);
    expect(isMemoryRoomPercentOnPlate(-0.1)).toBe(false);
    expect(isMemoryRoomPercentOnPlate(100.1)).toBe(false);
    expect(isMemoryRoomPercentOnPlate(Number.NaN)).toBe(false);
  });

  it('clamps and rounds to one decimal for authored dots', () => {
    expect(clampMemoryRoomPercent(-4)).toBe(0);
    expect(clampMemoryRoomPercent(104.2)).toBe(100);
    expect(clampMemoryRoomPercent(33.36)).toBe(33.4);
  });
});
