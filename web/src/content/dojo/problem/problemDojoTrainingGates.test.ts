import { describe, expect, it } from 'vitest';
import { buildProblemDojoTrainingModel } from './problemDojoTraining';

/**
 * A recall gate's explanation is what the learner reads AFTER answering. Three
 * of the five gates set `explanation` to the same string as `correct`, so a
 * miss was answered by restating the answer — no reason, no repair.
 */
const source = {
  id: 'binary-search',
  title: 'Binary Search',
  tags: ['array', 'binary-search'],
  summary: 'Find the index of a target in a sorted array.',
  pattern: 'Binary search',
  timeComplexity: 'O(log n)',
  spaceComplexity: 'O(1)',
};

describe('problem dojo recall gates', () => {
  const model = buildProblemDojoTrainingModel(source);

  it('never answers a miss by repeating the correct answer verbatim', () => {
    for (const [kind, gate] of Object.entries(model.gates)) {
      expect(gate.explanation.trim(), `${kind} gate explains nothing`).not.toBe(
        gate.correct.trim(),
      );
      expect(
        gate.explanation.trim().length,
        `${kind} gate has an empty explanation`,
      ).toBeGreaterThan(0);
    }
  });

  it('collapses whitespace in the source title before it reaches any gate', () => {
    const text = JSON.stringify(
      buildProblemDojoTrainingModel({ ...source, title: '  Binary \n  Search ' }),
    );
    expect(text).toContain('Binary Search');
    expect(text).not.toContain('Binary \\n');
    expect(text).not.toContain('  Search');
  });

  it('keeps a long visible case as a complete sentence', () => {
    const observation =
      'After processing every earlier request, the final request still belongs to the same server because its release time exactly matches the arrival boundary';
    const longCase = buildProblemDojoTrainingModel(source, { caseNotes: [observation] });

    expect(longCase.scenario).toBe(`Binary Search visible case: ${observation}.`);
    expect(longCase.gates.recognize.prompt).toContain(`${observation}. Which pattern fits?`);
    expect(JSON.stringify(longCase)).not.toContain('…');
  });
});
