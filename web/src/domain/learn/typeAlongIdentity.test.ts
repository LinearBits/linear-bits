import { describe, expect, it } from 'vitest';
import { RETIRED_TWIN_ALIASES } from '@/lib/content/itemAliases';
import { curatedCourses } from '@/content/courses';
import { curriculumItemIdForTypeAlong } from './typeAlongIdentity';

describe('curriculumItemIdForTypeAlong', () => {
  it('prefers an explicit curriculum item id', () => {
    expect(curriculumItemIdForTypeAlong('lesson-arrays-code', ' arrays-reading ')).toBe(
      'arrays-reading',
    );
  });

  it('maps numbered lesson snippet persistence ids back to the lesson', () => {
    expect(curriculumItemIdForTypeAlong('lesson-binary-search-2')).toBe('binary-search');
  });

  it('maps surface persistence prefixes back to the catalog item', () => {
    expect(curriculumItemIdForTypeAlong('aside-dijkstra')).toBe('dijkstra');
    expect(curriculumItemIdForTypeAlong('copy-two-sum')).toBe('two-sum');
    expect(curriculumItemIdForTypeAlong('mobile-read-two-sum')).toBe('two-sum');
    expect(curriculumItemIdForTypeAlong('overview-union-find')).toBe('union-find');
    expect(curriculumItemIdForTypeAlong('ref-course-schedule')).toBe('course-schedule');
  });

  it('keeps the Algorithm Patterns readings on themselves', () => {
    // pattern-* are real reading ids. Stripping the prefix sent their progress to
    // a same-named problem (dijkstra, trie, ...) or to an id that does not exist.
    expect(curriculumItemIdForTypeAlong('pattern-dijkstra')).toBe('pattern-dijkstra');
    expect(curriculumItemIdForTypeAlong('pattern-two-pointers')).toBe('pattern-two-pointers');
    expect(curriculumItemIdForTypeAlong('lesson-pattern-dijkstra-1')).toBe('pattern-dijkstra');
  });

  it('is idempotent: a canonical id survives being canonicalized again', () => {
    for (const key of [
      'aside-dijkstra',
      'copy-two-sum',
      'lesson-binary-search-2',
      'lesson-pattern-dijkstra-3',
      'pattern-dijkstra',
      'two-sum',
    ]) {
      const once = curriculumItemIdForTypeAlong(key);
      expect(curriculumItemIdForTypeAlong(once)).toBe(once);
    }
  });

  it('preserves ids whose suffix is not unambiguously a snippet number', () => {
    expect(curriculumItemIdForTypeAlong('lesson-two-pointers-read-only')).toBe(
      'lesson-two-pointers-read-only',
    );
    expect(curriculumItemIdForTypeAlong('problem-two-sum')).toBe('problem-two-sum');
  });

  it('never rewrites a real catalog item id', () => {
    // The mapping is only safe while no authored item id looks like a persistence
    // key. This is the tripwire for the next course whose ids collide.
    // A retired same-problem twin (migration 375) is meant to resolve to its
    // primary, so only live ids must come back unchanged.
    const ids = curatedCourses
      .flatMap((course) => course.topics.flatMap((topic) => topic.items.map((item) => item.id)))
      .filter((id) => !Object.hasOwn(RETIRED_TWIN_ALIASES, id));
    expect(ids.length).toBeGreaterThan(100);
    const rewritten = ids.filter((id) => curriculumItemIdForTypeAlong(id) !== id);
    expect(rewritten).toEqual([]);
  });
});
