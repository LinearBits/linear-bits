import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from './_generated/problemDojoPluginIds';
import { buildProblemDojoDefinition } from './buildProblemDojoDefinition';
import { authoringProblemDojoSeed } from './problemDojoAuthoring.testSupport';
import { problemDojoSeedShardIndex } from './problemDojoSeedHash';

describe('authored Recall Dojo seeds', () => {
  it('give every authored problem a rich seed and a five-level definition', () => {
    const families = new Set<string>();
    expect(AUTHORED_PROBLEM_DOJO_PLUGIN_IDS).toHaveLength(391);
    for (const pluginId of AUTHORED_PROBLEM_DOJO_PLUGIN_IDS) {
      const seed = authoringProblemDojoSeed(pluginId);
      const definition = seed ? buildProblemDojoDefinition(seed, seed.brief) : undefined;
      expect(seed?.id, pluginId).toBe(pluginId);
      expect(seed?.training.statement, pluginId).toBeTruthy();
      expect(seed?.training.scenario, pluginId).toContain(seed?.title ?? pluginId);
      expect(seed?.training.scenario, pluginId).toContain('visible case:');
      expect(seed?.training.family, pluginId).toBeTruthy();
      if (seed?.training.family) families.add(seed.training.family);
      expect(seed?.training.invariant, pluginId).not.toBe(seed?.training.statement);
      expect(seed?.training.nextMove, pluginId).toBeTruthy();
      expect(seed?.training.guardrail, pluginId).toBeTruthy();
      expect(seed?.training.proof, pluginId).toContain(seed?.training.complexity.time ?? '');
      expect(seed?.training.complexity.time, pluginId).not.toContain('input-dependent');
      expect(seed?.training.complexity.space, pluginId).not.toContain('input-dependent');
      expect(Object.keys(seed?.training.gates ?? {}), pluginId).toEqual([
        'recognize',
        'invariant',
        'move',
        'guardrail',
        'proof',
      ]);
      for (const gate of Object.values(seed?.training.gates ?? {})) {
        expect(gate.distractors, pluginId).toHaveLength(3);
        expect(new Set(gate.distractors).size, pluginId).toBe(3);
      }
      expect(definition?.descriptor.gameId, pluginId).toBe(`problem:${pluginId}`);
      expect(definition?.levels, pluginId).toHaveLength(5);
    }
    expect(families.size).toBeGreaterThan(20);
    expect(families.has('state-machine')).toBe(false);
  });

  it('preserves authored binary-search complexity and brief recipe', () => {
    const recipe =
      'compare mid; a smaller mid sets lo = mid + 1; a larger mid sets hi = mid - 1; lo > hi returns -1';
    const seed = authoringProblemDojoSeed('binary-search');
    const definition = seed ? buildProblemDojoDefinition(seed, seed.brief) : undefined;
    const move = definition?.levels.find((level) => level.kind === 'move');
    const moveAnswer = move?.options.find((option) => option.id === move.answerId);
    const guardrail = definition?.levels.find((level) => level.kind === 'guardrail');
    const firstCaseSignal =
      'On [1, 3, 5, 7, 9] the window [0, 4] has mid 2, and values[2] is the target 5.';

    expect(problemDojoSeedShardIndex('binary-search')).toBe(27);
    expect(seed?.timeComplexity).toBe('O(log n)');
    expect(seed?.spaceComplexity).toBe('O(1)');
    expect(seed?.brief?.recipe).toBe(recipe);
    expect(seed?.brief?.caseNotes?.[0]).toBe(firstCaseSignal);
    expect(definition?.descriptor).toMatchObject({
      timeComplexity: 'O(log n)',
      spaceComplexity: 'O(1)',
      concept: 'Iterative binary search',
    });
    expect(moveAnswer?.label).toBe('Set lo = 5. 8 is smaller, so drop the left half.');
    expect(move?.explanation).toContain('lo becomes mid + 1');
    expect(guardrail?.explanation).toContain('hi becomes mid - 1');
    expect(
      guardrail?.options.some((option) =>
        option.label.includes('Set hi = mid - 1. 30 is larger, so drop the right half.'),
      ),
    ).toBe(true);
    expect(guardrail?.explanation).not.toContain(firstCaseSignal);
  });

  it('keeps the seed shards free of runner payloads and lazily loaded', () => {
    const generatedRoot = fileURLToPath(new URL('./_generated/', import.meta.url));
    const shardFiles = readdirSync(generatedRoot).filter((file) =>
      /^problemDojoSeedShard\d{2}\.ts$/.test(file),
    );
    expect(shardFiles).toHaveLength(32);
    for (const shardFile of shardFiles) {
      expect(readFileSync(`${generatedRoot}/${shardFile}`, 'utf8'), shardFile).not.toMatch(
        /runnerCases|"input"|"output"|"equation"|"comparator"|"expected"|"inputId"|hiddenCases/,
      );
    }
    const loader = readFileSync(new URL('./loadProblemDojoDefinition.ts', import.meta.url), 'utf8');
    expect(loader).not.toMatch(/problemDojoCatalog|eager:\s*true/);
  });
});
