/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  MAX_TAGS_PER_ITEM,
  addItemTag,
  collectTagCatalog,
  createEmptyProblemTags,
  hydrateProblemTags,
  mergeProblemTags,
  normalizeProblemTag,
  problemTagsSnapshot,
  problemTagsToRows,
  removeItemTag,
  resetProblemTagsForTests,
  setItemTags,
  tagsForItem,
} from './problemTags';

const KEY = STORAGE_KEYS.LEARNER_PROBLEM_TAGS;

afterEach(() => {
  localStorage.clear();
  resetProblemTagsForTests();
});

describe('problemTags', () => {
  it('does not rewrite an item whose tags are already saved', () => {
    setItemTags('two-sum-sorted', ['Tricky', 'revisit']);
    const saved = problemTagsSnapshot();
    setItemTags('two-sum-sorted', ['tricky', 'revisit']);
    addItemTag('two-sum-sorted', 'TRICKY');
    expect(problemTagsSnapshot()).toBe(saved);
    addItemTag('two-sum-sorted', 'graph');
    expect(tagsForItem('two-sum-sorted')).toEqual(['tricky', 'revisit', 'graph']);
  });

  it('persists tags per item and reads them back', () => {
    setItemTags('two-sum-sorted', ['Tricky', 'revisit']);

    expect(tagsForItem('two-sum-sorted')).toEqual(['tricky', 'revisit']);
    expect(JSON.parse(localStorage.getItem(KEY)!).items['two-sum-sorted']).toEqual([
      'tricky',
      'revisit',
    ]);
  });

  it('normalizes tags to a single canonical chip form', () => {
    expect(normalizeProblemTag('  #Two   Pointers  ')).toBe('two pointers');
    expect(normalizeProblemTag('##REVISIT')).toBe('revisit');
    expect(normalizeProblemTag('   ')).toBeNull();
    expect(normalizeProblemTag('x'.repeat(33))).toBeNull();
    expect(normalizeProblemTag('bad\0tag')).toBeNull();
    expect(normalizeProblemTag(42)).toBeNull();
  });

  it('dedupes case-insensitively and caps the per-item list', () => {
    setItemTags('two-sum-sorted', ['Revisit', 'revisit', 'REVISIT']);
    expect(tagsForItem('two-sum-sorted')).toEqual(['revisit']);

    setItemTags(
      'two-sum-sorted',
      Array.from({ length: MAX_TAGS_PER_ITEM + 5 }, (_, i) => `tag-${i}`),
    );
    expect(tagsForItem('two-sum-sorted')).toHaveLength(MAX_TAGS_PER_ITEM);
  });

  it('removes the item entry when its last tag goes away', () => {
    addItemTag('two-sum-sorted', 'tricky');
    removeItemTag('two-sum-sorted', 'Tricky');

    expect(tagsForItem('two-sum-sorted')).toEqual([]);
    expect(Object.keys(problemTagsSnapshot().items)).toEqual([]);
    expect(problemTagsToRows(problemTagsSnapshot())).toEqual([]);
  });

  it('drops junk keys, junk tags, and prototype keys on hydrate', () => {
    const hydrated = hydrateProblemTags({
      items: {
        'two-sum-sorted': ['ok', '', 42, '  '],
        __proto__: ['evil'],
        'no-tags': [],
        'not-a-list': 'tricky',
      },
    });

    expect(Object.keys(hydrated.items)).toEqual(['two-sum-sorted']);
    expect(hydrated.items['two-sum-sorted']).toEqual(['ok']);
    expect(({} as Record<string, unknown>)['0']).toBeUndefined();
    expect(hydrateProblemTags(['nope'])).toEqual(createEmptyProblemTags());
    expect(hydrateProblemTags(null)).toEqual(createEmptyProblemTags());
  });

  it('merges as a per-item union, exactly as guest-import does on the server', () => {
    const local = hydrateProblemTags({ items: { a: ['x', 'y'], b: ['z'] } });
    const remote = hydrateProblemTags({ items: { a: ['y', 'w'], c: ['v'] } });

    const merged = mergeProblemTags(local, remote);

    expect(merged.items.a).toEqual(['x', 'y', 'w']);
    expect(merged.items.b).toEqual(['z']);
    expect(merged.items.c).toEqual(['v']);
  });

  it('builds the tag catalog most-used-first, then alphabetically', () => {
    setItemTags('a', ['revisit', 'tricky']);
    setItemTags('b', ['revisit', 'graph']);
    setItemTags('c', ['revisit', 'graph']);

    expect(collectTagCatalog(problemTagsSnapshot())).toEqual([
      { tag: 'revisit', count: 3 },
      { tag: 'graph', count: 2 },
      { tag: 'tricky', count: 1 },
    ]);
  });

  it('survives a corrupt payload', () => {
    localStorage.setItem(KEY, '"not-an-object"');
    resetProblemTagsForTests();
    expect(problemTagsSnapshot()).toEqual(createEmptyProblemTags());
  });
});

describe('problemTags legacy aliases', () => {
  it('unions the tags of a legacy alias and its curated twin', () => {
    const hydrated = hydrateProblemTags({
      items: { 'imp-26-subsets': ['tricky'], subsets: ['revisit', 'tricky'] },
    });
    expect(hydrated.items).toEqual({ subsets: ['tricky', 'revisit'] });
  });
});
