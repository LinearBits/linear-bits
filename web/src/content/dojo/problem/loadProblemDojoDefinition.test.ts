import { describe, expect, it } from 'vitest';
import { staticCatalog } from '@/content/staticCatalog';
import type { Item } from '@/content/types';
import { PROBLEM_DOJO_LEVEL_KINDS } from './problemDojoTypes';
import { loadProblemDojoDefinition } from './loadProblemDojoDefinition';

describe('loadProblemDojoDefinition', () => {
  it('loads one exact five-level definition from its canonical catalog item', async () => {
    const definition = await loadProblemDojoDefinition('binary-search');

    expect(definition?.descriptor).toMatchObject({
      gameId: 'problem:binary-search',
      pluginId: 'binary-search',
      title: 'Binary Search',
    });
    expect(definition?.descriptor.concept).toBeTruthy();
    expect(definition?.descriptor.timeComplexity).toBe('O(log n)');
    expect(definition?.descriptor.spaceComplexity).toBe('O(1)');
    expect(definition?.levels.map((level) => level.id)).toEqual([
      'problem:binary-search:recognize',
      'problem:binary-search:invariant',
      'problem:binary-search:move',
      'problem:binary-search:guardrail',
      'problem:binary-search:proof',
    ]);
  });

  it('does not create a definition without a canonical plugin id', async () => {
    await expect(loadProblemDojoDefinition('')).resolves.toBeUndefined();
  });

  it('fails closed when an API problem has no authored training seed', async () => {
    await expect(loadProblemDojoDefinition('local-unseeded-problem')).resolves.toBeUndefined();
  });

  it('loads one exact production definition for every canonical catalog problem', async () => {
    const problems = staticCatalog.items.filter(
      (candidate): candidate is Item & { pluginId: string } =>
        candidate.kind === 'problem' && Boolean(candidate.pluginId?.trim()),
    );
    const definitions = await Promise.all(
      problems.map((problem) => loadProblemDojoDefinition(problem.pluginId)),
    );

    expect(definitions).toHaveLength(problems.length);
    expect(definitions.every(Boolean)).toBe(true);
    expect(new Set(definitions.map((definition) => definition?.descriptor.gameId)).size).toBe(
      problems.length,
    );

    for (let index = 0; index < problems.length; index += 1) {
      const problem = problems[index]!;
      const definition = definitions[index]!;
      const pluginId = problem.pluginId.trim().toLowerCase();
      expect(definition?.descriptor.pluginId, problem.id).toBe(pluginId);
      expect(definition?.descriptor.gameId, problem.id).toBe(`problem:${pluginId}`);
      expect(
        definition?.levels.map((level) => level.kind),
        problem.id,
      ).toEqual(PROBLEM_DOJO_LEVEL_KINDS);
      expect(
        definition?.levels.map((level) => level.id),
        problem.id,
      ).toEqual(PROBLEM_DOJO_LEVEL_KINDS.map((kind) => `problem:${pluginId}:${kind}`));
    }
  });
});
