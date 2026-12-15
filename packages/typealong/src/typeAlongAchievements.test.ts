import { describe, expect, it } from 'vitest';
import { computeAchievements } from './typeAlongAchievements';

const base = {
  mistakes: 3,
  accuracy: 90,
  wpm: 40,
  maxCombo: 5,
  jumped: 0,
  resets: 1,
  lines: 5,
  newRecord: false,
};
const ids = (input: Parameters<typeof computeAchievements>[0]) =>
  computeAchievements(input).map((a) => a.id);

describe('computeAchievements', () => {
  it('awards Flawless only with zero mistakes (and not Sharpshooter)', () => {
    expect(ids({ ...base, mistakes: 0, accuracy: 100 })).toContain('flawless');
    expect(ids({ ...base, mistakes: 0, accuracy: 100 })).not.toContain('sharp');
  });

  it('awards Sharpshooter for high accuracy with some mistakes', () => {
    expect(ids({ ...base, mistakes: 1, accuracy: 96 })).toContain('sharp');
  });

  it('tiers speed: Blaze above Speedster', () => {
    expect(ids({ ...base, wpm: 85 })).toContain('blaze');
    expect(ids({ ...base, wpm: 85 })).not.toContain('speed');
    expect(ids({ ...base, wpm: 60 })).toContain('speed');
  });

  it('awards One-Shot only when no resets, and Jumper when a name was jumped', () => {
    expect(ids({ ...base, resets: 0 })).toContain('oneshot');
    expect(ids({ ...base, resets: 2 })).not.toContain('oneshot');
    expect(ids({ ...base, jumped: 4 })).toContain('jumper');
  });

  it('surfaces a new record first', () => {
    expect(computeAchievements({ ...base, newRecord: true })[0]?.id).toBe('record');
  });
});
