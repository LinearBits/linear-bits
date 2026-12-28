/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NotebookQuiz } from './NotebookQuiz';
import { NotebookQuizDialog } from './NotebookQuizDialog';
import { readNotebookQuizRecord } from './notebookQuizModel';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { NotebookQuizQuestion } from './notebookLessonContent';

const personalization = vi.hoisted(() => ({ canSave: true }));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/marks/useProblemMarksAccount')>();
  return {
    ...actual,
    usePersonalizationAccess: () => ({
      canSave: personalization.canSave,
      needsSignIn: true,
      requireAccount: vi.fn(),
    }),
  };
});

const QUESTIONS: NotebookQuizQuestion[] = [
  {
    prompt: 'Which line starts a runnable program?',
    choices: [
      'package main — declares an executable package',
      'import "fmt" — imports formatting helpers',
    ],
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

function answerFirst(correct: boolean) {
  fireEvent.click(screen.getByRole('radio', { name: correct ? /package main/ : /import/ }));
}

function answerSecond(correct: boolean) {
  fireEvent.click(screen.getByRole('radio', { name: correct ? /An integer/ : /A boolean/ }));
}

/** Answer both questions correctly and open the report card. */
function clearBothQuestions() {
  answerFirst(true);
  fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
  answerSecond(true);
  fireEvent.click(screen.getByRole('button', { name: 'See your result' }));
}

describe('NotebookQuiz', () => {
  beforeEach(() => {
    localStorage.clear();
    personalization.canSave = true;
  });

  it('closes its lesson dialog without passing the portal click to its host', () => {
    const hostClick = vi.fn();
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <div onClick={hostClick}>
          <NotebookQuizDialog
            open={open}
            onClose={() => setOpen(false)}
            questions={QUESTIONS}
            lessonId="lesson-dialog"
          />
        </div>
      );
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Close the quiz' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hostClick).not.toHaveBeenCalled();
  });

  it('finishes without changing the stored score when saving is unavailable', () => {
    localStorage.setItem(
      STORAGE_KEYS.NOTEBOOK_QUIZ('lesson-free'),
      JSON.stringify({ total: 2, bestSlips: 0, lastSlips: 0, runs: 1 }),
    );
    personalization.canSave = false;
    render(<NotebookQuiz questions={QUESTIONS} lessonId="lesson-free" />);
    clearBothQuestions();
    expect(screen.getByText(/This result lasts for this visit/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sign in free to save it/ })).toBeTruthy();
    expect(readNotebookQuizRecord('lesson-free')?.runs).toBe(1);
  });

  it('shows one question at a time behind a progress rail', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    expect(container.querySelectorAll('.nb-quiz-rail__step')).toHaveLength(2);
    expect(container.querySelectorAll('.nb-quiz-item')).toHaveLength(1);
    expect(screen.getByText('Question 1 of 2')).toBeTruthy();
    expect(screen.queryByText('What does %d render?')).toBeNull();
    // The second step is not reachable until the first is answered.
    expect(
      (container.querySelectorAll('.nb-quiz-rail__step')[1] as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('lets Enter activate a focused Back button without submitting the result', () => {
    render(<NotebookQuiz questions={QUESTIONS} />);
    answerFirst(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerSecond(true);
    const back = screen.getByRole('button', { name: 'Back' });
    back.focus();
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    fireEvent(back, enter);
    expect(enter.defaultPrevented).toBe(false);
    expect(screen.getByText('What does %d render?')).toBeTruthy();
    fireEvent.click(back);
    expect(screen.getByText('Which line starts a runnable program?')).toBeTruthy();
  });

  it('marks an answer the moment it is picked and locks the choices', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    expect(container.querySelector('.nb-quiz-explain')).toBeNull();
    expect(screen.queryByText('declares an executable package')).toBeNull();
    expect(screen.queryByText('imports formatting helpers')).toBeNull();

    answerFirst(true);

    expect(screen.getByText('declares an executable package')).toBeTruthy();
    expect(screen.getByText('imports formatting helpers')).toBeTruthy();
    expect(container.querySelectorAll('.nb-quiz-choice--correct')).toHaveLength(1);
    expect(container.querySelector('.nb-quiz-verdict')?.textContent).toBe('Right.');
    expect(screen.getByText('Executables need package main.')).toBeTruthy();
    expect(container.querySelector('.nb-quiz-choice')?.getAttribute('aria-disabled')).toBe('true');
    expect(container.querySelector('.nb-quiz-rail__step')?.getAttribute('data-mark')).toBe('hit');
    expect(screen.getByTestId('nb-quiz-streak').textContent).toBe('1 in a row');
  });

  it('reveals distinguishing details before selection when choice headlines would collide', () => {
    const colliding: NotebookQuizQuestion[] = [
      {
        prompt:
          'Two counters: `a = make_counter(0)` and `b = make_counter(0)`. Do they share state?',
        choices: [
          'No — each factory call creates a fresh total for its own add',
          'Yes — nonlocal makes total global',
          'Yes — closures share captured names by default',
          'Only if both are called on the same line',
        ],
        answerIndex: 0,
        explanation:
          'Each make_counter call builds a new scope; each returned add drags its own along.',
      },
    ];
    render(<NotebookQuiz questions={colliding} />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(4);
    expect(screen.getByText('nonlocal makes total global')).toBeTruthy();
    expect(screen.getByText('closures share captured names by default')).toBeTruthy();
    const visibleLabels = radios.map((radio) => radio.textContent?.trim());
    expect(new Set(visibleLabels).size).toBe(4);
  });

  it('marks a wrong pick, reveals the right one, and warns the run resets', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    answerFirst(false);
    expect(container.querySelector('.nb-quiz-verdict')?.textContent).toBe(
      'Not quite — the run resets.',
    );
    expect(container.querySelectorAll('.nb-quiz-choice--wrong')).toHaveLength(1);
    expect(container.querySelectorAll('.nb-quiz-choice--correct')).toHaveLength(1);
    expect(container.querySelector('.nb-quiz-rail__step')?.getAttribute('data-mark')).toBe('miss');
    // The only way forward is back to question 1 — there is no "next" past a miss.
    expect(screen.getByRole('button', { name: 'Back to question 1' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next question' })).toBeNull();
  });

  it('does not let the progress rail skip past a miss to finish the run', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    answerFirst(false);
    const steps = container.querySelectorAll<HTMLButtonElement>('.nb-quiz-rail__step');
    expect(steps[1]?.disabled).toBe(true);
    fireEvent.click(steps[1] as HTMLButtonElement);
    expect(screen.getByText('Question 1 of 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'See your result' })).toBeNull();
  });

  it('sends the run back to question 1 after a miss, clearing earlier marks', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    answerFirst(false);
    fireEvent.click(screen.getByRole('button', { name: 'Back to question 1' }));

    expect(screen.getByText('Question 1 of 2')).toBeTruthy();
    expect(screen.getByText('Run 2')).toBeTruthy();
    expect(container.querySelector('.nb-quiz-choice--wrong')).toBeNull();
    expect(container.querySelector('.nb-quiz-rail__step')?.getAttribute('data-mark')).toBe('open');
  });

  it('accepts number-key answers', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    fireEvent.keyDown(container.querySelector('.nb-quiz') as HTMLElement, { key: '2' });
    expect(container.querySelectorAll('.nb-quiz-choice--wrong')).toHaveLength(1);
  });

  it('keeps keyboard focus in the quiz when the answered question is swapped out', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    const choice = screen.getByRole('radio', { name: /package main/ });
    choice.focus();
    fireEvent.click(choice);
    fireEvent.keyDown(choice, { key: 'ArrowRight' });
    expect(screen.getByText('Question 2 of 2')).toBeTruthy();
    expect(document.activeElement).toBe(container.querySelector('.nb-quiz'));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: '1' });
    expect(container.querySelectorAll('.nb-quiz-choice--correct')).toHaveLength(1);
  });

  it('keeps keyboard focus in the quiz when the focused footer button turns disabled', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    const root = container.querySelector('.nb-quiz');
    answerFirst(true);
    const next = screen.getByRole('button', { name: 'Next question' });
    next.focus();
    fireEvent.click(next);

    // The same footer button is now a disabled "See your result" on the last question.
    const result = screen.getByRole('button', { name: 'See your result' });
    expect((result as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(root);

    const back = screen.getByRole('button', { name: 'Back' });
    back.focus();
    fireEvent.click(back);
    expect((back as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(root);
  });

  it('gates advancing until the current question is answered', () => {
    render(<NotebookQuiz questions={QUESTIONS} />);
    const next = screen.getByRole('button', { name: 'Next question' });
    expect((next as HTMLButtonElement).disabled).toBe(true);
    answerFirst(true);
    expect((next as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(next);
    expect(screen.getByText('Question 2 of 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'See your result' })).toBeTruthy();
  });

  it('lists the questions that tripped the learner up on the way to a clean run', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    // Miss question 1, restart, then clear both.
    answerFirst(false);
    fireEvent.click(screen.getByRole('button', { name: 'Back to question 1' }));
    clearBothQuestions();

    // Every answer in a finished run is right by construction, so the report
    // grades the slips it took rather than a score.
    expect(screen.getByText('Cleared it')).toBeTruthy();
    expect(screen.getByText('A')).toBeTruthy();
    expect(container.querySelectorAll('.nb-quiz-score__row')).toHaveLength(1);

    // Reviewing a row jumps back to that question.
    fireEvent.click(container.querySelector('.nb-quiz-score__row') as HTMLElement);
    expect(screen.getByText('Question 1 of 2')).toBeTruthy();
  });

  it('celebrates a straight-through run with nothing to reread', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    clearBothQuestions();

    expect(screen.getByText('Straight through')).toBeTruthy();
    expect(screen.getByText('A+')).toBeTruthy();
    expect(screen.getByText('Nothing tripped you up. Not one reset.')).toBeTruthy();
    expect(container.querySelectorAll('.nb-quiz-score__row')).toHaveLength(0);
  });

  it('resets every mark and the slip count on run it again', () => {
    const { container } = render(<NotebookQuiz questions={QUESTIONS} />);
    answerFirst(false);
    fireEvent.click(screen.getByRole('button', { name: 'Back to question 1' }));
    clearBothQuestions();
    expect(screen.getByText('Cleared it')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Run it again' }));
    expect(screen.getByText('Question 1 of 2')).toBeTruthy();
    expect(container.querySelector('.nb-quiz-choice--correct')).toBeNull();
    expect(container.querySelector('.nb-quiz-rail__step')?.getAttribute('data-mark')).toBe('open');
    // A fresh session, so the next clean pass grades as straight through again.
    clearBothQuestions();
    expect(screen.getByText('Straight through')).toBeTruthy();
  });

  it('saves the cleared run in the browser with its slip count and reports it once', () => {
    const onComplete = vi.fn();
    render(<NotebookQuiz questions={QUESTIONS} lessonId="go-tiny-demo" onComplete={onComplete} />);
    answerFirst(false);
    fireEvent.click(screen.getByRole('button', { name: 'Back to question 1' }));
    clearBothQuestions();

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(1, 2);
    expect(readNotebookQuizRecord('go-tiny-demo')).toMatchObject({
      total: 2,
      bestSlips: 1,
      lastSlips: 1,
      runs: 1,
    });
  });
});
