import { describe, expect, it } from 'vitest';
import { isCodeFirstQuiz, isConceptualQuiz, resolveStudioQuiz } from './resolveStudioQuiz';
import type { QuizQuestion } from '@/core/types';

const conceptual: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'Which approach?',
    explain: 'Hash map',
    choices: [
      { label: 'Hash map — fits this problem', correct: true },
      { label: 'Binary search — different approach' },
    ],
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Core move?',
    explain: 'Use a map',
    choices: [
      { label: 'Store complements — core recall line', correct: true },
      { label: 'Brute force every pair — not the core move' },
    ],
  },
];

const codeFirst: QuizQuestion[] = [
  {
    id: 'core-read',
    prompt: 'What does this do?',
    promptCode: 'left++',
    language: 'go',
    explain: 'Advances left',
    choices: [
      { label: 'Advance left — need larger sum', correct: true },
      { label: 'Retreat right — sum too big' },
    ],
  },
];

describe('resolveStudioQuiz', () => {
  it('detects code-first vs conceptual quizzes', () => {
    expect(isCodeFirstQuiz(conceptual)).toBe(false);
    expect(isConceptualQuiz(conceptual)).toBe(true);
    expect(isCodeFirstQuiz(codeFirst)).toBe(true);
    expect(isConceptualQuiz(codeFirst)).toBe(false);
    expect(
      isCodeFirstQuiz([
        {
          ...conceptual[0]!,
          choices: [
            { label: 'A — detail here', correct: true, code: 'x++' },
            { label: 'B — other detail' },
          ],
        },
      ]),
    ).toBe(true);
  });

  it('prefers conceptual plugin over code-first DB', () => {
    expect(resolveStudioQuiz(codeFirst, conceptual)).toBe(conceptual);
  });

  it('prefers conceptual DB over code-first plugin', () => {
    expect(resolveStudioQuiz(conceptual, codeFirst)).toBe(conceptual);
  });

  it('falls back to code-first when that is all that exists', () => {
    expect(resolveStudioQuiz(codeFirst, null)).toBe(codeFirst);
    expect(resolveStudioQuiz(null, codeFirst)).toBe(codeFirst);
  });

  it('falls back to conceptual DB when plugin is empty', () => {
    expect(resolveStudioQuiz(conceptual, null)).toBe(conceptual);
  });

  it('returns null when both empty', () => {
    expect(resolveStudioQuiz([], null)).toBeNull();
  });
});
