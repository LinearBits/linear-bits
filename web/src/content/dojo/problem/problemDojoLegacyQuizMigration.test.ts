import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GENERATED_PROBLEM_BRIEFS } from '@/content/_generated/problemBriefs';
import { reviewedProblemDojoEdgeSignals } from '../../../../scripts/lib/problemDojoLegacyQuizMigration.mts';
import { buildProblemDojoDefinition } from './buildProblemDojoDefinition';
import { authoringProblemDojoSeed } from './problemDojoAuthoring.testSupport';

const reviewedEdges = reviewedProblemDojoEdgeSignals(GENERATED_PROBLEM_BRIEFS);

function authoringDefinition(pluginId: string) {
  const seed = authoringProblemDojoSeed(pluginId);
  return seed ? buildProblemDojoDefinition(seed, seed.brief) : undefined;
}

describe('Problem Dojo reviewed edge insights', () => {
  it('preserves 106 reviewed, non-placeholder insights from current briefs', () => {
    expect(Object.keys(reviewedEdges)).toHaveLength(106);
    expect(reviewedEdges['prep-streams-io-check-palindrome-in-stream']).toBeUndefined();
    for (const signal of Object.values(reviewedEdges)) {
      expect(signal.answer).not.toMatch(/^(?:read the setup|see\b.*\bpattern\.?$)/i);
      expect(signal.explanation).not.toMatch(/^(?:read the setup|see\b.*\bpattern\.?$)/i);
    }
  });

  it('keeps corrected task-scheduler, snapshot, and SOR Tracker insights', () => {
    for (const pluginId of [
      'prep-arrays-task-scheduler',
      'prep-design-version-control-snapshot',
      'prep-design-sequentially-ordinal-rank-tracker',
    ]) {
      expect(reviewedEdges[pluginId]).toMatchObject({
        answer: GENERATED_PROBLEM_BRIEFS[pluginId]?.statements[1],
        explanation: GENERATED_PROBLEM_BRIEFS[pluginId]?.statements[1],
        source: 'brief-insight',
      });
    }
  });

  it('materializes every useful edge in the stable invariant Recall gate', () => {
    const definitions = Object.keys(reviewedEdges).map(authoringDefinition);
    for (const definition of definitions) {
      expect(definition).toBeDefined();
      const signal = reviewedEdges[definition!.descriptor.pluginId]!;
      const invariant = definition!.levels.find((level) => level.kind === 'invariant')!;
      const answer = invariant.options.find((option) => option.id === invariant.answerId)!;
      expect(invariant.id).toBe(`problem:${definition!.descriptor.pluginId}:invariant`);
      expect(answer.label).toBe(signal.answer);
      expect(invariant.explanation).toContain(signal.explanation);
    }
  }, 30_000);

  it('grades the two stale-tag problems with their authoritative algorithms', () => {
    const missingNumber = authoringDefinition('imp-52-missing-number');
    const palindromeStream = authoringDefinition('prep-streams-io-check-palindrome-in-stream');
    const answerFor = (
      definition: NonNullable<typeof missingNumber>,
      kind: 'invariant' | 'guardrail' | 'proof',
    ) => {
      const level = definition.levels.find((candidate) => candidate.kind === kind)!;
      return level.options.find((option) => option.id === level.answerId)!.label;
    };

    expect(missingNumber?.descriptor).toMatchObject({
      concept: 'Gauss sum difference',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1)',
    });
    expect(answerFor(missingNumber!, 'invariant')).toContain('remainder equals the sum');
    expect(answerFor(missingNumber!, 'guardrail')).toContain('n * (n + 1) / 2');
    expect(answerFor(missingNumber!, 'proof')).toContain('Complexity: O(n) time and O(1) space');
    expect(JSON.stringify(missingNumber)).not.toMatch(/midpoint|active ordered interval/);

    expect(palindromeStream?.descriptor).toMatchObject({
      concept: 'Buffered mirror compare',
      timeComplexity: 'O(n) total',
      spaceComplexity: 'O(n)',
    });
    expect(answerFor(palindromeStream!, 'invariant')).toContain('mirror partner is still unknown');
    expect(answerFor(palindromeStream!, 'guardrail')).toContain('inner e and o do not');
    expect(answerFor(palindromeStream!, 'proof')).toContain(
      'Complexity: O(n) total time and O(n) space',
    );
    expect(JSON.stringify(palindromeStream)).not.toMatch(/eviction|version|capacity contract/);
  });

  it('keeps migration tooling and redundant legacy quiz templates out of runtime shards', () => {
    const generatedRoot = fileURLToPath(new URL('./_generated/', import.meta.url));
    const shardSources = readdirSync(generatedRoot)
      .filter((file) => /^problemDojoSeedShard\d{2}\.ts$/.test(file))
      .map((file) => readFileSync(`${generatedRoot}/${file}`, 'utf8'))
      .join('\n');
    expect(shardSources).not.toMatch(/problemDojoLegacyQuizMigration|practiceQuiz|promptCode/);
    expect(shardSources).not.toMatch(
      /fits this problem|different approach|core recall line|standard bounds here|common failure mode|keep this invariant|keep this edge case/,
    );

    const runtimeSources = [
      './loadProblemDojoDefinition.ts',
      './buildProblemDojoDefinition.ts',
      './problemDojoTraining.ts',
    ]
      .map((file) => readFileSync(new URL(file, import.meta.url), 'utf8'))
      .join('\n');
    expect(runtimeSources).not.toMatch(/problemDojoLegacyQuizMigration|animations\/.*quiz/);
  });
});
