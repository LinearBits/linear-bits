/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NotebookQuizChip } from './NotebookQuizChip';
import type { NotebookQuizQuestion } from './notebookLessonContent';

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/marks/useProblemMarksAccount')>();
  return {
    ...actual,
    usePersonalizationAccess: () => ({
      canSave: true,
      needsSignIn: false,
      requireAccount: vi.fn(),
    }),
  };
});

const QUESTIONS: NotebookQuizQuestion[] = [
  {
    prompt: 'Which line starts a runnable program?',
    choices: ['package main — declares an executable package', 'import "fmt" — imports helpers'],
    answerIndex: 0,
    explanation: 'Executables need package main.',
  },
  {
    prompt: 'What does %d render?',
    choices: ['An integer', 'A boolean'],
    answerIndex: 0,
    explanation: '%d formats integers.',
  },
];

describe('NotebookQuizChip', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('forgets a cleared run when the masthead moves on to another lesson', () => {
    const { rerender } = render(
      <NotebookQuizChip lessonId="lesson-a" lessonTitle="Lesson A" quiz={QUESTIONS} />,
    );
    expect(screen.getByText('2 questions')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Quiz/ }));
    fireEvent.click(screen.getByRole('radio', { name: /package main/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    fireEvent.click(screen.getByRole('radio', { name: /An integer/ }));
    fireEvent.click(screen.getByRole('button', { name: 'See your result' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close the quiz' }));
    expect(screen.getByText('no slips')).toBeTruthy();

    rerender(<NotebookQuizChip lessonId="lesson-b" lessonTitle="Lesson B" quiz={QUESTIONS} />);
    expect(screen.queryByText('no slips')).toBeNull();
    expect(screen.getByText('2 questions')).toBeTruthy();
  });
});
