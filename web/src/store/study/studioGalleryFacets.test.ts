import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import {
  describeGalleryExclusion,
  EMPTY_GALLERY_FACETS,
  filterGalleryItems,
  galleryFacetsActive,
  libraryActiveFilterCount,
  matchesGalleryItem,
  toggleGalleryDifficulty,
  toggleGalleryStatus,
} from './studioGalleryFacets';

vi.mock(
  '@/content/companyInterviewData',
  () => import('@/content/companyInterviewData.testSupport'),
);

function item(partial: Partial<Item> & Pick<Item, 'id'>): Item {
  return {
    kind: 'problem',
    title: partial.id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'arrays',
    topicId: 'searching',
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
    ...partial,
  };
}

const easy = item({ id: 'easy', difficulty: 'Easy' });
const hard = item({ id: 'hard', difficulty: 'Hard' });
const lesson = item({ id: 'lesson', kind: 'reading' });
const marks = {
  attemptedIds: new Set(['easy']),
  solvedIds: new Set(['hard']),
  savedIds: new Set(['easy']),
};

describe('studioGalleryFacets', () => {
  it('treats the default Problem kind as an active chip', () => {
    expect(galleryFacetsActive(EMPTY_GALLERY_FACETS)).toBe(true);
    expect(libraryActiveFilterCount(EMPTY_GALLERY_FACETS)).toBe(0);
    expect(matchesGalleryItem(easy, EMPTY_GALLERY_FACETS, marks)).toBe(true);
    expect(matchesGalleryItem(lesson, EMPTY_GALLERY_FACETS, marks)).toBe(false);
  });

  it('ANDs status, difficulty, saved, and kind', () => {
    const facets = {
      ...EMPTY_GALLERY_FACETS,
      status: 'attempted' as const,
      difficulty: 'Easy' as const,
      saved: true,
      kind: 'problem' as const,
    };
    expect(matchesGalleryItem(easy, facets, marks)).toBe(true);
    expect(matchesGalleryItem(hard, facets, marks)).toBe(false);
    expect(filterGalleryItems([easy, hard, lesson], facets, marks)).toEqual([easy]);
  });

  it('maps Todo / Attempted / Solved onto progress marks', () => {
    expect(matchesGalleryItem(easy, { ...EMPTY_GALLERY_FACETS, status: 'todo' }, marks)).toBe(
      false,
    );
    expect(matchesGalleryItem(easy, { ...EMPTY_GALLERY_FACETS, status: 'attempted' }, marks)).toBe(
      true,
    );
    expect(matchesGalleryItem(hard, { ...EMPTY_GALLERY_FACETS, status: 'solved' }, marks)).toBe(
      true,
    );
  });

  it('counts only the choices the learner made as active filters', () => {
    expect(libraryActiveFilterCount(EMPTY_GALLERY_FACETS)).toBe(0);
    expect(libraryActiveFilterCount({ ...EMPTY_GALLERY_FACETS, kind: 'all' })).toBe(1);
    expect(
      libraryActiveFilterCount(
        { ...EMPTY_GALLERY_FACETS, difficulty: 'Hard', saved: true },
        'data-structures',
        'arrays',
      ),
    ).toBe(4);
  });

  it('toggles chips back to all / none', () => {
    const todo = toggleGalleryStatus(EMPTY_GALLERY_FACETS, 'todo');
    expect(todo.status).toBe('todo');
    expect(toggleGalleryStatus(todo, 'todo').status).toBe('all');
    const easyOnly = toggleGalleryDifficulty(EMPTY_GALLERY_FACETS, 'Easy');
    expect(easyOnly.difficulty).toBe('Easy');
    expect(toggleGalleryDifficulty(easyOnly, 'Easy').difficulty).toBeNull();
  });

  it('names the active chips in the empty-state line', () => {
    expect(
      describeGalleryExclusion({
        ...EMPTY_GALLERY_FACETS,
        status: 'solved',
        difficulty: 'Hard',
        saved: true,
        kind: 'problem',
      }),
    ).toContain('Solved + Hard + Saved”');
    expect(
      describeGalleryExclusion({ ...EMPTY_GALLERY_FACETS, game: 'cleared', company: 'google' }),
    ).toContain('Game cleared + Google”');
  });

  it('never blames the default kind for an empty list', () => {
    // A search alone came up empty: "Nothing matches “Problem”" named a chip
    // the learner never touched.
    expect(describeGalleryExclusion(EMPTY_GALLERY_FACETS)).toBe('Nothing matches this filter.');
    expect(describeGalleryExclusion({ ...EMPTY_GALLERY_FACETS, kind: 'reading' })).toMatch(
      /^Nothing matches “[^”+]+”/,
    );
  });

  it('filters on the row game stage and treats a row without a game as no match', () => {
    const stages = { ...marks, gameStages: new Map([['easy', 'playing' as const]]) };
    const playing = { ...EMPTY_GALLERY_FACETS, game: 'playing' as const };
    expect(matchesGalleryItem(easy, playing, stages)).toBe(true);
    expect(matchesGalleryItem(hard, playing, stages)).toBe(false);
    expect(matchesGalleryItem(easy, { ...playing, game: 'cleared' }, stages)).toBe(false);
    expect(libraryActiveFilterCount(playing)).toBe(1);
  });

  it('filters on interview-company evidence', () => {
    const twoSum = item({ id: 'two-sum-sorted', pluginId: 'two-sum-sorted' });
    const google = { ...EMPTY_GALLERY_FACETS, company: 'google' };
    expect(matchesGalleryItem(twoSum, google, marks)).toBe(true);
    expect(matchesGalleryItem(easy, google, marks)).toBe(false);
    expect(galleryFacetsActive({ ...google, kind: 'all' })).toBe(true);
    expect(libraryActiveFilterCount(google)).toBe(1);
  });

  it('hands back the same list when every chip is All', () => {
    const items = [item({ id: 'a' }), item({ id: 'b' })];
    expect(filterGalleryItems(items, { ...EMPTY_GALLERY_FACETS, kind: 'all' })).toBe(items);
  });
});
