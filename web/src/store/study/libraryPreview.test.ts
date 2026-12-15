import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import {
  libraryCompanyIds,
  libraryItemBlurb,
  libraryMinutesLabel,
  libraryPatternLabel,
  libraryPreviewMeta,
  libraryStatusHelp,
  librarySubline,
} from './libraryPreview';

vi.mock(
  '@/content/companyInterviewData',
  () => import('@/content/companyInterviewData.testSupport'),
);

const item = {
  id: 'valid-palindrome',
  kind: 'problem',
  title: 'Valid palindrome',
  summary: 'Skip non-letters and walk inward from both ends.',
  gist: 'Two pointers from both ends.',
  difficulty: 'Easy',
  tags: [],
  prereqs: [],
  courseId: 'arrays',
  topicId: 'searching',
  status: 'todo',
  estimatedMinutes: 15,
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: [],
  learningObjectives: [],
  contentVersion: '1',
} as Item;

describe('libraryPreview', () => {
  it('prefers gist, then summary, for the hover blurb', () => {
    expect(libraryItemBlurb(item)).toBe('Two pointers from both ends.');
    const { gist: _gist, ...withoutGist } = item;
    expect(libraryItemBlurb(withoutGist)).toBe('Skip non-letters and walk inward from both ends.');
    expect(libraryMinutesLabel(15)).toBe('15 min');
    expect(libraryStatusHelp('in-progress')).toMatch(/Started/);
  });

  it('packs title, blurb, and facts for the hover card', () => {
    const preview = libraryPreviewMeta(item, 'Searching', {
      attempted: true,
      completed: false,
      mastered: false,
      status: 'in-progress',
      countsTowardCompletion: false,
    });
    expect(preview.title).toBe('Valid palindrome');
    expect(preview.blurb).toBe('Two pointers from both ends.');
    expect(preview.facts.join(' ')).toMatch(/Problem|Easy|Searching|15 min|Started/);
  });

  const prep = {
    ...item,
    id: 'prep-prefix-sum-continuous-subarray-sum',
    pluginId: 'prep-prefix-sum-continuous-subarray-sum',
    title: 'Continuous Subarray Sum',
  } as Item;

  it('reads the pattern from the boot-safe plugin summary', () => {
    expect(libraryPatternLabel(prep)).toBe('Prefix Sum Mod Map');
    expect(libraryPatternLabel({ pluginId: 'no-such-plugin' })).toBeNull();
    expect(libraryPatternLabel({})).toBeNull();
  });

  it('puts the pattern before the gist, once when they say the same thing', () => {
    expect(librarySubline(prep)).toBe('Prefix Sum Mod Map · Two pointers from both ends.');
    const { gist: _gist, ...patternSummary } = { ...prep, summary: 'prefix sum mod map' };
    expect(librarySubline(patternSummary)).toBe('Prefix Sum Mod Map');
    expect(librarySubline(item)).toBe('Two pointers from both ends.');
  });

  it('does not repeat the pattern in the hover facts when it is the blurb', () => {
    const { gist: _gist, ...patternSummary } = { ...prep, summary: 'Prefix Sum Mod Map' };
    const state = {
      attempted: false,
      completed: false,
      mastered: false,
      status: 'not-started' as const,
      countsTowardCompletion: false,
    };
    expect(libraryPreviewMeta(patternSummary, 'Prefix Sum', state).facts).not.toContain(
      'Prefix Sum Mod Map',
    );
    expect(libraryPreviewMeta(prep, 'Prefix Sum', state).facts).toContain('Prefix Sum Mod Map');
  });

  it('lists interview companies by id for the Company filter', () => {
    const twoSum = { ...item, id: 'two-sum-sorted', pluginId: 'two-sum-sorted' } as Item;
    expect(libraryCompanyIds(twoSum)).toContain('google');
    expect(libraryCompanyIds(twoSum)).toBe(libraryCompanyIds(twoSum));
    expect(libraryCompanyIds(item)).toEqual([]);
  });
});
