/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatternQuestDef } from '@/content/patternQuests';

const checkPatternQuestAnswer = vi.hoisted(() => vi.fn());
const recordCheckpoint = vi.hoisted(() => vi.fn());
const personalization = vi.hoisted(() => ({ canSave: true }));

vi.mock('@/platform/api/contentApi', () => ({ checkPatternQuestAnswer }));

vi.mock('@/store/persistence/assessments', () => ({
  recordCheckpoint,
}));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({ canMark: personalization.canSave }),
}));

import { PatternQuestSession } from './PatternQuestSession';

const quest: PatternQuestDef = {
  id: 'arrays-pattern-quest',
  topicId: 'arrays',
  courseId: 'arrays',
  title: 'Arrays Pattern Quest',
  summary: 'Fixed practice',
  passPct: 100,
  drawCount: 1,
  contentVersion: '1+ids2+shapes1',
  questKind: 'pattern',
  // As hydrated from the checkpoint API: ids on every choice, no answer key and
  // no explanation.
  questions: [
    {
      id: 'q1',
      prompt: 'Sorted array: find a pair that sums to target.',
      highlights: ['sorted array'],
      explain: '',
      choices: [
        { id: 'c-two-pointers', label: 'Two pointers', icon: 'two-pointers' },
        { id: 'c-hash', label: 'Hash every value', icon: 'hash-map' },
        { id: 'c-bfs', label: 'BFS levels', icon: 'bfs' },
        { id: 'c-window', label: 'Sliding window', icon: 'sliding-window' },
      ],
    },
    {
      id: 'q2',
      prompt: 'Find a target in a sorted array.',
      highlights: ['sorted array'],
      explain: '',
      choices: [
        { id: 'c-binary', label: 'Binary search', icon: 'binary-search' },
        { id: 'c-dfs', label: 'DFS', icon: 'dfs' },
        { id: 'c-heap', label: 'Heap', icon: 'heap' },
        { id: 'c-queue', label: 'Queue', icon: 'queue' },
      ],
    },
  ],
};

/** The key only the server holds. */
const serverKey: Record<string, { correctChoiceId: string; explain: string }> = {
  q1: { correctChoiceId: 'c-two-pointers', explain: 'Move the two ends according to the sum.' },
  q2: { correctChoiceId: 'c-binary', explain: 'Inspect the midpoint and discard half.' },
};

type AnswerRequest = { questionId: string; choiceId: string; expectedContentVersion: string };

function verdictFor(answer: AnswerRequest) {
  const key = serverKey[answer.questionId]!;
  return {
    ok: true as const,
    status: 200,
    data: {
      correct: answer.choiceId === key.correctChoiceId,
      correctChoiceId: key.correctChoiceId,
      explain: key.explain,
      contentVersion: answer.expectedContentVersion,
    },
  };
}

beforeEach(() => {
  personalization.canSave = true;
  recordCheckpoint.mockClear();
  checkPatternQuestAnswer.mockReset();
  checkPatternQuestAnswer.mockImplementation(async (_id: string, answer: AnswerRequest) =>
    verdictFor(answer),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderSession(
  handlers: { onContentChanged?: () => void; onLocked?: (reason: 'sign-in' | 'plan') => void } = {},
) {
  return render(
    <PatternQuestSession
      quest={quest}
      onExit={vi.fn()}
      onRetry={vi.fn()}
      onContentChanged={handlers.onContentChanged ?? vi.fn()}
      onLocked={handlers.onLocked ?? vi.fn()}
    />,
  );
}

/** Let a resolved answer check land. Works under fake timers, unlike `findBy`. */
async function settle() {
  await act(async () => {
    for (let tick = 0; tick < 8; tick += 1) await Promise.resolve();
  });
}

/** Commit a choice and wait for the server's verdict to be shown. */
async function answer(label: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
  await settle();
}

describe('PatternQuestSession', () => {
  it('keeps question order and only expands the correct choice after a correct answer', async () => {
    renderSession();

    expect(screen.getByRole('heading', { level: 1, name: 'Arrays Pattern Quest' })).toBeTruthy();
    expect(document.body.textContent).toContain('Sorted array: find a pair');
    expect(screen.getByRole('region', { name: 'Sample input and output' }).textContent).toContain(
      '[2, 7, 11, 15]',
    );
    const choiceLabels = screen
      .getAllByRole('button')
      .map((button) => button.textContent?.trim())
      .filter((label) => quest.questions[0]!.choices.some((choice) => choice.label === label));
    expect(choiceLabels).toHaveLength(quest.questions[0]!.choices.length);
    expect(new Set(choiceLabels)).toEqual(
      new Set(quest.questions[0]!.choices.map((choice) => choice.label)),
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Auto next' }));
    await answer('Two pointers');
    expect(checkPatternQuestAnswer).toHaveBeenCalledTimes(1);
    expect(checkPatternQuestAnswer.mock.calls[0]!.slice(0, 2)).toEqual([
      'arrays-pattern-quest',
      { questionId: 'q1', choiceId: 'c-two-pointers', expectedContentVersion: '1+ids2+shapes1' },
    ]);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    const review = screen.getByRole('article', { name: 'Two pointers review' });
    expect(review).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Hash every value review' })).toBeNull();
    expect(review.textContent).toContain('Correct solution');
    expect(review.textContent).toContain('Move the two ends according to the sum.');

    fireEvent.click(within(review).getByRole('tab', { name: 'Code' }));
    expect(within(review).getByRole('code').textContent).toContain('def scan_from_both_ends');
    expect(within(review).getByText('Python')).toBeTruthy();
    fireEvent.click(within(review).getByRole('tab', { name: 'Visual + why' }));
    expect(review.textContent).toContain('Move the two ends according to the sum.');

    const toggle = screen.getByRole('button', { name: /Two pointers/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(review.textContent).not.toContain('Move the two ends according to the sum.');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(review.textContent).toContain('Move the two ends according to the sum.');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(document.body.textContent).toContain('Find a target in a sorted array');
  });

  it('expands every answer after a mistake and blocks next until restart', async () => {
    renderSession();
    await answer('Hash every value');

    // The server's key, not the payload, says which choice was right and why.
    const right = screen.getByRole('article', { name: 'Two pointers review' });
    expect(right.textContent).toContain('Correct solution');
    expect(right.textContent).toContain('Move the two ends according to the sum.');
    expect(screen.getByRole('article', { name: 'Hash every value review' }).textContent).toContain(
      'Your choice — why it fails',
    );
    expect(screen.getByText('0 in a row')).toBeTruthy();

    expect(screen.getAllByRole('img')).toHaveLength(4);
    expect(screen.getByRole('article', { name: 'Two pointers review' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Hash every value review' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'BFS levels review' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Sliding window review' })).toBeTruthy();
    for (const choice of quest.questions[0]!.choices) {
      const review = screen.getByRole('article', { name: `${choice.label} review` });
      expect(within(review).getByRole('tab', { name: 'Code' })).toBeTruthy();
    }

    // Labelled "Continue", not "Next" — it cannot advance a perfect run past a
    // miss; it surfaces the restart rule.
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert').textContent).toContain('You cannot go to the next question.');
    expect(screen.queryByText(/Find a target in a sorted array/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Restart from question 1' }));
    expect(document.body.textContent).toContain('Sorted array: find a pair');
    expect(screen.getByText(/Attempt 2/)).toBeTruthy();
  });

  it('supports explanation, visual, and auto-next controls', async () => {
    vi.useFakeTimers();
    renderSession();

    expect(screen.getByRole('switch', { name: 'Explain all' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('switch', { name: 'Visuals' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('switch', { name: 'Auto next' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Explain all' }));
    expect(screen.getByRole('switch', { name: 'Visuals' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: 'Explain all' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Visuals' }));
    await answer('Two pointers');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();

    act(() => vi.advanceTimersByTime(4_000));
    expect(document.body.textContent).toContain('Find a target in a sorted array');

    await answer('DFS');
    act(() => vi.advanceTimersByTime(4_000));
    expect(document.body.textContent).toContain('Find a target in a sorted array');
  });

  it('does not auto-advance before the server has judged the pick', async () => {
    vi.useFakeTimers();
    let release: (value: unknown) => void = () => undefined;
    checkPatternQuestAnswer.mockImplementationOnce(
      (_id: string, request: AnswerRequest) =>
        new Promise((resolve) => {
          release = () => resolve(verdictFor(request));
        }),
    );
    renderSession();
    fireEvent.click(screen.getByRole('button', { name: 'Two pointers' }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(document.body.textContent).toContain('Sorted array: find a pair');

    release(undefined);
    await settle();
    act(() => vi.advanceTimersByTime(4_000));
    expect(document.body.textContent).toContain('Find a target in a sorted array');
  });

  it('keeps the keyboard on the pick while it is checked, then on its review row', async () => {
    let release: () => void = () => undefined;
    checkPatternQuestAnswer.mockImplementationOnce(
      (_id: string, request: AnswerRequest) =>
        new Promise((resolve) => {
          release = () => resolve(verdictFor(request));
        }),
    );
    renderSession();
    const pick = screen.getByRole('button', { name: 'Hash every value' });
    pick.focus();
    fireEvent.click(pick);
    // `disabled` would drop the focus to <body> as the choices lock.
    expect(pick.hasAttribute('disabled')).toBe(false);
    expect(pick.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(pick);

    release();
    await settle();
    const review = screen.getByRole('article', { name: 'Hash every value review' });
    expect(document.activeElement).toBe(within(review).getByRole('button'));
  });

  it('locks the question while the answer is being checked', async () => {
    let release: () => void = () => undefined;
    checkPatternQuestAnswer.mockImplementationOnce(
      (_id: string, request: AnswerRequest) =>
        new Promise((resolve) => {
          release = () => resolve(verdictFor(request));
        }),
    );
    renderSession();
    fireEvent.click(screen.getByRole('button', { name: 'Hash every value' }));

    expect(screen.getByRole('status').textContent).toContain('Checking your answer');
    for (const choice of quest.questions[0]!.choices) {
      expect(screen.getByRole('button', { name: choice.label }).getAttribute('aria-disabled')).toBe(
        'true',
      );
    }
    // Neither a second pick nor a repeat of the first reaches the server.
    fireEvent.click(screen.getByRole('button', { name: 'Two pointers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hash every value' }));
    expect(checkPatternQuestAnswer).toHaveBeenCalledTimes(1);
    // Nothing is right or wrong yet.
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();

    release();
    await settle();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('article', { name: 'Hash every value review' })).toBeTruthy();
  });

  it.each([
    ['a network failure', { ok: false, status: 0, error: 'offline' }],
    ['a server error', { ok: false, status: 503, error: 'unavailable' }],
    ['a rate limit', { ok: false, status: 429, error: 'rate limit exceeded' }],
    ['an unverifiable verdict', { ok: false, status: 200, error: 'empty response' }],
  ])('offers a retry instead of marking the answer wrong on %s', async (_name, failure) => {
    checkPatternQuestAnswer.mockResolvedValueOnce(failure);
    renderSession();
    await answer('Two pointers');

    expect(screen.getByRole('alert').textContent).toContain('We couldn’t check that answer.');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(screen.getByText('0 in a row')).toBeTruthy();
    // The pick stays committed: the choices are still locked.
    expect(
      screen.getByRole('button', { name: 'Hash every value' }).getAttribute('aria-disabled'),
    ).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await settle();
    expect(checkPatternQuestAnswer).toHaveBeenCalledTimes(2);
    expect(checkPatternQuestAnswer.mock.calls[1]![1]).toEqual(
      checkPatternQuestAnswer.mock.calls[0]![1],
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('article', { name: 'Two pointers review' }).textContent).toContain(
      'Correct solution',
    );
    expect(screen.getByText('1 in a row')).toBeTruthy();
  });

  it('survives a rejected request without marking the answer wrong', async () => {
    checkPatternQuestAnswer.mockRejectedValueOnce(new Error('boom'));
    renderSession();
    await answer('Two pointers');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('refuses a verdict whose key is not one of the choices on screen', async () => {
    checkPatternQuestAnswer.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        correct: false,
        correctChoiceId: 'c-from-another-version',
        explain: 'x',
        contentVersion: '1+ids2+shapes1',
      },
    });
    renderSession();
    await answer('Two pointers');
    expect(screen.getByRole('alert').textContent).toContain('This quest was updated.');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('tells the learner the quest changed and restarts from a fresh load on 409', async () => {
    const onContentChanged = vi.fn();
    checkPatternQuestAnswer.mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'This checkpoint changed. Reopen it before submitting your answers.',
    });
    renderSession({ onContentChanged });
    await answer('Hash every value');

    expect(screen.getByRole('alert').textContent).toContain('This quest was updated.');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(onContentChanged).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Load updated quest' }));
    expect(onContentChanged).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, 'sign-in'],
    [402, 'plan'],
    [403, 'plan'],
  ] as const)('hands a %s refusal to the lock prompt as %s', async (status, reason) => {
    const onLocked = vi.fn();
    checkPatternQuestAnswer.mockResolvedValueOnce({ ok: false, status, error: 'refused' });
    renderSession({ onLocked });
    await answer('Two pointers');

    expect(onLocked).toHaveBeenCalledWith(reason);
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('drops a verdict that lands after the session is gone', async () => {
    let release: () => void = () => undefined;
    let signal: AbortSignal | undefined;
    checkPatternQuestAnswer.mockImplementationOnce(
      (_id: string, request: AnswerRequest, init: { signal?: AbortSignal }) =>
        new Promise((resolve) => {
          signal = init.signal;
          release = () => resolve(verdictFor(request));
        }),
    );
    const onLocked = vi.fn();
    const view = renderSession({ onLocked });
    fireEvent.click(screen.getByRole('button', { name: 'Two pointers' }));
    view.unmount();
    expect(signal?.aborted).toBe(true);

    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    release();
    await settle();
    expect(errors).not.toHaveBeenCalled();
    expect(onLocked).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('scores the run from server verdicts', async () => {
    renderSession();
    fireEvent.click(screen.getByRole('switch', { name: 'Auto next' }));
    await answer('Two pointers');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await answer('Binary search');
    fireEvent.click(screen.getByRole('button', { name: 'Finish perfect run' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Quest cleared' })).toBeTruthy();
    expect(document.body.textContent).toContain('2/2 correct (100%)');
  });

  it('lets Free learners clear a quest without saving checkpoint progress', async () => {
    personalization.canSave = false;
    renderSession();
    fireEvent.click(screen.getByRole('switch', { name: 'Auto next' }));
    await answer('Two pointers');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await answer('Binary search');
    fireEvent.click(screen.getByRole('button', { name: 'Finish perfect run' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Quest cleared' })).toBeTruthy();
    expect(recordCheckpoint).not.toHaveBeenCalled();
  });

  /** Press `name` from the keyboard: it holds the focus as it is activated. */
  function press(name: string) {
    const button = screen.getByRole('button', { name });
    button.focus();
    fireEvent.click(button);
  }

  it('hands the keyboard to the next question, then to the result, as Next replaces them', async () => {
    renderSession();
    fireEvent.click(screen.getByRole('switch', { name: 'Auto next' }));
    await answer('Two pointers');
    press('Next');
    expect(document.body.textContent).toContain('Find a target in a sorted array');
    expect(document.activeElement?.getAttribute('data-quest-choice')).toBe('0');

    await answer('Binary search');
    press('Finish perfect run');
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1, name: 'Quest cleared' }),
    );
  });

  it('hands the keyboard from Continue to Restart, then to the first choice', async () => {
    renderSession();
    await answer('Hash every value');
    press('Continue');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Restart from question 1' }),
    );

    press('Restart from question 1');
    expect(screen.getByText(/Attempt 2/)).toBeTruthy();
    expect(document.activeElement?.getAttribute('data-quest-choice')).toBe('0');
    expect(document.activeElement?.getAttribute('aria-disabled')).toBeNull();
  });

  it('keeps the keyboard on the pick through Try again, then on its review row', async () => {
    checkPatternQuestAnswer.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    renderSession();
    await answer('Hash every value');

    press('Try again');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hash every value' }));
    await settle();
    const review = screen.getByRole('article', { name: 'Hash every value review' });
    expect(document.activeElement).toBe(within(review).getByRole('button'));
  });

  it('keeps the toggle knob readable on whichever track it sits on', () => {
    renderSession();
    const toggle = screen.getByRole('switch', { name: 'Auto next' });
    const knob = () => toggle.querySelector('span[aria-hidden="true"] > span')!;

    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(knob().className).toContain('bg-[var(--accent-contrast)]');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    // `--accent-contrast` is ink for an accent fill; the off track is `bg-edge`.
    expect(knob().className).not.toContain('accent-contrast');
    expect(knob().className).toContain('bg-ink2');
  });
});
