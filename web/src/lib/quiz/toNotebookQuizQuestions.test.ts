import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from '@/core/types';
import { toNotebookQuizQuestions } from './toNotebookQuizQuestions';

const mcq: QuizQuestion = {
  id: 'q1',
  prompt: 'Which line starts a Go program?',
  explain: 'package main marks the entry package.',
  choices: [
    { label: 'import "fmt"' },
    { label: 'package main', correct: true },
    { label: 'func helper()' },
    { label: '// main' },
  ],
};

describe('toNotebookQuizQuestions', () => {
  it('maps a single-answer MCQ', () => {
    expect(toNotebookQuizQuestions([mcq])).toEqual([
      {
        prompt: 'Which line starts a Go program?',
        choices: ['import "fmt"', 'package main', 'func helper()', '// main'],
        answerIndex: 1,
        explanation: 'package main marks the entry package.',
      },
    ]);
  });

  it('folds promptCode into the prompt', () => {
    const withCode: QuizQuestion = {
      ...mcq,
      prompt: 'What does this do?',
      promptCode: 'left++',
    };
    expect(toNotebookQuizQuestions([withCode])[0]?.prompt).toBe('What does this do?\n\nleft++');
  });

  it('uses choice.code when label is blank', () => {
    const coded: QuizQuestion = {
      id: 'q2',
      prompt: 'Pick the call',
      explain: 'fmt.Println',
      choices: [
        { label: '', code: 'fmt.Println("hi")', correct: true },
        { label: '', code: 'fmt.Print' },
      ],
    };
    expect(toNotebookQuizQuestions([coded])).toEqual([
      {
        prompt: 'Pick the call',
        choices: ['fmt.Println("hi")', 'fmt.Print'],
        answerIndex: 0,
        explanation: 'fmt.Println',
      },
    ]);
  });

  it('skips multi-select and fill-blank', () => {
    const multi: QuizQuestion = {
      ...mcq,
      id: 'multi',
      multiSelect: true,
      choices: [{ label: 'A', correct: true }, { label: 'B', correct: true }, { label: 'C' }],
    };
    const fill: QuizQuestion = {
      id: 'fill',
      kind: 'fill-blank',
      prompt: 'Type the keyword',
      explain: 'main',
      choices: [{ label: 'main', correct: true }],
    };
    expect(toNotebookQuizQuestions([multi, fill, mcq])).toHaveLength(1);
  });

  it('skips questions with no correct choice', () => {
    const broken: QuizQuestion = {
      ...mcq,
      choices: [{ label: 'A' }, { label: 'B' }],
    };
    expect(toNotebookQuizQuestions([broken])).toEqual([]);
  });

  it('skips a true/false question that never marks an answer', () => {
    const blank: QuizQuestion = {
      ...mcq,
      kind: 'true-false',
      choices: [],
    };
    expect(toNotebookQuizQuestions([blank])).toEqual([]);
  });

  it('returns empty for null/empty input', () => {
    expect(toNotebookQuizQuestions(null)).toEqual([]);
    expect(toNotebookQuizQuestions([])).toEqual([]);
  });
});
