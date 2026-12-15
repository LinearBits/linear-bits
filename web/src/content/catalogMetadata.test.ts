import { describe, expect, it } from 'vitest';
import { getPluginMeta } from '../core/pluginMetaLookup';
import { buildCatalog } from './catalog';
import { curatedCourses } from './courses';
import { allPatternQuests } from './patternQuests';
import { staticCatalog } from './staticCatalog';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';

describe('catalog runtime metadata', () => {
  it('assigns every problem a positive duration', () => {
    const problems = staticCatalog.items.filter((item) => item.kind === 'problem');

    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem.estimatedMinutes).toBeGreaterThan(0);
    }
  });

  it('gives every reference problem a named algorithmic approach', () => {
    const references = authoringCatalog.items.filter(
      (item) => item.kind === 'problem' && item.curriculumRole === 'reference',
    );

    expect(references.length).toBeGreaterThan(300);
    for (const problem of references) {
      expect(problem.learningObjectives.join(' '), problem.id).not.toContain(
        'the core algorithmic pattern',
      );
    }
  });

  it('derives fallback duration and objectives while preserving explicit metadata', () => {
    const plugin = getPluginMeta('binary-search')!;
    const catalog = buildCatalog(
      [
        {
          id: 'prep-metadata-test',
          title: 'Metadata test',
          topics: [
            {
              id: 'metadata-test-topic',
              title: 'Metadata test topic',
              items: [
                { id: 'derived', kind: 'problem', pluginId: plugin.id },
                {
                  id: 'explicit',
                  kind: 'problem',
                  pluginId: plugin.id,
                  estimatedMinutes: 7,
                  learningObjectives: ['Keep the authored outcome.'],
                },
              ],
            },
          ],
        },
      ],
      [],
      // Enrichment is injected, not implicit — the boot path builds without it
      // (snapshot bakes these fields); this test covers the resolver path.
      { getPluginMeta },
    );
    const derived = catalog.getItem('derived')!;
    const explicit = catalog.getItem('explicit')!;

    expect(derived.estimatedMinutes).toBe(15);
    expect(derived.learningObjectives).toHaveLength(3);
    expect(derived.learningObjectives[0]).toContain('binary search');
    expect(derived.learningObjectives[1]).toContain('array input');
    expect(derived.learningObjectives[2]).toContain(plugin.timeComplexity);
    expect(derived.learningObjectives[2]).toContain(plugin.spaceComplexity);
    expect(explicit.estimatedMinutes).toBe(7);
    expect(explicit.learningObjectives).toEqual(['Keep the authored outcome.']);
  });

  it('attaches explicit recognition, discrimination, and justification outcomes to every quest', () => {
    for (const quest of allPatternQuests()) {
      const item = authoringCatalog.getItem(quest.id);
      expect(item).toBeDefined();
      expect(item?.learningObjectives).toHaveLength(3);
      expect(item?.learningObjectives[0]).toContain('Recognize');
      expect(item?.learningObjectives[1]).toContain('Distinguish');
      expect(item?.learningObjectives[2]).toContain('Justify');
    }
  });

  it('gates every optional Pattern Quest on the terminal required course item', () => {
    for (const quest of allPatternQuests()) {
      const course = authoringCatalog.courses.find((candidate) => candidate.id === quest.courseId);
      const terminalRequired = course?.topics
        .flatMap((topic) => topic.items)
        .filter((item) => item.requiredForCompletion && item.curriculumRole !== 'reference')
        .at(-1);
      const item = authoringCatalog.getItem(quest.id);

      expect(terminalRequired, quest.id).toBeDefined();
      expect(item?.requiredForCompletion, quest.id).toBe(false);
      expect(item?.prereqs, quest.id).toEqual([terminalRequired?.id]);
    }
  });

  it('keeps later required readings reachable through their authored topic progression', () => {
    const catalog = buildCatalog(curatedCourses);

    for (const topic of catalog.topics) {
      const required = topic.items.filter(
        (item) => item.requiredForCompletion && item.curriculumRole !== 'reference',
      );
      required.forEach((item, index) => {
        if (index === 0 || item.kind !== 'reading') return;
        const priorIds = new Set(required.slice(0, index).map((prior) => prior.id));
        expect(
          item.prereqs.some((prerequisiteId) => priorIds.has(prerequisiteId)),
          item.id,
        ).toBe(true);
      });
    }
  });

  it('binds recursive binary search once as an optional post-iterative variant', () => {
    const catalog = buildCatalog(curatedCourses);
    const recursive = catalog.items.filter((item) => item.pluginId === 'binary-search-recursive');

    expect(recursive).toHaveLength(1);
    expect(recursive[0]).toMatchObject({
      id: 'binary-search-recursive',
      curriculumRole: 'reference',
      requiredForCompletion: false,
      prereqs: ['binary-search'],
    });
  });
});
