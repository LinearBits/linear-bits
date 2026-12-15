import { describe, expect, it } from 'vitest';
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';

describe('catalog.adjacent', () => {
  it('returns prev/next among drillable problems only', () => {
    const problems = catalog.items.filter((it) => it.pluginId);
    expect(problems.length).toBeGreaterThan(2);

    const first = problems[0]!;
    const second = problems[1]!;
    const last = problems[problems.length - 1]!;

    expect(catalog.adjacent(first.id).prev).toBeUndefined();
    expect(catalog.adjacent(first.id).next?.id).toBe(second.id);
    expect(catalog.adjacent(first.id).index).toBe(1);
    expect(catalog.adjacent(first.id).total).toBe(problems.length);

    expect(catalog.adjacent(second.id).prev?.id).toBe(first.id);
    expect(catalog.adjacent(second.id).next?.id).toBe(problems[2]!.id);
    expect(catalog.adjacent(second.id).index).toBe(2);

    expect(catalog.adjacent(last.id).next).toBeUndefined();
    expect(catalog.adjacent(last.id).prev?.id).toBe(problems[problems.length - 2]!.id);
    expect(catalog.adjacent(last.id).index).toBe(problems.length);
  });

  it('returns empty neighbors for unknown ids', () => {
    const problems = catalog.items.filter((it) => it.pluginId);
    expect(catalog.adjacent('not-a-real-item')).toEqual({ total: problems.length });
  });

  it('keeps promoted reference ids compatible with saved plans and progress', () => {
    expect(catalog.getItem('prep-intervals-merge-intervals')?.id).toBe('merge-intervals-core');
    expect(catalog.getItem('prep-design-lru-cache')?.id).toBe('lru-cache-core');
  });

  it('keeps the curriculum journey cross-kind and separate from the problem pager', () => {
    const lessonIndex = catalog.requiredItems.findIndex(
      (item, index) =>
        item.kind === 'reading' && catalog.requiredItems[index + 1]?.kind === 'problem',
    );
    expect(lessonIndex).toBeGreaterThanOrEqual(0);
    const lesson = catalog.requiredItems[lessonIndex]!;
    const problem = catalog.requiredItems[lessonIndex + 1]!;

    expect(catalog.curriculumAdjacent(lesson.id).next?.id).toBe(problem.id);
    expect(catalog.curriculumAdjacent(problem.id).prev?.id).toBe(lesson.id);
    expect(catalog.adjacent(lesson.id).index).toBeUndefined();
  });

  it('excludes optional references from curriculum adjacency and completion totals', () => {
    const reference = catalog.items.find((item) => item.curriculumRole === 'reference');
    expect(reference).toBeDefined();
    expect(reference?.requiredForCompletion).toBe(false);
    expect(catalog.curriculumAdjacent(reference!.id)).toEqual({
      total: catalog.requiredItems.length,
    });
    expect(catalog.requiredItems).not.toContain(reference);
  });

  it('hydrates curriculum metadata for every item', () => {
    expect(catalog.items.length).toBeGreaterThan(0);
    for (const item of catalog.items) {
      expect(['core', 'practice', 'reference', 'assessment']).toContain(item.curriculumRole);
      expect(typeof item.requiredForCompletion).toBe('boolean');
      expect(item.skillIds.length).toBeGreaterThan(0);
      expect(item.learningObjectives.length).toBeGreaterThan(0);
      expect(item.contentVersion).not.toBe('');
    }
  });
});
