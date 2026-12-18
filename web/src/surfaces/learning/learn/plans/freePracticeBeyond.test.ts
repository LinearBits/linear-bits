import { describe, expect, it } from 'vitest';
import { freePracticeBeyond } from './FreePracticeHero';

describe('freePracticeBeyond', () => {
  it('names the open problem library and what Pro adds', () => {
    expect(freePracticeBeyond()).toBe(
      'Every problem in the library is free with an account, with progress saved in this browser; Pro adds hosted runs, AI coaching, and saves your progress to your account',
    );
  });

  it('never prices a problem or limits the free library', () => {
    expect(freePracticeBeyond()).not.toMatch(/token|core|complete library|\d+ free problems/i);
  });
});
