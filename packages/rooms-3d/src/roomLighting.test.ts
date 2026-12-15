import { describe, expect, it } from 'vitest';
import { daylightColors, roomHaze } from './roomLighting';

describe('room daylight', () => {
  it('gives each named daylight its own key colour', () => {
    expect(daylightColors('morning').key).toBe('#fff4e0');
    expect(daylightColors('afternoon').key).toBe('#fff1d4');
    expect(daylightColors('dusk').key).toBe('#ffd0a8');
    expect(daylightColors('morning').fill).not.toBe(daylightColors('morning').key);
    expect(daylightColors('dusk').sky).toBe('#c4b4d8');
  });

  it('falls back to afternoon when a palace names an unknown daylight', () => {
    expect(daylightColors('midnight')).toEqual(daylightColors('afternoon'));
  });

  it('scales haze from the camera distance so the near furniture stays clear', () => {
    expect(roomHaze(10)).toEqual([8.5, 22]);
    expect(roomHaze(6.8)).toEqual([6.8 * 0.85, 6.8 * 2.2]);
    const [near, far] = roomHaze(7);
    expect(far).toBeGreaterThan(near);
  });
});
