import { describe, expect, it } from 'vitest';
import { quizCorrectnessIssues } from './quizCorrectness';
import type { QuizQuestion } from '@/core/types';

function q(overrides: Partial<QuizQuestion> & Pick<QuizQuestion, 'choices'>): QuizQuestion {
  return { id: 't', prompt: 'p?', explain: 'Because the hash map fits.', ...overrides };
}

describe('quizCorrectnessIssues', () => {
  it('accepts a well-formed question', () => {
    expect(
      quizCorrectnessIssues(
        q({
          choices: [
            { label: 'Hash map — fits this problem', correct: true },
            { label: 'Brute force — different approach' },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('flags missing correct choice', () => {
    expect(
      quizCorrectnessIssues(
        q({
          choices: [{ label: 'Only one — no correct flag' }, { label: 'Also none — different' }],
        }),
      ),
    ).toContain('expected 1 correct choice, got 0');
  });

  it('allows multiple correct when multiSelect', () => {
    expect(
      quizCorrectnessIssues(
        q({
          multiSelect: true,
          choices: [
            { label: 'A — first correct', correct: true },
            { label: 'B — also correct', correct: true },
            { label: 'C — distractor' },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('flags duplicate labels', () => {
    expect(
      quizCorrectnessIssues(
        q({
          choices: [
            { label: 'Same label — detail A', correct: true },
            { label: 'Same label — detail A' },
          ],
        }),
      ),
    ).toContain('duplicate choice labels');
  });

  it('accepts fill-blank with exactly one correct answer string', () => {
    expect(
      quizCorrectnessIssues(
        q({
          kind: 'fill-blank',
          choices: [{ label: 'O(n)', correct: true }],
        }),
      ),
    ).toEqual([]);
  });

  it('flags fill-blank without a single correct answer', () => {
    expect(
      quizCorrectnessIssues(
        q({
          kind: 'fill-blank',
          choices: [
            { label: 'O(n)', correct: true },
            { label: 'O(1)', correct: true },
          ],
        }),
      ),
    ).toContain('fill-blank expected exactly 1 correct answer string, got 2');
  });
});
