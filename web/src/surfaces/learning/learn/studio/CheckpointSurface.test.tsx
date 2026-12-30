/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Item } from '@/content';
import type { AiCoachPanelProps } from '@/surfaces/learning/learn/ai/AiCoachPanel';

const mocks = vi.hoisted(() => ({
  backToBrowse: vi.fn(),
  pullContentCheckpointResult: vi.fn(),
  recordCheckpoint: vi.fn(),
  restoreCheckpoint: vi.fn(),
  recordLearningEvent: vi.fn(),
  gradeCheckpoint: vi.fn(),
  checkPatternQuestAnswer: vi.fn(),
  pushToast: vi.fn(),
  coachAvailable: false,
  syncActive: true,
  canSaveProgress: true,
  needsSignIn: false,
  unverified: false,
  keepGuestCheckpointAnswers: vi.fn(),
  auth: null as { configured: boolean; loading: boolean } | null,
  storedRecord: { bestPct: 40, attempts: 1 } as { bestPct: number; attempts: number } | null,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => ({ backToBrowse: mocks.backToBrowse }),
  useWorkspaceNavigation: () => ({ backToBrowse: mocks.backToBrowse }),
}));

vi.mock('@/store/persistence', () => ({
  MAX_RFC3339_TIMESTAMP_MS: 253_402_300_799_999,
  recordCheckpoint: mocks.recordCheckpoint,
  restoreCheckpoint: mocks.restoreCheckpoint,
  assessmentsSnapshot: () => ({ results: {} }),
  assessmentFor: () => mocks.storedRecord,
  useAssessments: () => ({ results: {} }),
  isCheckpointUnverified: () => mocks.unverified,
}));

vi.mock('@/store/persistence/guestCheckpointAnswers', () => ({
  keepGuestCheckpointAnswers: mocks.keepGuestCheckpointAnswers,
}));

vi.mock('@/platform/api/learningApi', () => ({
  gradeCheckpoint: mocks.gradeCheckpoint,
}));

vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: mocks.pushToast }),
}));

vi.mock('@/platform/session/authContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/session/authContext')>()),
  useAuthOptional: () => mocks.auth,
}));

vi.mock('@/store/persistence/sync/syncSession', () => ({
  isSyncActive: () => mocks.syncActive,
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    canMark: mocks.canSaveProgress,
    needsSignIn: mocks.needsSignIn,
  }),
}));

vi.mock('@/surfaces/learning/learn/ai/AiCoachPanel', () => ({
  AiCoachPanel: (props: AiCoachPanelProps) => (
    <div
      data-testid="ai-coach-panel"
      data-item-id={props.item.id}
      data-context={props.context}
      data-wrong-answers={JSON.stringify(props.wrongAnswers ?? [])}
    />
  ),
}));

vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => mocks.coachAvailable,
}));

vi.mock('@/platform/api/contentApi', () => ({
  pullContentCheckpointResult: mocks.pullContentCheckpointResult,
  checkPatternQuestAnswer: mocks.checkPatternQuestAnswer,
  clearContentProblemCache: vi.fn(),
}));

vi.mock('@/store/persistence/learningEventQueue', () => ({
  recordLearningEvent: mocks.recordLearningEvent,
}));

vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  catalog: {
    courses: [{ id: 'graphs', title: 'Graphs' }],
    getCourse: (id: string) => (id === 'graphs' ? { id: 'graphs', title: 'Graphs' } : undefined),
    curriculumAdjacent: () => ({}),
  },
}));

vi.mock('@linearbits/design/components', () => ({
  Meter: ({ label, max, value }: { label: string; max: number; value: number }) => (
    <div role="progressbar" aria-label={label} aria-valuemax={max} aria-valuenow={value} />
  ),
}));

import {
  clearContentBodyCaches,
  resetContentBodyCacheForTests,
} from '@/platform/api/contentBodyCache';
import { setPlatformFetchAudience } from '@/platform/api/platformClient';
import { CheckpointSurface } from './CheckpointSurface';

const item: Item = {
  id: 'graphs-checkpoint',
  kind: 'quiz',
  title: 'Graphs checkpoint',
  tags: ['graphs'],
  status: 'todo',
  prereqs: [],
  courseId: 'graphs',
  topicId: 'graph-basics',
  curriculumRole: 'assessment',
  requiredForCompletion: true,
  skillIds: ['graphs'],
  learningObjectives: ['Demonstrate graph proficiency.'],
  contentVersion: 'v1',
  passPct: 100,
};

const checkpoint = {
  id: 'graphs-checkpoint',
  courseId: 'graphs',
  title: 'Graphs checkpoint',
  passPct: 100,
  contentVersion: 'v1',
  questions: [
    {
      id: 'q1',
      prompt: 'Question one?',
      explain: 'One.',
      choices: [
        { label: 'Answer one — the sound rationale', correct: true },
        { label: 'Wrong one — a tempting distractor' },
      ],
    },
    {
      id: 'q2',
      prompt: 'Question two?',
      explain: 'Two.',
      choices: [{ label: 'Wrong two' }, { label: 'Answer two', correct: true }],
    },
    {
      id: 'q3',
      prompt: 'Question three?',
      explain: 'Three.',
      choices: [{ label: 'Answer three', correct: true }, { label: 'Wrong three' }],
    },
  ],
};

const SERVER_PASSED_AT = '2026-09-04T00:00:00.000Z';

function validGradeResponse() {
  return {
    checkpointId: 'graphs-checkpoint',
    correct: 3,
    total: 3,
    pct: 100,
    passed: true,
    bestPct: 100,
    attempts: 2,
    passedAt: SERVER_PASSED_AT,
    contentVersion: 'v1',
  };
}

function asApiCheckpoint(source = checkpoint) {
  return {
    ...source,
    questions: source.questions.map((question) => ({
      ...question,
      choices: question.choices.map((choice) => ({
        label: choice.label,
        isCorrect: choice.correct === true,
      })),
    })),
  };
}

function asRedactedApiCheckpoint() {
  const source = asApiCheckpoint();
  return {
    ...source,
    questions: source.questions.map((question) => ({
      ...question,
      choices: question.choices.map(({ isCorrect: _isCorrect, ...choice }) => choice),
    })),
  };
}

function asPatternQuestApiCheckpoint() {
  const source = asRedactedApiCheckpoint();
  return {
    ...source,
    id: 'graphs-pattern-quest',
    questKind: 'pattern' as const,
    questions: source.questions.map((question) => ({
      ...question,
      choices: question.choices.map((choice, index) => ({
        ...choice,
        id: `${question.id}-${index}`,
      })),
    })),
  };
}

describe('CheckpointSurface', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetContentBodyCacheForTests();
    setPlatformFetchAudience('user:test');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint(),
    });
    mocks.storedRecord = { bestPct: 40, attempts: 1 };
    mocks.syncActive = true;
    mocks.canSaveProgress = true;
    mocks.needsSignIn = false;
    mocks.unverified = false;
    mocks.auth = null;
    mocks.coachAvailable = false;
    mocks.gradeCheckpoint.mockResolvedValue({ ok: false, status: 0, error: 'offline' });
    mocks.checkPatternQuestAnswer.mockReset();
  });

  const answerAllCorrectly = () => {
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));
  };

  it('opens Coach only after a recorded grade and shares only missed question references', async () => {
    mocks.coachAvailable = true;
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    let releaseGrade!: (result: unknown) => void;
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    expect(screen.queryByText('Ask AI Coach')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const wrongChoice = screen.getByRole('radio', { name: 'Wrong two' }) as HTMLInputElement;
    const selectedWrongIndex = Number(wrongChoice.value);
    fireEvent.click(wrongChoice);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));
    expect(screen.queryByText('Ask AI Coach')).toBeNull();

    await act(async () =>
      releaseGrade({
        ok: true,
        status: 200,
        data: {
          ...validGradeResponse(),
          correct: 2,
          pct: 66,
          passed: false,
          bestPct: 66,
          passedAt: null,
          correctQuestionIds: ['q1', 'q3'],
        },
      }),
    );
    const trigger = await screen.findByRole('button', { name: 'Ask AI Coach' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('ai-coach-panel')).toBeNull();

    fireEvent.click(trigger);
    const coach = await screen.findByTestId('ai-coach-panel');
    expect(screen.getByRole('dialog', { name: 'AI Coach' }).contains(coach)).toBe(true);
    expect(coach.getAttribute('data-context')).toBe('checkpoint');
    expect(coach.getAttribute('data-item-id')).toBe(item.id);
    expect(JSON.parse(coach.getAttribute('data-wrong-answers') ?? '[]')).toEqual([
      { questionId: 'q2', selectedChoiceIndex: selectedWrongIndex, questionNumber: 2 },
    ]);
  });

  it('keeps Coach unavailable when a local result was not recorded', async () => {
    mocks.coachAvailable = true;
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();
    await screen.findByText('Result not recorded');
    expect(screen.queryByText('Ask AI Coach')).toBeNull();
  });

  it('waits for the server before offering Coach on an optimistic local score', async () => {
    mocks.coachAvailable = true;
    let releaseGrade!: (result: unknown) => void;
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();
    expect(screen.getByRole('status').textContent).toContain('Passed Graphs checkpoint');
    expect(screen.queryByText('Ask AI Coach')).toBeNull();

    await act(async () => releaseGrade({ ok: true, status: 200, data: validGradeResponse() }));
    expect(await screen.findByText('Ask AI Coach')).toBeTruthy();
  });

  it('reloads the published questions when cached bodies are dropped', async () => {
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({
        ...checkpoint,
        questions: [
          {
            id: 'q-unlocked',
            prompt: 'Unlocked question?',
            explain: 'Now visible.',
            choices: [{ label: 'Unlocked answer', correct: true }, { label: 'Still wrong' }],
          },
        ],
      }),
    });
    act(() => {
      clearContentBodyCaches();
    });

    expect(await screen.findByText('Unlocked question?')).toBeTruthy();
    expect(screen.queryByText('Question one?')).toBeNull();
  });

  it('keeps selected answers when a cache refresh refetches the same questions', async () => {
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer two' }));

    act(() => {
      clearContentBodyCaches();
    });
    await waitFor(() => expect(mocks.pullContentCheckpointResult).toHaveBeenCalledTimes(2));
    await act(async () => {});

    expect(screen.getByText('Question two?')).toBeTruthy();
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('2');
  });

  it('restarts a stale attempt when the refreshed choices changed under the same IDs', async () => {
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({
        ...checkpoint,
        questions: checkpoint.questions.map((question, index) =>
          index === 0
            ? {
                ...question,
                choices: [
                  { label: 'Updated distractor' },
                  { label: 'Updated answer', correct: true },
                ],
              }
            : question,
        ),
      }),
    });
    act(() => clearContentBodyCaches());

    const updated = await screen.findByRole('radio', { name: 'Updated answer' });
    expect((updated as HTMLInputElement).checked).toBe(false);
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
  });

  it('rolls the optimistic record back when the server refuses to grade', async () => {
    let releaseGrade!: (result: { ok: false; status: number; error: string }) => void;
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    await act(async () => releaseGrade({ ok: false, status: 403, error: 'forbidden' }));
    await vi.waitFor(() => expect(mocks.restoreCheckpoint).toHaveBeenCalled());
    await screen.findByRole('button', { name: 'Resubmit grade' });

    // The locally scored pass must not survive as a latched local record.
    expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
      bestPct: 40,
      attempts: 1,
    });
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    // Nor on screen: the card says the attempt was not recorded, not that it passed.
    const card = screen.getByRole('alert');
    expect(card.textContent).toContain('Result not recorded');
    expect(card.textContent).not.toContain('Certificate');
    expect(card.textContent).not.toContain('Passed');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to learning' })).toBeTruthy();
    expect(screen.getByText('Not recorded yet')).toBeTruthy();
    expect(screen.queryByText('Checkpoint complete')).toBeNull();
  });

  it('shows a resubmit as grading, not as the local pass, until the server records it', async () => {
    let releaseRegrade!: (result: unknown) => void;
    mocks.gradeCheckpoint
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'server error' })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          releaseRegrade = resolve;
        }),
      );
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    fireEvent.click(await screen.findByRole('button', { name: 'Resubmit grade' }));

    expect(screen.getByRole('status').textContent).toContain('Grading checkpoint');
    expect(screen.queryByText(/Passed Graphs checkpoint/)).toBeNull();

    await act(async () => releaseRegrade({ ok: false, status: 500, error: 'server error' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Result not recorded');

    mocks.gradeCheckpoint.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: validGradeResponse(),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit grade' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Passed Graphs checkpoint with 100%',
      ),
    );
    expect(screen.getByText('Checkpoint complete')).toBeTruthy();
  });

  it('regrades the same attempt from the result card after a refused grade', async () => {
    mocks.gradeCheckpoint
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'server error' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: validGradeResponse(),
      });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    // The answers survive the failed POST — no re-take, just a resubmit.
    const resubmit = await screen.findByRole('button', { name: 'Resubmit grade' });
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    fireEvent.click(resubmit);
    await waitFor(() => expect(mocks.gradeCheckpoint).toHaveBeenCalledTimes(2));
    expect(mocks.gradeCheckpoint).toHaveBeenLastCalledWith({
      checkpointId: 'graphs-checkpoint',
      answers: { q1: 'q1#0', q2: 'q2#1', q3: 'q3#0' },
      expectedContentVersion: 'v1',
    });

    await waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', {
        bestPct: 100,
        attempts: 2,
        passedAt: Date.parse(SERVER_PASSED_AT),
      }),
    );
    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.recordLearningEvent).toHaveBeenCalledOnce();
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ correct: true, scorePct: 100 }),
    );
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
  });

  it('steps questions with the arrow keys instead of letting them page the attempt away', async () => {
    // Stands in for the studio pager, which skips a key someone already handled.
    const pagerKeys = vi.fn();
    const pager = (event: KeyboardEvent) => {
      if (!event.defaultPrevented) pagerKeys(event);
    };
    window.addEventListener('keydown', pager);
    try {
      render(<CheckpointSurface item={item} />);
      await screen.findByText('Question one?');

      fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
      const next = screen.getByRole('button', { name: 'Next' });
      fireEvent.keyDown(next, { key: 'ArrowRight' });
      expect(screen.getByText('Question two?')).toBeTruthy();
      fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'ArrowLeft' });
      expect(screen.getByText('Question one?')).toBeTruthy();
      // Before the first question, an attempt with answers keeps the key.
      fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'ArrowLeft' });
      expect(screen.getByText('Question one?')).toBeTruthy();
      expect(pagerKeys).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', pager);
    }
  });

  it('keeps the pager’s [ / ] keys from paging an attempt with answers away', async () => {
    const pagerKeys = vi.fn();
    const pager = (event: KeyboardEvent) => {
      if (!event.defaultPrevented) pagerKeys(event);
    };
    window.addEventListener('keydown', pager);
    try {
      render(<CheckpointSurface item={item} />);
      await screen.findByText('Question one?');

      fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
      fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: ']' });
      expect(screen.getByText('Question two?')).toBeTruthy();
      fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: '[' });
      expect(screen.getByText('Question one?')).toBeTruthy();
      fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: '[' });
      expect(screen.getByText('Question one?')).toBeTruthy();
      expect(pagerKeys).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', pager);
    }
  });

  it('asks to sign in again instead of looping Resubmit when the grade answers 401', async () => {
    mocks.gradeCheckpoint
      .mockResolvedValueOnce({ ok: false, status: 401, error: 'unauthorized' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: validGradeResponse() });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    expect(
      await screen.findByRole('heading', { name: 'Connect to grade this checkpoint' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
    // The optimistic local pass is taken back and not shown as a result.
    expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
      bestPct: 40,
      attempts: 1,
    });
    expect(screen.queryByText('Checkpoint complete')).toBeNull();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Retry grading' }));
    await waitFor(() => expect(mocks.gradeCheckpoint).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Passed Graphs checkpoint with 100%',
      ),
    );
  });

  it('asks for plan access instead of Resubmit when the grade answers 402', async () => {
    mocks.gradeCheckpoint.mockResolvedValue({ ok: false, status: 402, error: 'upgrade required' });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    expect(
      await screen.findByRole('heading', {
        name: 'Plan access is needed to grade this checkpoint',
      }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
  });

  it('keeps ← / → from paging away an attempt that is waiting on its grade', async () => {
    const pagerKeys = vi.fn();
    const pager = (event: KeyboardEvent) => {
      if (!event.defaultPrevented) pagerKeys(event);
    };
    window.addEventListener('keydown', pager);
    try {
      mocks.syncActive = false;
      mocks.pullContentCheckpointResult.mockResolvedValue({
        ok: true,
        status: 200,
        data: asPatternQuestApiCheckpoint(),
      });
      mocks.checkPatternQuestAnswer.mockResolvedValue({ ok: false, status: 503, error: 'down' });

      render(<CheckpointSurface item={{ ...item, id: 'graphs-pattern-quest' }} />);
      await screen.findByText('Question one?');
      answerAllCorrectly();
      await screen.findByText('Pattern Quest could not be graded');

      const retry = screen.getByRole('button', { name: 'Retry grading' });
      fireEvent.keyDown(retry, { key: 'ArrowRight' });
      fireEvent.keyDown(retry, { key: 'ArrowLeft' });
      expect(pagerKeys).not.toHaveBeenCalled();
      expect(screen.getByText('Pattern Quest could not be graded')).toBeTruthy();
    } finally {
      window.removeEventListener('keydown', pager);
    }
  });

  it('keeps ← / → off a locally scored attempt whose server grade failed', async () => {
    const pagerKeys = vi.fn();
    const pager = (event: KeyboardEvent) => {
      if (!event.defaultPrevented) pagerKeys(event);
    };
    window.addEventListener('keydown', pager);
    try {
      render(<CheckpointSurface item={item} />);
      await screen.findByText('Question one?');
      answerAllCorrectly();
      const resubmit = await screen.findByRole('button', { name: 'Resubmit grade' });
      fireEvent.keyDown(resubmit, { key: 'ArrowRight' });
      expect(pagerKeys).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', pager);
    }
  });

  it('keeps a grade that lands after Try again off the new attempt', async () => {
    let releaseGrade!: (result: unknown) => void;
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Question one?')).toBeTruthy();

    await act(async () => releaseGrade({ ok: true, status: 200, data: validGradeResponse() }));

    // The server's answer still lands in the record and the event queue…
    expect(mocks.restoreCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', {
      bestPct: 100,
      attempts: 2,
      passedAt: Date.parse(SERVER_PASSED_AT),
    });
    expect(mocks.recordLearningEvent).toHaveBeenCalledOnce();
    // …but the fresh attempt stays on its first, unanswered question.
    expect(screen.getByText('Question one?')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
  });

  it("keeps a newer pending attempt's record when an older grade lands late", async () => {
    let releaseAttempt1!: (result: unknown) => void;
    let releaseAttempt2!: (result: unknown) => void;
    mocks.gradeCheckpoint
      .mockReturnValueOnce(
        new Promise((resolve) => {
          releaseAttempt1 = resolve;
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          releaseAttempt2 = resolve;
        }),
      );
    mocks.storedRecord = { bestPct: 40, attempts: 1 };
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    mocks.storedRecord = { bestPct: 100, attempts: 2 };
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    answerAllCorrectly();
    mocks.storedRecord = { bestPct: 100, attempts: 3 };

    await act(async () =>
      releaseAttempt1({ ok: true, status: 200, data: { ...validGradeResponse(), attempts: 2 } }),
    );
    expect(mocks.restoreCheckpoint).not.toHaveBeenCalled();

    await act(async () =>
      releaseAttempt2({ ok: true, status: 200, data: { ...validGradeResponse(), attempts: 3 } }),
    );
    expect(mocks.restoreCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', {
      bestPct: 100,
      attempts: 3,
      passedAt: Date.parse(SERVER_PASSED_AT),
    });
  });

  it('drops a refused grade that lands after Try again', async () => {
    let releaseGrade!: (result: unknown) => void;
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await act(async () => releaseGrade({ ok: false, status: 500, error: 'server error' }));

    expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
      bestPct: 40,
      attempts: 1,
    });
    expect(mocks.pushToast).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
    expect(screen.getByText('Question one?')).toBeTruthy();
  });

  it('disables a failed attempt instead of resubmitting it under another account', async () => {
    setPlatformFetchAudience('user:a');
    mocks.gradeCheckpoint.mockResolvedValue({ ok: false, status: 500, error: 'server error' });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    const resubmit = await screen.findByRole('button', { name: 'Resubmit grade' });
    expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.restoreCheckpoint).toHaveBeenCalledOnce();

    setPlatformFetchAudience('user:b');
    fireEvent.click(resubmit);

    expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.restoreCheckpoint).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
    expect(screen.getByText('Question one?')).toBeTruthy();
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
  });

  it('allows a failed attempt to resubmit after the same account is reverified', async () => {
    setPlatformFetchAudience('user:a');
    mocks.gradeCheckpoint
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'server error' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: validGradeResponse() });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    const resubmit = await screen.findByRole('button', { name: 'Resubmit grade' });

    setPlatformFetchAudience('user:a');
    fireEvent.click(resubmit);

    await waitFor(() => expect(mocks.gradeCheckpoint).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', {
        bestPct: 100,
        attempts: 2,
        passedAt: Date.parse(SERVER_PASSED_AT),
      }),
    );
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ correct: true, scorePct: 100 }),
    );
  });

  it('reconciles the optimistic attempt to the exact server attempt count', async () => {
    mocks.storedRecord = { bestPct: 40, attempts: 5 };
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        checkpointId: 'graphs-checkpoint',
        correct: 3,
        total: 3,
        pct: 100,
        passed: true,
        bestPct: 100,
        attempts: 6,
        passedAt: SERVER_PASSED_AT,
        contentVersion: 'v1',
      },
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', {
        bestPct: 100,
        attempts: 6,
        passedAt: Date.parse(SERVER_PASSED_AT),
      }),
    );
  });

  it('retracts an optimistic pass when the authoritative grade failed', async () => {
    mocks.storedRecord = { bestPct: 40, attempts: 5 };
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        checkpointId: 'graphs-checkpoint',
        correct: 1,
        total: 3,
        pct: 33,
        passed: false,
        bestPct: 40,
        attempts: 6,
        passedAt: null,
        contentVersion: 'v1',
      },
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    await waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', {
        bestPct: 40,
        attempts: 6,
      }),
    );
    expect(screen.getByRole('status').textContent).toContain('1 of 3 correct');
    expect(screen.queryByRole('region', { name: 'Missed answer review' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry missed only' })).toBeNull();
    expect(mocks.recordLearningEvent).toHaveBeenCalledOnce();
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ correct: false, scorePct: 33 }),
    );
  });

  it('rolls back and fails a grade response for a different checkpoint', async () => {
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        checkpointId: 'other-checkpoint',
        correct: 3,
        total: 3,
        pct: 100,
        passed: true,
        bestPct: 100,
        attempts: 2,
        passedAt: SERVER_PASSED_AT,
        contentVersion: 'v1',
      },
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    await waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
        bestPct: 40,
        attempts: 1,
      }),
    );
    expect(mocks.restoreCheckpoint).not.toHaveBeenCalledWith('other-checkpoint', expect.anything());
    expect(await screen.findByRole('button', { name: 'Resubmit grade' })).toBeTruthy();
  });

  it('reloads the latest questions on a version conflict instead of offering Resubmit', async () => {
    // The editor republished while this attempt was open. The server refuses
    // before it grades or records anything.
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: false,
      status: 409,
      error: 'This checkpoint changed. Reopen it before submitting your answers.',
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({
        ...checkpoint,
        contentVersion: 'v2',
        questions: [
          {
            id: 'q-new',
            prompt: 'Updated question?',
            explain: 'New.',
            choices: [{ label: 'Right', correct: true }, { label: 'Wrong' }],
          },
        ],
      }),
    });
    answerAllCorrectly();

    // The learner gets the questions they would have been graded on, not a
    // Resubmit that could only be refused again.
    expect(await screen.findByText('Updated question?')).toBeTruthy();
    expect(screen.queryByText('Question one?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
    expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce();

    // Nothing was graded server-side, so nothing is left recorded here either.
    expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
      bestPct: 40,
      attempts: 1,
    });
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(mocks.pushToast).toHaveBeenCalledWith(expect.stringContaining('not graded'), 'info');
  });

  it('asks for no version when neither the checkpoint nor the item names one', async () => {
    // `Item` types the version as required; a catalog row that predates
    // versioning can still reach the surface without one.
    const unversionedItem = { ...item, contentVersion: undefined } as unknown as Item;
    const { contentVersion: _checkpointVersion, ...unversioned } = asApiCheckpoint();
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: unversioned,
    });
    mocks.gradeCheckpoint.mockReturnValue(new Promise(() => {}));
    render(<CheckpointSurface item={unversionedItem} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    expect(mocks.gradeCheckpoint).toHaveBeenCalledWith({
      checkpointId: 'graphs-checkpoint',
      answers: { q1: 'q1#0', q2: 'q2#1', q3: 'q3#0' },
    });
  });

  it('rolls back a grade computed against a different content version', async () => {
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...validGradeResponse(), contentVersion: 'v2' },
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    await waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
        bestPct: 40,
        attempts: 1,
      }),
    );
    expect(await screen.findByRole('button', { name: 'Resubmit grade' })).toBeTruthy();
  });

  it.each([
    ['a non-finite percentage', { pct: Number.NaN }],
    ['a fractional percentage', { pct: 99.5 }],
    ['a non-finite best percentage', { bestPct: Number.POSITIVE_INFINITY }],
    [
      'a fractional best percentage',
      { correct: 1, pct: 33, passed: false, bestPct: 40.5, passedAt: null },
    ],
    ['a best percentage below the attempt percentage', { bestPct: 99 }],
    ['zero attempts', { attempts: 0 }],
    ['more correct answers than total answers', { correct: 4 }],
    ['an unexpected question total', { correct: 2, total: 2 }],
    ['a pass flag inconsistent with the percentage', { passed: false }],
    ['an invalid pass timestamp', { passedAt: 'not-a-date' }],
    ['an RFC3339-overflow pass timestamp', { passedAt: '+010000-01-01T00:00:00.000Z' }],
    ['a missing pass timestamp', { passedAt: undefined }],
    [
      'a missing historical-pass timestamp',
      { correct: 1, pct: 33, passed: false, bestPct: 100, passedAt: null },
    ],
    [
      'a percentage inconsistent with the correct count',
      { correct: 0, total: 3, pct: 100, passed: true },
    ],
    ['duplicate correct-question ids', { correctQuestionIds: ['q1', 'q1', 'q3'] }],
    ['a foreign correct-question id', { correctQuestionIds: ['q1', 'q2', 'other'] }],
    ['an inconsistent correct-question id count', { correctQuestionIds: ['q1', 'q2'] }],
  ] satisfies Array<[string, Record<string, unknown>]>)(
    'rolls back a malformed successful grade with %s',
    async (_label, override) => {
      mocks.gradeCheckpoint.mockResolvedValue({
        ok: true,
        status: 200,
        data: { ...validGradeResponse(), ...override },
      });
      render(<CheckpointSurface item={item} />);
      await screen.findByText('Question one?');

      answerAllCorrectly();

      await waitFor(() =>
        expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
          bestPct: 40,
          attempts: 1,
        }),
      );
      expect(await screen.findByRole('button', { name: 'Resubmit grade' })).toBeTruthy();
      expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    },
  );

  it('keeps the optimistic record while offline', async () => {
    mocks.syncActive = false;
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    expect(mocks.gradeCheckpoint).not.toHaveBeenCalled();
    expect(mocks.restoreCheckpoint).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).toHaveBeenCalledOnce();
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ correct: true, scorePct: 100 }),
    );
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
  });

  it('keeps a guest’s answers for sign-in and never calls the unsaved pass a certificate', async () => {
    mocks.canSaveProgress = false;
    mocks.needsSignIn = true;
    mocks.auth = { configured: true, loading: false };
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...validGradeResponse(), attempts: 1, passedAt: null, saved: false },
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    expect(await screen.findByTestId('checkpoint-result-unsaved')).toBeTruthy();
    expect(screen.getByText('Not saved yet')).toBeTruthy();
    expect(screen.queryByText('Certificate')).toBeNull();
    expect(mocks.recordCheckpoint).not.toHaveBeenCalled();
    expect(mocks.keepGuestCheckpointAnswers).toHaveBeenCalledWith(
      expect.objectContaining({
        checkpointId: 'graphs-checkpoint',
        contentVersion: 'v1',
        pct: 100,
      }),
    );
    const kept = mocks.keepGuestCheckpointAnswers.mock.calls[0]?.[0] as { answers: object };
    expect(Object.keys(kept.answers).sort()).toEqual(['q1', 'q2', 'q3']);
  });

  it('labels a score the account never graded as unverified, not passed', async () => {
    mocks.unverified = true;
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    expect(screen.getByTestId('checkpoint-unverified').textContent).toContain(
      'Unverified — retake to save.',
    );
  });

  it('keeps a saved offline pass pending until the server grades it', async () => {
    mocks.syncActive = false;
    mocks.auth = { configured: true, loading: false };
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();

    expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
        bestPct: 40,
        attempts: 1,
      }),
    );
    expect(await screen.findByRole('button', { name: 'Resubmit grade' })).toBeTruthy();
    expect(screen.queryByText('Certificate')).toBeNull();
  });

  it('clears a local attempt when its grade result is invalidated by an account switch', async () => {
    let releaseGrade!: (result: {
      ok: false;
      status: number;
      error: string;
      reason: 'audience-changed';
    }) => void;
    setPlatformFetchAudience('user:a');
    mocks.storedRecord = null;
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    await vi.waitFor(() => expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce());
    expect(screen.getByRole('status').textContent).toContain('Passed Graphs checkpoint with 100%');
    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();

    mocks.recordCheckpoint.mockClear();
    setPlatformFetchAudience('user:b');
    await act(async () =>
      releaseGrade({
        ok: false,
        status: 0,
        error: 'Request audience changed',
        reason: 'audience-changed',
      }),
    );

    await screen.findByText('Question one?');
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
    expect((screen.getByRole('radio', { name: 'Answer one' }) as HTMLInputElement).checked).toBe(
      false,
    );
    expect(mocks.recordCheckpoint).not.toHaveBeenCalled();
    expect(mocks.restoreCheckpoint).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(screen.queryByText('Grading checkpoint')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resubmit grade' })).toBeNull();
  });

  it('rolls back an ordinary status-zero grade failure without relying on its message', async () => {
    let releaseGrade!: (result: { ok: false; status: number; error: string }) => void;
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    await act(async () =>
      releaseGrade({ ok: false, status: 0, error: 'socket closed unexpectedly' }),
    );

    await vi.waitFor(() =>
      expect(mocks.restoreCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', {
        bestPct: 40,
        attempts: 1,
      }),
    );
    expect(await screen.findByRole('button', { name: 'Resubmit grade' })).toBeTruthy();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
  });

  it('keeps pagination, progress, and selected answers synchronized', async () => {
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    expect((screen.getByRole('button', { name: 'First' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.queryByText('the sound rationale')).toBeNull();
    expect(screen.queryByText('a tempting distractor')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    expect(screen.getByText('the sound rationale')).toBeTruthy();
    expect(screen.getByText('a tempting distractor')).toBeTruthy();
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Question two?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect((screen.getByRole('radio', { name: /Answer one/ }) as HTMLInputElement).checked).toBe(
      true,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Go to question 3' }));
    expect(screen.getByText('Question three?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'First' }));
    expect(screen.getByText('Question one?')).toBeTruthy();
  });

  it('submits one persisted attempt only after every question is answered', async () => {
    mocks.syncActive = false;
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    const submit = screen.getByRole('button', { name: 'Submit checkpoint' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    expect((submit as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(submit);

    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.recordCheckpoint).toHaveBeenCalledWith('graphs-checkpoint', 100, 100);
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: 'graphs-checkpoint',
        source: 'checkpoint',
        scorePct: 100,
        correct: true,
      }),
    );
    expect(screen.getByRole('status').textContent).toContain('Passed Graphs checkpoint with 100%');

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(mocks.backToBrowse).toHaveBeenCalledOnce();
  });

  it('resets every answer before a retry', async () => {
    mocks.syncActive = false;
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    fireEvent.click(screen.getByRole('radio', { name: 'Wrong one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Wrong two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Wrong three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('Question one?')).toBeTruthy();
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
    expect((screen.getByRole('radio', { name: 'Wrong one' }) as HTMLInputElement).checked).toBe(
      false,
    );
  });

  it('explains missed answers and retries only the unresolved questions', async () => {
    mocks.syncActive = false;
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    fireEvent.click(screen.getByRole('radio', { name: 'Wrong one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    expect(screen.getByRole('region', { name: 'Missed answer review' }).textContent).toContain(
      'One.',
    );
    expect(screen.getByText(/Your answer:/).textContent).toContain('Wrong one');

    expect(mocks.recordCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', 66, 100);

    fireEvent.click(screen.getByRole('button', { name: 'Retry missed only' }));
    expect(screen.getByText('Question one?')).toBeTruthy();
    expect(screen.queryByText('Question two?')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    // The review revealed the best answer, so the repair round is practice only.
    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.recordLearningEvent).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toContain('Cleared Graphs checkpoint with 100%');
    expect(screen.getByText('Practice complete')).toBeTruthy();
    expect(screen.queryByText('Certificate')).toBeNull();
  });

  it('keeps the locally scored breakdown when the grade response omits it', async () => {
    // The server grades the attempt but its response carries the score only, so
    // a 100% pass must not come back listing every question as missed.
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        checkpointId: 'graphs-checkpoint',
        correct: 3,
        total: 3,
        pct: 100,
        passed: true,
        bestPct: 100,
        attempts: 1,
        passedAt: SERVER_PASSED_AT,
        contentVersion: 'v1',
      },
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    answerAllCorrectly();
    await waitFor(() => expect(mocks.restoreCheckpoint).toHaveBeenCalledOnce());
    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();

    expect(screen.queryByRole('region', { name: 'Missed answer review' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry missed only' })).toBeNull();
  });

  it('does not grade a missed-only retry after the review revealed the answers', async () => {
    mocks.gradeCheckpoint.mockReturnValue(new Promise(() => {}));
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    fireEvent.click(screen.getByRole('radio', { name: 'Wrong one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    expect(screen.getByRole('region', { name: 'Missed answer review' }).textContent).toContain(
      'Best answer: Answer one',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry missed only' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    // Copying the revealed key must not post a passing whole attempt.
    expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();
    expect(screen.queryByText('Certificate')).toBeNull();
  });

  it('fails closed when the checkpoint API is unreachable', async () => {
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: false,
      status: 0,
      error: 'Network request failed',
    });

    render(<CheckpointSurface item={item} />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Checkpoint could not be refreshed',
    );
    expect(screen.queryByText('Loading checkpoint')).toBeNull();
  });

  it('starts a clean session when the checkpoint item changes', async () => {
    const { rerender } = render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));

    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({
        ...checkpoint,
        id: 'arrays-checkpoint',
        title: 'Arrays checkpoint',
        questions: [
          {
            id: 'arrays-q1',
            prompt: 'Fresh question?',
            explain: 'Fresh.',
            choices: [{ label: 'Fresh answer', correct: true }, { label: 'Fresh wrong' }],
          },
        ],
      }),
    });
    rerender(<CheckpointSurface item={{ ...item, id: 'arrays-checkpoint' }} />);

    expect(await screen.findByText('Fresh question?')).toBeTruthy();
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
  });

  it('starts a clean session when the same checkpoint publishes a new content version', async () => {
    const { rerender } = render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('1');

    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({
        ...checkpoint,
        title: 'Graphs checkpoint v2',
        contentVersion: 'v2',
      }),
    });
    rerender(<CheckpointSurface item={{ ...item, contentVersion: 'v2' }} />);

    await screen.findByText('Graphs checkpoint v2');
    expect(mocks.pullContentCheckpointResult).toHaveBeenCalledTimes(2);
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
    expect((screen.getByRole('radio', { name: 'Answer one' }) as HTMLInputElement).checked).toBe(
      false,
    );
  });

  it('does not reuse an older cached checkpoint after a versioned unmount and remount', async () => {
    const first = render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    first.unmount();

    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({
        ...checkpoint,
        title: 'Graphs checkpoint v2',
        contentVersion: 'v2',
      }),
    });
    render(<CheckpointSurface item={{ ...item, contentVersion: 'v2' }} />);

    expect(await screen.findByText('Graphs checkpoint v2')).toBeTruthy();
    expect(mocks.pullContentCheckpointResult).toHaveBeenCalledTimes(2);
  });

  it('renders safe recovery states for missing or empty checkpoints', async () => {
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: null,
    });
    const { rerender } = render(<CheckpointSurface item={item} />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Checkpoint could not be refreshed',
    );

    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({ ...checkpoint, id: 'empty-checkpoint', questions: [] }),
    });
    rerender(<CheckpointSurface item={{ ...item, id: 'empty-checkpoint' }} />);
    expect(await screen.findByText('No questions available')).toBeTruthy();

    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asApiCheckpoint({
        ...checkpoint,
        id: 'invalid-checkpoint',
        questions: [{ ...checkpoint.questions[0]!, choices: [{ label: 'Only choice' }] }],
      }),
    });
    rerender(<CheckpointSurface item={{ ...item, id: 'invalid-checkpoint' }} />);
    expect(await screen.findByText('Checkpoint needs attention')).toBeTruthy();
    expect(mocks.recordCheckpoint).not.toHaveBeenCalled();
  });

  it('uses the latest published checkpoint without a frontend rebuild', async () => {
    mocks.gradeCheckpoint.mockReturnValue(new Promise(() => {}));
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'graphs-checkpoint',
        courseId: 'graphs',
        title: 'Published graphs checkpoint',
        passPct: 75,
        contentVersion: 'v9',
        questions: [
          {
            id: 'published-q1',
            prompt: 'Published question?',
            explain: 'Published explanation.',
            choices: [
              { id: 'published-correct', label: 'Published answer', isCorrect: true },
              { id: 'published-wrong', label: 'Published distractor' },
            ],
          },
        ],
      },
    });

    render(<CheckpointSurface item={item} />);

    expect(await screen.findByText('Published question?')).toBeTruthy();
    expect(screen.queryByText('Question one?')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Published answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));
    // The version asked for is the one on the questions shown (v9), not the
    // catalog row's (v1): that is what the learner actually answered.
    expect(mocks.gradeCheckpoint).toHaveBeenCalledWith({
      checkpointId: 'graphs-checkpoint',
      answers: { 'published-q1': 'published-correct' },
      expectedContentVersion: 'v9',
    });
  });

  it('renders a server-redacted checkpoint and submits choice ids for authoritative grading', async () => {
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        checkpointId: 'graphs-checkpoint',
        correct: 3,
        total: 3,
        pct: 100,
        passed: true,
        bestPct: 100,
        attempts: 1,
        passedAt: SERVER_PASSED_AT,
        contentVersion: 'v1',
        correctQuestionIds: ['q1', 'q2', 'q3'],
      },
    });

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    expect(screen.queryByText('Checkpoint needs attention')).toBeNull();

    answerAllCorrectly();
    await waitFor(() => expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce());
    expect(mocks.gradeCheckpoint).toHaveBeenCalledWith({
      checkpointId: 'graphs-checkpoint',
      answers: { q1: 'q1#0', q2: 'q2#1', q3: 'q3#0' },
      expectedContentVersion: 'v1',
    });
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Passed Graphs checkpoint with 100%',
      ),
    );
  });

  it('shows an aggregate redacted pass without inventing a missed-answer breakdown', async () => {
    let releaseGrade!: (value: ReturnType<typeof validGradeResponse>) => void;
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = (data) => resolve({ ok: true, status: 200, data });
      }),
    );

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();

    expect(screen.getByRole('status').textContent).toContain('Grading checkpoint');
    expect(screen.queryByText('0%')).toBeNull();
    expect(mocks.recordCheckpoint).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();

    releaseGrade(validGradeResponse());
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Passed Graphs checkpoint with 100%',
      ),
    );
    expect(screen.queryByRole('region', { name: 'Missed answer review' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry missed only' })).toBeNull();
    expect(screen.queryByText('Content needs correction')).toBeNull();
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ correct: true, scorePct: 100 }),
    );
  });

  it('clears a redacted grading spinner when the request audience changes', async () => {
    let releaseGrade!: (result: {
      ok: false;
      status: number;
      error: string;
      reason: 'audience-changed';
    }) => void;
    setPlatformFetchAudience('user:a');
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockReturnValue(
      new Promise((resolve) => {
        releaseGrade = resolve;
      }),
    );

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();
    expect(screen.getByRole('status').textContent).toContain('Grading checkpoint');

    setPlatformFetchAudience('user:b');
    await act(async () =>
      releaseGrade({
        ok: false,
        status: 0,
        error: 'Request audience changed',
        reason: 'audience-changed',
      }),
    );

    await screen.findByText('Question one?');
    expect(
      screen
        .getByRole('progressbar', { name: 'Checkpoint progress' })
        .getAttribute('aria-valuenow'),
    ).toBe('0');
    expect(screen.queryByText('Grading checkpoint')).toBeNull();
    expect(mocks.recordCheckpoint).not.toHaveBeenCalled();
    expect(mocks.restoreCheckpoint).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
  });

  it('shows an aggregate redacted failure without inventing which answers were missed', async () => {
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        checkpointId: 'graphs-checkpoint',
        correct: 1,
        total: 3,
        pct: 33,
        passed: false,
        bestPct: 40,
        attempts: 2,
        passedAt: null,
        contentVersion: 'v1',
      },
    });

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('1 of 3 correct'));
    expect(screen.queryByRole('region', { name: 'Missed answer review' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry missed only' })).toBeNull();
    expect(screen.queryByText('Content needs correction')).toBeNull();
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ correct: false, scorePct: 33 }),
    );
  });

  it('says how long to wait after a 429 and that grading is down on a 503', async () => {
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: false,
      status: 429,
      error: 'too many checkpoint attempts, try again shortly',
      retryAfterMs: 7_000,
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();

    expect((await screen.findByRole('alert')).textContent).toContain('Wait 7 seconds');
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'grading unavailable',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit grade' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Grading is unavailable right now'),
    );
  });

  it('shows a pass/fail grade as a verdict, not as its masked counts', async () => {
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...validGradeResponse(),
        correct: 0,
        pct: 0,
        passed: false,
        bestPct: 0,
        attempts: 1,
        passedAt: undefined,
        saved: true,
        scoring: 'pass_fail',
      },
    });
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Not passed'));
    expect(screen.getByRole('status').textContent).not.toContain('0 of 3');
    expect(screen.getByRole('status').textContent).not.toContain('0%');
  });

  it('grades a free redacted checkpoint without saving the attempt', async () => {
    mocks.syncActive = false;
    mocks.canSaveProgress = false;
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Checkpoint could not be graded',
    );
    expect(screen.queryByText('Content needs correction')).toBeNull();
    expect(mocks.recordCheckpoint).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(mocks.gradeCheckpoint).toHaveBeenCalledOnce();

    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: validGradeResponse(),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit grade' }));

    await waitFor(() => expect(mocks.gradeCheckpoint).toHaveBeenCalledTimes(2));
    expect(mocks.gradeCheckpoint).toHaveBeenCalledWith({
      checkpointId: 'graphs-checkpoint',
      answers: { q1: 'q1#0', q2: 'q2#1', q3: 'q3#0' },
      expectedContentVersion: 'v1',
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Passed Graphs checkpoint with 100%',
    );
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
  });

  it('grades guest Pattern Quests through practice verdicts and reviews only misses', async () => {
    mocks.syncActive = false;
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asPatternQuestApiCheckpoint(),
    });
    const correctChoiceIds: Record<string, string> = { q1: 'q1-0', q2: 'q2-1', q3: 'q3-0' };
    mocks.checkPatternQuestAnswer.mockImplementation(
      async (_id: string, answer: { questionId: string; choiceId: string }) => ({
        ok: true,
        status: 200,
        data: {
          correct: answer.choiceId === correctChoiceIds[answer.questionId],
          correctChoiceId: correctChoiceIds[answer.questionId],
          explain: `Server explanation for ${answer.questionId}.`,
          contentVersion: 'v1',
        },
      }),
    );

    render(<CheckpointSurface item={{ ...item, id: 'graphs-pattern-quest' }} />);
    await screen.findByText('Question one?');
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Wrong two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    const review = await screen.findByRole('region', { name: 'Missed answer review' });
    expect(review.textContent).toContain('Best answer: Answer two');
    expect(review.textContent).toContain('Server explanation for q2.');
    expect(review.textContent).not.toContain('Content needs correction');
    expect(mocks.recordCheckpoint).toHaveBeenCalledWith('graphs-pattern-quest', 66, 100);
    expect(mocks.gradeCheckpoint).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Retry missed only' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    await waitFor(() => expect(screen.getByText('Practice complete')).toBeTruthy());
    expect(screen.queryByText('Certificate')).toBeNull();
    // The verdicts revealed the answer, so the repair round is scored here only.
    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.checkPatternQuestAnswer).toHaveBeenCalledTimes(3);
  });

  it('keeps guest answers and progress unchanged when grading fails, then retries', async () => {
    mocks.syncActive = false;
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asPatternQuestApiCheckpoint(),
    });
    mocks.checkPatternQuestAnswer.mockResolvedValue({ ok: false, status: 503, error: 'offline' });

    render(<CheckpointSurface item={{ ...item, id: 'graphs-pattern-quest' }} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Pattern Quest could not be graded',
    );
    expect(mocks.recordCheckpoint).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();

    const correctChoiceIds: Record<string, string> = { q1: 'q1-0', q2: 'q2-1', q3: 'q3-0' };
    mocks.checkPatternQuestAnswer.mockImplementation(
      async (_id: string, answer: { questionId: string }) => ({
        ok: true,
        status: 200,
        data: {
          correct: true,
          correctChoiceId: correctChoiceIds[answer.questionId],
          explain: 'Server explanation.',
          contentVersion: 'v1',
        },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry grading' }));

    await waitFor(() => expect(screen.getByText('Practice complete')).toBeTruthy());
    expect(mocks.recordCheckpoint).toHaveBeenCalledOnce();
    expect(mocks.gradeCheckpoint).not.toHaveBeenCalled();
  });

  it('uses practice verdicts for a signed-in Pattern Quest draw', async () => {
    mocks.syncActive = true;
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asPatternQuestApiCheckpoint(),
    });
    const correctChoiceIds: Record<string, string> = { q1: 'q1-0', q2: 'q2-1', q3: 'q3-0' };
    mocks.checkPatternQuestAnswer.mockImplementation(
      async (_id: string, answer: { questionId: string }) => ({
        ok: true,
        status: 200,
        data: {
          correct: true,
          correctChoiceId: correctChoiceIds[answer.questionId],
          explain: 'Server explanation.',
          contentVersion: 'v1',
        },
      }),
    );

    render(<CheckpointSurface item={{ ...item, id: 'graphs-pattern-quest' }} />);
    await screen.findByText('Question one?');
    answerAllCorrectly();

    await waitFor(() => expect(screen.getByText('Practice complete')).toBeTruthy());
    expect(mocks.checkPatternQuestAnswer).toHaveBeenCalledTimes(3);
    expect(mocks.gradeCheckpoint).not.toHaveBeenCalled();
    expect(mocks.recordCheckpoint).toHaveBeenCalledWith('graphs-pattern-quest', 100, 100);
  });

  it.each([401, 402, 404])('never falls back for authoritative HTTP %s', async (status) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: false,
      status,
      error: 'Published checkpoint not found',
    });

    render(<CheckpointSurface item={item} />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Checkpoint could not be refreshed',
    );
    expect(screen.queryByText('Question one?')).toBeNull();
  });

  it('does not reveal bundled questions when the service is unreachable', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: false,
      status: 0,
      error: 'Network request failed',
    });

    render(<CheckpointSurface item={item} />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Checkpoint could not be refreshed',
    );
    expect(screen.queryByText('Question one?')).toBeNull();
  });

  it('does not silently replace a failed online API request with bundled questions', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'Catalog unavailable',
    });

    render(<CheckpointSurface item={item} />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Checkpoint could not be refreshed',
    );
    expect(screen.queryByText('Question one?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry checkpoint' }));
    await waitFor(() => expect(mocks.pullContentCheckpointResult).toHaveBeenCalledTimes(2));
  });

  it('does not let a late failure from a superseded attempt overwrite a newer server-verified pass', async () => {
    let releaseAttempt1!: (result: unknown) => void;
    let releaseAttempt2!: (result: unknown) => void;
    mocks.gradeCheckpoint
      .mockReturnValueOnce(
        new Promise((resolve) => {
          releaseAttempt1 = resolve;
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          releaseAttempt2 = resolve;
        }),
      );

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    // Attempt 1 submitted (optimistic write changes store while request is in flight)
    answerAllCorrectly();
    mocks.storedRecord = { bestPct: 100, attempts: 2 };

    // Learner clicks Try again and submits Attempt 2
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    answerAllCorrectly();

    // Attempt 2 succeeds on the server first
    await act(async () =>
      releaseAttempt2({
        ok: true,
        status: 200,
        data: validGradeResponse(),
      }),
    );
    expect(mocks.restoreCheckpoint).toHaveBeenLastCalledWith('graphs-checkpoint', {
      bestPct: 100,
      attempts: 2,
      passedAt: Date.parse(SERVER_PASSED_AT),
    });

    // Attempt 1's slow request now fails — it must not roll the store back over Attempt 2
    mocks.restoreCheckpoint.mockClear();
    await act(async () => releaseAttempt1({ ok: false, status: 500, error: 'gateway timeout' }));
    expect(mocks.restoreCheckpoint).not.toHaveBeenCalled();
  });

  it('omits Best answer instead of displaying Content needs correction on server-redacted missed items', async () => {
    mocks.pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: asRedactedApiCheckpoint(),
    });
    mocks.gradeCheckpoint.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...validGradeResponse(),
        correct: 1,
        pct: 33,
        passed: false,
        bestPct: 40,
        passedAt: null,
        correctQuestionIds: ['q1'],
      },
    });

    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Wrong two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Wrong three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    const review = await screen.findByRole('region', { name: 'Missed answer review' });
    expect(review.textContent).toContain('Wrong two');
    expect(review.textContent).not.toContain('Best answer:');
    expect(review.textContent).not.toContain('Content needs correction');
  });

  it('flags and advances, jumps back to an answer and clears it before submission', async () => {
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Flag and continue' }));
    expect(screen.getByText('Question two?')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Go to question 1, answered, flagged' }),
    ).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Jump to question' }), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear answer' }));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Answer one' }).checked).toBe(false);
    expect(screen.getByRole('button', { name: 'Go to question 1, flagged' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByText('Question one?'));
  });

  it('wraps to skipped questions and returns to the final page without submitting', async () => {
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');
    fireEvent.click(screen.getByRole('button', { name: 'Next unanswered' }));
    expect(document.activeElement).toBe(screen.getByText('Question two?'));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next unanswered' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Submit checkpoint' }).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next unanswered' }));
    expect(document.activeElement).toBe(screen.getByText('Question one?'));
    expect(screen.queryByRole('button', { name: 'Next unanswered' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to final question' }));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Answer three/ }).checked).toBe(
      true,
    );
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Submit checkpoint' }).disabled,
    ).toBe(false);
  });

  it('supports flagging questions for review, jumping to flagged items, and toggling full post-attempt review', async () => {
    render(<CheckpointSurface item={item} />);
    await screen.findByText('Question one?');

    const flagBtn = screen.getByTestId('checkpoint-flag-toggle');
    expect(flagBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(flagBtn);
    expect(flagBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Go to question 1, flagged' })).toBeTruthy();
    expect(screen.getByTestId('checkpoint-jump-flagged').textContent).toContain(
      'Jump to flagged (1)',
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Answer one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Question two?')).toBeTruthy();

    fireEvent.click(screen.getByTestId('checkpoint-jump-flagged'));
    expect(screen.getByText('Question one?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Wrong two' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Answer three' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit checkpoint' }));

    const filterBtn = await screen.findByTestId('checkpoint-review-filter');
    expect(filterBtn.textContent).toContain('Show all (3)');
    fireEvent.click(filterBtn);
    expect(filterBtn.textContent).toContain('Missed only (1)');
    const review = screen.getByRole('region', { name: 'Missed answer review' });
    expect(review.textContent).toContain('Question one?');
  });
});
