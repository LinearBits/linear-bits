import { describe, expect, it } from 'vitest';
import { interviewBlueprint, scopedCategoryIds } from './interviewBlueprints';

describe('interview blueprints', () => {
  it('keeps general software engineering broad', () => {
    expect(scopedCategoryIds('general', 'mid')).toBeNull();
  });

  it('adds system-level topics to senior focused paths', () => {
    const categories = scopedCategoryIds('frontend', 'senior');
    expect(categories?.has('strings')).toBe(true);
    expect(categories?.has('database')).toBe(true);
    expect(categories?.has('streams-io')).toBe(true);
  });

  it('returns stable learner-facing labels', () => {
    expect(interviewBlueprint('data').label).toBe('Data and ML engineering');
  });
});
