/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  useLiveCatalog: vi.fn(),
  useProgressStats: vi.fn(),
  recordLearningEvent: vi.fn(),
}));

vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  useLiveCatalog: mocks.useLiveCatalog,
}));

vi.mock('@/store/persistence/progress', async () => {
  const actual = await vi.importActual<typeof import('@/store/persistence/progress')>(
    '@/store/persistence/progress',
  );
  return { ...actual, useProgressStats: mocks.useProgressStats };
});

vi.mock('@/store/persistence/learningEventQueue', () => ({
  recordLearningEvent: mocks.recordLearningEvent,
}));

import { DIAGNOSTIC_QUESTIONS } from '@/content/diagnosticBank';
import { PlacementDiagnosticPanel } from './index';
import { loadDiagnostic, saveDiagnostic } from './diagnosticStore';
import { EMPTY_PROGRESS } from './diagnosticEngine';

const CORE = DIAGNOSTIC_QUESTIONS.filter((question) => question.tier === 'core');

const CATALOG = {
  courses: [
    {
      id: 'hash-maps',
      title: 'Hash maps',
      topics: [
        {
          id: 'hash-maps-basics',
          items: [{ id: 'two-sum', title: 'Two Sum', kind: 'problem' }],
        },
      ],
    },
  ],
};

function renderPanel(onOpenProblem = vi.fn()) {
  render(<PlacementDiagnosticPanel onOpenProblem={onOpenProblem} />);
  return onOpenProblem;
}

/** Answer the currently shown question, then advance past its explanation. */
function answerCurrent(correct: boolean) {
  const question = DIAGNOSTIC_QUESTIONS.find((entry) => screen.queryByText(entry.prompt));
  if (!question) throw new Error('no diagnostic question on screen');
  const index = correct ? question.answer : (question.answer + 1) % question.choices.length;
  fireEvent.click(screen.getByText(question.choices[index]!));
  const next = screen.queryByRole('button', { name: /Next|See your result/ });
  if (next) fireEvent.click(next);
}

describe('PlacementDiagnosticPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.useLiveCatalog.mockReturnValue(CATALOG);
    mocks.useProgressStats.mockReturnValue({});
  });

  it('invites a cold-start learner and can be skipped for good', () => {
    const { container } = render(<PlacementDiagnosticPanel onOpenProblem={vi.fn()} />);
    const panel = container.firstElementChild;
    expect(panel?.classList.contains('ph-no-capture')).toBe(true);
    expect(panel?.getAttribute('data-analytics-sensitive')).toBe('true');
    expect(screen.getByText('Where should you start?')).toBeTruthy();

    // The dismissal is permanent, so it must not be labelled as a deferral.
    expect(screen.queryByRole('button', { name: /Not now/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /No thanks/ }));
    expect(screen.queryByText('Where should you start?')).toBeNull();
    expect(loadDiagnostic().status).toBe('skipped');
  });

  it('stays out of the way of a learner who has already placed themselves', () => {
    mocks.useProgressStats.mockReturnValue(
      Object.fromEntries(
        Array.from({ length: 6 }, (_, index) => [
          `p${index}`,
          { attempts: 2, correct: 1, streak: 0, bestStreak: 1, mastered: false },
        ]),
      ),
    );
    const { container } = render(<PlacementDiagnosticPanel onOpenProblem={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('keeps the explanation on screen after a reload', () => {
    const view = render(<PlacementDiagnosticPanel onOpenProblem={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    const first = CORE[0]!;
    fireEvent.click(screen.getByText(first.choices[first.answer]!));
    expect(screen.getByText(first.why)).toBeTruthy();

    view.unmount();
    render(<PlacementDiagnosticPanel onOpenProblem={vi.fn()} />);
    expect(screen.getByText(first.why)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.queryByText(first.why)).toBeNull();
    expect(loadDiagnostic().pending).toBeUndefined();
    expect(screen.getByText(CORE[1]!.prompt)).toBeTruthy();
  });

  it('moves focus through the displayed choices and the next question', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    expect(document.activeElement).toBe(screen.getByText(CORE[0]!.prompt));
    const choices = screen
      .getAllByRole('button')
      .filter((button) => button.classList.contains('placement__choice'));
    fireEvent.keyDown(choices[0]!, { key: 'End' });
    expect(document.activeElement).toBe(choices.at(-1));
    fireEvent.keyDown(choices.at(-1)!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(choices[0]);
    answerCurrent(true);
    expect(document.activeElement).toBe(screen.getByText(CORE[1]!.prompt));
  });

  it('reviews missed answers without changing stored progress', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    for (const question of CORE)
      answerCurrent(question.track !== 'arrays' && question.track !== 'trees');
    const record = loadDiagnostic();
    fireEvent.click(screen.getByText('Review answers'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Missed only' }));
    expect(screen.queryByText(/· Correct$/)).toBeNull();
    expect(screen.getAllByText(/· Missed$/)).toHaveLength(2);
    fireEvent.click(screen.getAllByText(/· Missed$/)[0]!);
    expect(screen.getByText(CORE[0]!.why)).toBeTruthy();
    expect(loadDiagnostic()).toEqual(record);
  });

  it('explains each answer as it goes rather than only scoring at the end', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));

    const first = CORE[0]!;
    fireEvent.click(screen.getByText(first.choices[first.answer]!));
    expect(screen.getByText(first.why)).toBeTruthy();
    expect(screen.getByText(/^Correct —/)).toBeTruthy();
  });

  it('resumes mid-run from local storage with no account or network', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    answerCurrent(true);
    answerCurrent(true);

    const stored = loadDiagnostic();
    expect(stored.status).toBe('in-progress');
    expect(stored.progress.asked).toHaveLength(2);

    screen.getByText(CORE[2]!.prompt);
    render(<PlacementDiagnosticPanel onOpenProblem={vi.fn()} />);
    expect(screen.getAllByText(CORE[2]!.prompt).length).toBeGreaterThan(0);
  });

  it('recommends the earliest gap and links into a real catalog item', () => {
    const onOpenProblem = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    // Two misses keep the run inside the core round, so it ends at six.
    for (const question of CORE) {
      answerCurrent(question.track !== 'hash-maps' && question.track !== 'trees');
    }

    expect(loadDiagnostic().status).toBe('completed');
    expect(screen.getByText('Hash maps')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Start with Two Sum/ }));
    expect(onOpenProblem).toHaveBeenCalledWith('two-sum');
  });

  it('does not offer skip once the last answer is already in', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    // Two misses keep the run inside the core round, so the sixth answer finishes it.
    for (const question of CORE) {
      const correct = question.track !== 'hash-maps' && question.track !== 'trees';
      const index = correct ? question.answer : (question.answer + 1) % question.choices.length;
      fireEvent.click(screen.getByText(question.choices[index]!));
      if (question !== CORE[CORE.length - 1]) {
        fireEvent.click(screen.getByRole('button', { name: /Next/ }));
      }
    }

    expect(loadDiagnostic().status).toBe('completed');
    expect(screen.queryByRole('button', { name: /Skip the rest/ })).toBeNull();
    expect(screen.getByRole('button', { name: /See your result/ })).toBeTruthy();
  });

  it('shows the one-question-per-area caveat with the result', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    for (const question of CORE) {
      answerCurrent(question.track !== 'arrays' && question.track !== 'trees');
    }
    expect(screen.getByText(/signpost rather than an assessment/)).toBeTruthy();
  });

  it('states the score in the breakdown without inventing a percentile rank', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    for (const question of CORE) {
      answerCurrent(question.track !== 'arrays' && question.track !== 'trees');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Show skill breakdown' }));
    expect(screen.getByText('Skill breakdown')).toBeTruthy();
    expect(screen.queryByText(/percentile/i)).toBeNull();
  });

  it('keeps answers local instead of filing them against invented problem ids', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    answerCurrent(false);

    // The attempt log is keyed by catalog item id and a failed attempt comes back
    // out of /api/progress/mistakes; a diagnostic question is not a problem, so
    // nothing here may reach that channel. The answer is durable locally instead.
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(loadDiagnostic().progress.asked).toHaveLength(1);
  });

  it('spreads the stored answer key across positions', () => {
    const positions = DIAGNOSTIC_QUESTIONS.map((question) => question.answer);
    const most = Math.max(...[0, 1, 2, 3].map((p) => positions.filter((a) => a === p).length));
    expect(most).toBeLessThanOrEqual(Math.ceil(DIAGNOSTIC_QUESTIONS.length / 4));
  });

  it('shuffles the choices per attempt and keeps the order across a reload', () => {
    const shownOrder = () =>
      screen
        .getAllByRole('button')
        .filter((b) => b.className.includes('placement__choice'))
        .map((b) => b.textContent);
    const orders = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      saveDiagnostic({ status: 'in-progress', progress: EMPTY_PROGRESS, updatedAt: 1, seed });
      const { unmount } = render(<PlacementDiagnosticPanel onOpenProblem={vi.fn()} />);
      const first = shownOrder();
      unmount();
      render(<PlacementDiagnosticPanel onOpenProblem={vi.fn()} />);
      expect(shownOrder()).toEqual(first);
      expect([...first].sort()).toEqual([...CORE[0]!.choices].sort());
      orders.add(first.join('|'));
      cleanup();
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('records the stored index of the choice clicked, wherever it was shown', () => {
    saveDiagnostic({ status: 'in-progress', progress: EMPTY_PROGRESS, updatedAt: 1, seed: 7 });
    renderPanel();
    const first = CORE[0]!;
    fireEvent.click(screen.getByText(first.choices[first.answer]!));
    expect(loadDiagnostic().progress.answers[first.id]).toBe(first.answer);
    expect(screen.getByText(/^Correct/)).toBeTruthy();
  });

  it('moves focus onto the explanation rather than dropping it on the body', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start the check' }));
    const first = CORE[0]!;
    fireEvent.click(screen.getByText(first.choices[first.answer]!));
    expect(document.activeElement?.className).toContain('placement__feedback');
  });

  it('lets a learner who has already attempted problems retake it', () => {
    mocks.useProgressStats.mockReturnValue(
      Object.fromEntries(
        Array.from({ length: 6 }, (_, index) => [
          `p${index}`,
          { attempts: 2, correct: 1, streak: 0, bestStreak: 1, mastered: false },
        ]),
      ),
    );
    saveDiagnostic({
      status: 'completed',
      progress: {
        asked: CORE.map((question) => question.id),
        answers: Object.fromEntries(CORE.map((question) => [question.id, question.answer])),
      },
      updatedAt: 1,
    });
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Retake' }));
    expect(screen.getByText(CORE[0]!.prompt)).toBeTruthy();
  });
});
