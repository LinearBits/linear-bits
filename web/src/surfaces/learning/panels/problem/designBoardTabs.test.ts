import { describe, expect, it } from 'vitest';
import { staticCatalog } from '@/content';
import { getPatternLesson } from '@/content/patternLessons';
import { patternsForTags } from '@/content/patterns';
import { designBoardTabs, isDesignProblem } from './designBoardTabs';

describe('design board routing', () => {
  it('gives design problems Steps and nothing else before Pattern', () => {
    const problems = staticCatalog.items.filter(
      (item) => item.kind === 'problem' && Boolean(item.pluginId),
    );
    const designProblems = problems.filter(isDesignProblem);
    const nonDesignProblems = problems.filter((item) => !isDesignProblem(item));

    expect(problems).toHaveLength(24);
    expect(designProblems.length + nonDesignProblems.length).toBe(24);

    for (const item of nonDesignProblems) {
      const tabs = designBoardTabs(item).filter((tab) => tab.id !== 'pattern');
      expect(
        tabs.map((tab) => tab.id),
        item.id,
      ).toEqual([]);
    }
    for (const item of designProblems) {
      const tabs = designBoardTabs(item).filter((tab) => tab.id !== 'pattern');
      expect(
        tabs.map((tab) => tab.id),
        item.id,
      ).toEqual(['steps']);
    }
  });

  it('recognizes semantic design grouping and legacy design plugin ids', () => {
    expect(isDesignProblem({ id: 'custom-design', courseId: 'design' })).toBe(true);
    expect(
      isDesignProblem({
        id: 'legacy-alias',
        pluginId: 'prep-design-design-parking-system',
        courseId: 'arrays',
      }),
    ).toBe(true);
    expect(isDesignProblem({ id: 'prep-arrays-two-sum', courseId: 'arrays' })).toBe(false);
  });

  it('adds a Pattern tab when the leading card has a playbook, never Concept', () => {
    const withPattern = staticCatalog.items.find(
      (item) =>
        item.kind === 'problem' && getPatternLesson(patternsForTags(item.tags)[0]?.id ?? ''),
    );
    expect(withPattern).toBeDefined();
    if (!withPattern) return;

    const tabs = designBoardTabs(withPattern);
    expect(tabs.map((tab) => tab.id)).toContain('pattern');
    expect(tabs.map((tab) => tab.id)).not.toContain('concept');

    const bareTabs = designBoardTabs({ ...withPattern, tags: [] });
    expect(bareTabs.map((tab) => tab.id)).not.toContain('pattern');
    expect(bareTabs.map((tab) => tab.id)).not.toContain('concept');
  });

  // Every problem resolves to a pattern card now, but only the technique cards ship
  // a lesson package — the board must not route the rest into "lesson not found".
  it('never offers a Pattern tab whose lesson does not exist', () => {
    const problems = staticCatalog.items.filter(
      (item) => item.kind === 'problem' && Boolean(item.pluginId),
    );
    for (const item of problems) {
      const tabs = designBoardTabs(item);
      if (!tabs.some((tab) => tab.id === 'pattern')) continue;
      expect(getPatternLesson(patternsForTags(item.tags)[0]!.id), item.id).toBeTruthy();
    }
  });
});
