import { describe, expect, it } from 'vitest';
import { freePracticeBeyond } from './FreePracticeHero';

describe('freePracticeBeyond', () => {
  it('names Easy free problems and what Pro adds', () => {
    expect(freePracticeBeyond()).toBe(
      'Every Easy problem in the library is free, with progress saved in this browser; Pro opens Medium and Hard problems, adds hosted runs, and saves your progress to your account',
    );
  });

  it('never prices a problem or limits the free library', () => {
    expect(freePracticeBeyond()).not.toMatch(/token|core|complete library|\d+ free problems/i);
  });
});
