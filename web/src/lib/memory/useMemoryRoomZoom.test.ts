import { describe, expect, it } from 'vitest';
import { fittedZoom, MEMORY_ROOM_ZOOM } from './useMemoryRoomZoom';

const DESKTOP = { width: 1440, height: 900 };

describe('fittedZoom', () => {
  it('enlarges by half again when the viewport has room', () => {
    expect(fittedZoom({ width: 480, height: 520 }, DESKTOP)).toBe(MEMORY_ROOM_ZOOM);
  });

  it('caps the factor so the panel can never be clipped off screen', () => {
    // 520 × 1.5 = 780, taller than the 700px window minus its margins.
    const zoom = fittedZoom({ width: 480, height: 520 }, { width: 1440, height: 700 });

    expect(zoom).toBeLessThan(MEMORY_ROOM_ZOOM);
    expect(520 * zoom).toBeLessThanOrEqual(700 - 32);
  });

  it('caps on width too, for a narrow window', () => {
    const zoom = fittedZoom({ width: 480, height: 320 }, { width: 600, height: 1200 });

    expect(480 * zoom).toBeLessThanOrEqual(600 - 32);
  });

  it('never shrinks a panel that is already bigger than the viewport', () => {
    expect(fittedZoom({ width: 900, height: 900 }, { width: 500, height: 500 })).toBe(1);
  });

  it('is a no-op for an unmeasured panel', () => {
    expect(fittedZoom({ width: 0, height: 0 }, DESKTOP)).toBe(1);
  });
});
