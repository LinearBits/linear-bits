import { describe, expect, it } from 'vitest';
import { freeTierSummary, joinPhrases } from './freeTier';

const TITLES: Record<string, string> = {
  design: 'System Design',
  'golang-tiny': 'Go (Micro)',
};

const titleFor = (id: string) => TITLES[id];

describe('joinPhrases', () => {
  it('reads as a sentence, not a comma list', () => {
    expect(joinPhrases([])).toBe('');
    expect(joinPhrases(['one'])).toBe('one');
    expect(joinPhrases(['one', 'two'])).toBe('one and two');
    expect(joinPhrases(['one', 'two', 'three'])).toBe('one, two and three');
  });
});

/**
 * The sentence names the CARVE-OUT that costs no token, not the free tier —
 * the tier itself is the monthly learn-token allowance, which these rules say
 * nothing about.
 */
describe('freeTierSummary', () => {
  it('names difficulties and chapters from the published rules', () => {
    expect(freeTierSummary({ difficulties: ['Easy'], courseIds: ['design'] }, titleFor)).toBe(
      'every Easy problem in every chapter and the whole System Design chapter — open with an account, no token spent.',
    );
  });

  it('orders difficulties by the ladder, not by how they were saved', () => {
    expect(freeTierSummary({ difficulties: ['Hard', 'Easy'] }, titleFor)).toBe(
      'every Easy and Hard problem in every chapter — open with an account, no token spent.',
    );
  });

  it('drops a chapter the catalog cannot name rather than printing its id', () => {
    // "the whole retired-course chapter is free" is worse than not saying it.
    expect(freeTierSummary({ courseIds: ['retired-course', 'design'] }, titleFor)).toBe(
      'the whole System Design chapter — open with an account, no token spent.',
    );
    expect(freeTierSummary({ courseIds: ['retired-course'] }, titleFor)).toBe('');
  });

  it('says nothing when no rule is published', () => {
    expect(freeTierSummary(undefined, titleFor)).toBe('');
    expect(freeTierSummary({}, titleFor)).toBe('');
    expect(freeTierSummary({ difficulties: [], courseIds: [] }, titleFor)).toBe('');
  });

  it('pluralizes the chapter clause', () => {
    expect(freeTierSummary({ courseIds: ['design', 'golang-tiny'] }, titleFor)).toBe(
      'the whole System Design and Go (Micro) chapters — open with an account, no token spent.',
    );
  });
});
