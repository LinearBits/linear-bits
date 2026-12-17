/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Item } from '@/content';
import { resetAiCoachPreferencesForTests, setAiCoachOptIn } from '@/store/study/aiCoachPreferences';

const requestLearningAi = vi.hoisted(() => vi.fn());
const createMistakeJournalEntry = vi.hoisted(() =>
  vi.fn(async () => ({ ok: true, status: 201, data: {} })),
);
const access = vi.hoisted(() => ({
  canMark: true,
  needsSignIn: false,
  accountScope: 'learner-a:1',
  accountId: 'learner-a',
  verifiedAccountId: 'learner-a' as string | null,
  accountBlocked: false,
  requireAccount: vi.fn(() => true),
}));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

const quota = vi.hoisted(() => ({
  aiAllowed: false,
  loading: false,
  errored: false,
  ready: true,
  refresh: vi.fn(async () => undefined),
}));
vi.mock('@/surfaces/learning/learn/premium/useRunQuota', () => ({
  useRunQuota: () => quota,
}));

vi.mock('@/platform/api/learningMistakeApi', () => ({
  createMistakeJournalEntry,
}));

vi.mock('@/platform/api/learningAi', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/learningAi')>(
    '@/platform/api/learningAi',
  );
  return { ...actual, requestLearningAi };
});

import { AiCoachPanelLive as AiCoachPanel } from './AiCoachPanel.live';

const item: Item = {
  id: 'two-sum',
  kind: 'problem',
  pluginId: 'two-sum',
  title: 'Two Sum',
  tags: ['array'],
  status: 'todo',
  prereqs: [],
  courseId: 'arrays',
  topicId: 'searching',
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: ['hash-map'],
  learningObjectives: ['Maintain a map of values already seen.'],
  contentVersion: '1',
};

const deepDiveModes = [
  ['concept_explanation', 'Explain simply'],
  ['worked_example', 'Walk through an example'],
  ['invariant_check', 'Find the invariant'],
  ['edge_case_probe', 'Explore edge cases'],
  ['complexity_coach', 'Reason about complexity'],
  ['approach_compare', 'Compare approaches'],
  ['debug_strategy', 'Plan a debug pass'],
  ['recall_drill', 'Recall drill'],
  ['teach_back', 'Teach it back'],
  ['study_plan', 'Next study steps'],
] as const;

describe('AiCoachPanel', () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    localStorage.clear();
    resetAiCoachPreferencesForTests();
    requestLearningAi.mockReset();
    access.canMark = true;
    access.needsSignIn = false;
    access.accountScope = 'learner-a:1';
    access.accountId = 'learner-a';
    access.verifiedAccountId = 'learner-a';
    access.accountBlocked = false;
    quota.aiAllowed = false;
    quota.loading = false;
    quota.errored = false;
    quota.ready = true;
    quota.refresh.mockClear();
    access.requireAccount.mockReset();
    access.requireAccount.mockReturnValue(true);
    requestLearningAi.mockImplementation(async (request) => ({
      contractVersion: 1,
      requestId: request.requestId,
      mode: request.mode,
      text:
        request.mode === 'socratic_hint'
          ? `Guided hint ${request.hintLevel}`
          : `Guidance for ${request.mode}`,
      citations: [
        { id: 'published-item', title: 'Published lesson', url: 'https://learn.test/item' },
      ],
      fallback: false,
      policyVersion: 'learning-ai-v1',
      canPublish: false,
      canCertifyMastery: false,
      canGradeHighStakes: false,
      quotaRemaining: 7,
      audit: {
        policyVersion: 'learning-ai-v1',
        provider: 'test-provider',
        requestedAt: '2026-07-23T12:00:00.000Z',
      },
    }));
  });

  it('is on by default but sends nothing until the learner acts', async () => {
    render(<AiCoachPanel item={item} context="lesson" />);

    expect(screen.getByRole('button', { name: 'Quiz me' })).toBeTruthy();
    expect(requestLearningAi).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(screen.getByText('AI Coach is off')).toBeTruthy();
    expect(screen.getByText(/code, notes, and reflections are never sent/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enable' }));
    expect(await screen.findByRole('button', { name: 'Quiz me' })).toBeTruthy();
    expect(requestLearningAi).not.toHaveBeenCalled();
  });

  it('shows answers inside the coach when it already floats in a panel', async () => {
    const { container } = render(<AiCoachPanel item={item} context="lesson" inlineAnswer />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    const answer = await screen.findByText('Guidance for quiz_me');
    const region = answer.closest('.ai-coach__popover');
    expect(region?.classList.contains('ai-coach__popover--inline')).toBe(true);
    expect(region?.getAttribute('role')).toBe('region');
    expect(container.querySelector('.ai-coach')?.contains(region ?? null)).toBe(true);
    expect(document.activeElement).toBe(region);

    fireEvent.keyDown(region!, { key: 'Escape' });
    expect(screen.queryByText('Guidance for quiz_me')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quiz me' }));
  });

  it('waits for verified identity before activating cloud coaching for a Free learner', async () => {
    access.accountBlocked = true;
    access.verifiedAccountId = null;
    access.canMark = false;
    quota.aiAllowed = true;
    const view = render(<AiCoachPanel item={item} context="lesson" />);
    expect(screen.getByText('AI Coach is off')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enable' }).hasAttribute('disabled')).toBe(true);
    expect(requestLearningAi).not.toHaveBeenCalled();

    access.accountBlocked = false;
    access.verifiedAccountId = 'learner-a';
    view.rerender(<AiCoachPanel item={item} context="lesson" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(requestLearningAi.mock.calls[0]?.[0]).toMatchObject({ optIn: true });
  });

  it('does not activate cloud coaching for an anonymous guest', () => {
    access.accountId = 'guest-id';
    access.verifiedAccountId = null;
    access.needsSignIn = true;
    access.canMark = false;
    access.requireAccount.mockReturnValue(false);
    render(<AiCoachPanel item={item} context="lesson" />);
    expect(screen.getByText('AI Coach is off')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enable' }));
    expect(access.requireAccount).toHaveBeenCalledTimes(1);
    expect(requestLearningAi).not.toHaveBeenCalled();
  });

  it('clears a prior answer when account verification becomes unavailable', async () => {
    const view = render(<AiCoachPanel item={item} context="lesson" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    await screen.findByText('Guidance for quiz_me');

    access.accountBlocked = true;
    access.verifiedAccountId = null;
    view.rerender(<AiCoachPanel item={item} context="lesson" />);
    expect(screen.getByText('AI Coach is off')).toBeTruthy();
    expect(screen.queryByText('Guidance for quiz_me')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Saved AI Coach guidance' })).toBeNull();
  });

  it.each(deepDiveModes)('requests %s from the grounded coach menu', async (mode, label) => {
    render(<AiCoachPanel item={item} context="problem" />);
    fireEvent.click(screen.getByText('More ways to learn'));
    fireEvent.click(screen.getByRole('button', { name: label }));

    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(requestLearningAi.mock.calls[0]?.[0]).toMatchObject({
      mode,
      itemId: item.id,
      optIn: true,
    });
    expect(await screen.findByText(`Guidance for ${mode}`)).toBeTruthy();
  });

  it('shows only study actions relevant to a lesson', () => {
    render(<AiCoachPanel item={item} context="lesson" />);
    fireEvent.click(screen.getByText('More ways to learn'));

    expect(screen.getByRole('button', { name: 'Explain simply' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recall drill' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Plan a debug pass' })).toBeNull();
  });

  it('grounds a debug plan in aggregate test evidence without sending code', async () => {
    render(
      <AiCoachPanel
        item={item}
        context="problem"
        testEvidence={{ passed: 1, total: 3, latest: 'failed' }}
      />,
    );
    fireEvent.click(screen.getByText('More ways to learn'));
    fireEvent.click(screen.getByRole('button', { name: 'Plan a debug pass' }));

    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(requestLearningAi.mock.calls[0]?.[0]).toMatchObject({
      mode: 'debug_strategy',
      prompt:
        'Canonical test summary: 1 of 3 passed; latest status failed. Give test-grounded guidance without requesting or reconstructing source code.',
    });
  });

  it('requires sign-in before enabling or requesting live coaching', async () => {
    setAiCoachOptIn('learner-a', false);
    access.canMark = false;
    access.needsSignIn = true;
    access.requireAccount.mockReturnValue(false);
    const { rerender } = render(<AiCoachPanel item={item} context="lesson" />);

    fireEvent.click(screen.getByRole('button', { name: 'Enable' }));
    expect(access.requireAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByText('AI Coach is off')).toBeTruthy();

    setAiCoachOptIn('learner-a', true);
    rerender(<AiCoachPanel item={item} context="lesson" />);
    expect(screen.getByText('Sign in to use AI Coach.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    expect(access.requireAccount).toHaveBeenCalledTimes(2);
    expect(requestLearningAi).not.toHaveBeenCalled();
  });

  it('opens for a Free member when the operator offers an AI coach taster', async () => {
    access.canMark = false;
    quota.aiAllowed = true;
    setAiCoachOptIn('learner-a', true);
    render(<AiCoachPanel item={item} context="lesson" />);

    expect(screen.queryByText('Get Pro to use AI Coach.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(access.requireAccount).not.toHaveBeenCalled();
  });

  it('unlocks Socratic hints one level at a time', async () => {
    setAiCoachOptIn('learner-a', true);
    render(<AiCoachPanel item={item} context="problem" />);

    fireEvent.click(screen.getByRole('button', { name: 'First hint' }));
    expect(await screen.findByRole('dialog', { name: /hint|socratic/i })).toBeTruthy();
    await screen.findByText('Guided hint 1');
    expect(requestLearningAi.mock.calls[0]?.[0]).toMatchObject({
      mode: 'socratic_hint',
      hintLevel: 1,
      optIn: true,
      itemId: 'two-sum',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next hint · 2/3' }));
    await screen.findByText('Guided hint 2');
    expect(requestLearningAi.mock.calls[1]?.[0]).toMatchObject({
      mode: 'socratic_hint',
      hintLevel: 2,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next hint · 3/3' }));
    await screen.findByText('Guided hint 3');
    expect(screen.getByRole('button', { name: 'Hint ladder complete' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('regenerating a hint replaces that rung instead of climbing the ladder', async () => {
    setAiCoachOptIn('learner-a', true);
    let regenerated = 0;
    const cloudResponse = requestLearningAi.getMockImplementation()!;
    requestLearningAi.mockImplementation(async (request) => {
      const result = await cloudResponse(request);
      return request.forceRefresh
        ? { ...result, text: `Fresh hint ${request.hintLevel} #${++regenerated}` }
        : result;
    });
    render(<AiCoachPanel item={item} context="problem" />);

    fireEvent.click(screen.getByRole('button', { name: 'First hint' }));
    await screen.findByText('Guided hint 1');
    fireEvent.click(screen.getByRole('button', { name: /Generate a new answer/ }));
    await screen.findByText('Fresh hint 1 #1');
    expect(requestLearningAi.mock.calls[1]?.[0]).toMatchObject({
      mode: 'socratic_hint',
      hintLevel: 1,
      forceRefresh: true,
    });
    expect(screen.queryByText('Guided hint 1')).toBeNull();
    expect(screen.queryByText('Hint 2')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Close coach response' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next hint · 2/3' }));
    await screen.findByText('Guided hint 2');
    expect(requestLearningAi.mock.calls[2]?.[0].hintLevel).toBe(2);
  });

  it('does not carry a typed learner note over to the next item', async () => {
    setAiCoachOptIn('learner-a', true);
    const view = render(<AiCoachPanel item={item} context="problem" />);
    fireEvent.click(screen.getByText('More ways to learn'));
    fireEvent.change(screen.getByLabelText(/Your explanation or question/i), {
      target: { value: 'My reasoning about Two Sum' },
    });

    const next: Item = { ...item, id: 'three-sum', pluginId: 'three-sum', title: '3Sum' };
    view.rerender(<AiCoachPanel item={next} context="problem" />);
    expect((screen.getByLabelText(/Your explanation or question/i) as HTMLInputElement).value).toBe(
      '',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Teach it back' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(requestLearningAi.mock.calls[0]?.[0].prompt ?? '').not.toContain('Two Sum');
  });

  it('retries the same hint level after local fallback', async () => {
    setAiCoachOptIn('learner-a', true);
    const cloudResponse = requestLearningAi.getMockImplementation()!;
    requestLearningAi.mockImplementationOnce(async (request) => ({
      ...(await cloudResponse(request)),
      text: 'Local guidance while the cloud is unavailable',
      fallback: true,
      fallbackReason: 'unavailable',
    }));
    render(<AiCoachPanel item={item} context="problem" />);

    fireEvent.click(screen.getByRole('button', { name: 'First hint' }));
    await screen.findByText('Local guidance while the cloud is unavailable');
    expect(screen.getByRole('button', { name: 'First hint' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'First hint' }));
    await screen.findByText('Guided hint 1');
    expect(requestLearningAi.mock.calls[1]?.[0].hintLevel).toBe(1);
    expect(screen.getByRole('button', { name: 'Next hint · 2/3' })).toBeTruthy();
  });

  it('focuses the response dialog and returns focus to its trigger on Escape', async () => {
    setAiCoachOptIn('learner-a', true);
    render(<AiCoachPanel item={item} context="lesson" />);
    const trigger = screen.getByRole('button', { name: 'Quiz me' });

    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: /retrieval question/i });
    await waitFor(() => expect(document.activeElement).toBe(dialog));

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it('shows citations, quota, audit metadata, and revocable consent', async () => {
    setAiCoachOptIn('learner-a', true);
    render(<AiCoachPanel item={item} context="lesson" />);

    fireEvent.click(screen.getByRole('button', { name: 'Review brief' }));
    const dialog = await screen.findByRole('dialog', { name: /review brief/i });
    expect(dialog).toBeTruthy();
    await screen.findByText('Guidance for review_brief');

    expect(screen.getByRole('link', { name: 'Published lesson' }).getAttribute('href')).toBe(
      'https://learn.test/item',
    );
    expect(screen.getByText('test-provider')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    await waitFor(() => expect(quota.refresh).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Close coach response' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /review brief/i })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'View recent guidance' }));
    expect(await screen.findByText('Guidance for review_brief')).toBeTruthy();
    expect(requestLearningAi).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(await screen.findByText('AI Coach is off')).toBeTruthy();
  });

  it('offers an explicit retry when cloud guidance falls back', async () => {
    const cloudResponse = requestLearningAi.getMockImplementation()!;
    requestLearningAi.mockImplementationOnce(async (request) => ({
      ...(await cloudResponse(request)),
      text: 'Local guidance while the cloud is unavailable',
      fallback: true,
      fallbackReason: 'unavailable',
    }));
    render(<AiCoachPanel item={item} context="lesson" />);

    fireEvent.click(screen.getByRole('button', { name: 'Review brief' }));
    await screen.findByText('Local guidance while the cloud is unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry this guidance' }));
    await screen.findByText('Guidance for review_brief');
    expect(requestLearningAi).toHaveBeenCalledTimes(2);
    expect(requestLearningAi.mock.calls[1]?.[0].mode).toBe('review_brief');
  });

  it('copies guidance without a new AI request', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<AiCoachPanel item={item} context="lesson" />);

    fireEvent.click(screen.getByRole('button', { name: 'Review brief' }));
    await screen.findByText('Guidance for review_brief');
    fireEvent.click(screen.getByRole('button', { name: 'Copy Review brief' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Guidance for review_brief'));
    expect(requestLearningAi).toHaveBeenCalledTimes(1);
  });

  it('reopens the current answer without a request and makes regeneration explicit', async () => {
    render(<AiCoachPanel item={item} context="lesson" />);

    fireEvent.click(screen.getByRole('button', { name: 'Review brief' }));
    await screen.findByText('Guidance for review_brief');
    fireEvent.click(screen.getByRole('button', { name: 'Close coach response' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review brief' }));
    expect(requestLearningAi).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Generate a new answer/ }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(2));
    expect(requestLearningAi.mock.calls[1]?.[0]).toMatchObject({
      mode: 'review_brief',
      forceRefresh: true,
    });
  });

  it('guards against duplicate requests while a reply is in flight', async () => {
    requestLearningAi.mockImplementationOnce(() => new Promise(() => undefined));
    render(<AiCoachPanel item={item} context="lesson" />);
    const action = screen.getByRole('button', { name: 'Quiz me' });

    fireEvent.click(action);
    fireEvent.click(action);
    expect(requestLearningAi).toHaveBeenCalledTimes(1);
  });

  it('clears guidance and aborts an old request when the account changes', async () => {
    let settleRequest!: (result: unknown) => void;
    requestLearningAi.mockImplementationOnce(
      () =>
        new Promise<unknown>((resolve) => {
          settleRequest = resolve;
        }),
    );
    const { rerender } = render(<AiCoachPanel item={item} context="lesson" />);

    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    access.accountScope = 'learner-b:2';
    access.accountId = 'learner-b';
    access.verifiedAccountId = 'learner-b';
    rerender(<AiCoachPanel item={item} context="lesson" />);

    await waitFor(() => expect(requestLearningAi.mock.calls[0]?.[2]?.signal.aborted).toBe(true));
    settleRequest({ text: 'Previous account guidance' });
    expect(screen.queryByText('Previous account guidance')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cancels cloud work when consent turns off outside the panel', async () => {
    let settleRequest!: (result: unknown) => void;
    requestLearningAi.mockImplementationOnce(
      () =>
        new Promise<unknown>((resolve) => {
          settleRequest = resolve;
        }),
    );
    render(<AiCoachPanel item={item} context="lesson" />);

    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    act(() => setAiCoachOptIn('learner-a', false));
    await waitFor(() => expect(requestLearningAi.mock.calls[0]?.[2]?.signal.aborted).toBe(true));
    settleRequest({ text: 'Guidance after opt-out' });

    expect(screen.getByText('AI Coach is off')).toBeTruthy();
    expect(screen.queryByText('Guidance after opt-out')).toBeNull();
  });

  it('retires test feedback when a new run changes the evidence', async () => {
    const { rerender } = render(
      <AiCoachPanel
        item={item}
        context="problem"
        testEvidence={{ passed: 1, total: 3, latest: 'failed' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Test feedback' }));
    await screen.findByText('Guidance for test_feedback');

    rerender(
      <AiCoachPanel
        item={item}
        context="problem"
        testEvidence={{ passed: 3, total: 3, latest: 'passed' }}
      />,
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: 'View recent guidance' })).toBeNull();
  });

  it('aborts in-flight test feedback when a new run changes the evidence', async () => {
    let settleRequest!: (result: unknown) => void;
    requestLearningAi.mockImplementationOnce(
      () =>
        new Promise<unknown>((resolve) => {
          settleRequest = resolve;
        }),
    );
    const { rerender } = render(
      <AiCoachPanel
        item={item}
        context="problem"
        testEvidence={{ passed: 1, total: 3, latest: 'failed' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Test feedback' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));

    rerender(
      <AiCoachPanel
        item={item}
        context="problem"
        testEvidence={{ passed: 3, total: 3, latest: 'passed' }}
      />,
    );
    await waitFor(() => expect(requestLearningAi.mock.calls[0]?.[2]?.signal.aborted).toBe(true));
    settleRequest({ text: 'Feedback for the earlier run' });
    expect(screen.queryByText('Feedback for the earlier run')).toBeNull();
  });

  it('retires a missed-answer explanation after a same-size checkpoint retake', async () => {
    const { rerender } = render(
      <AiCoachPanel
        item={item}
        context="checkpoint"
        wrongAnswers={[{ questionId: 'question-2', questionNumber: 2, selectedChoiceIndex: 1 }]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Explain a miss' }));
    await screen.findByText('Guidance for wrong_answer_explanation');

    rerender(
      <AiCoachPanel
        item={item}
        context="checkpoint"
        wrongAnswers={[{ questionId: 'question-5', questionNumber: 5, selectedChoiceIndex: 0 }]}
      />,
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: 'View recent guidance' })).toBeNull();
  });

  it('lets a learner retry a failed availability check', () => {
    quota.errored = true;
    render(<AiCoachPanel item={item} context="lesson" />);

    expect(screen.getByText('AI reply availability is temporarily unavailable.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry availability' }));
    expect(quota.refresh).toHaveBeenCalledTimes(1);
  });

  it('titles the dialog for the most recent hint after another action', async () => {
    render(<AiCoachPanel item={item} context="problem" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz me' }));
    await screen.findByText('Guidance for quiz_me');
    fireEvent.click(screen.getByRole('button', { name: 'First hint' }));
    await screen.findByText('Guided hint 1');

    expect(screen.getByRole('dialog', { name: 'Hint 1' })).toBeTruthy();
  });

  it('sends only aggregate test evidence and stable missed-answer identifiers', async () => {
    setAiCoachOptIn('learner-a', true);
    const { rerender } = render(
      <AiCoachPanel
        item={item}
        context="problem"
        testEvidence={{ passed: 1, total: 3, latest: 'failed' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Test feedback' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(requestLearningAi.mock.calls[0]?.[0].prompt).toBe(
      'Canonical test summary: 1 of 3 passed; latest status failed. Give test-grounded guidance without requesting or reconstructing source code.',
    );

    rerender(
      <AiCoachPanel
        item={item}
        context="checkpoint"
        wrongAnswers={[{ questionId: 'question-2', questionNumber: 2, selectedChoiceIndex: 1 }]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Explain a miss' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(2));
    expect(requestLearningAi.mock.calls[1]?.[0].prompt).toBe(
      'Question id question-2; selected option index 1. Explain the misconception without revealing unrelated answers.',
    );
  });

  it('closes the answer popover when the learner picks a different miss', async () => {
    setAiCoachOptIn('learner-a', true);
    render(
      <AiCoachPanel
        item={item}
        context="checkpoint"
        wrongAnswers={[
          { questionId: 'question-2', questionNumber: 2, selectedChoiceIndex: 1 },
          { questionId: 'question-5', questionNumber: 5, selectedChoiceIndex: 0 },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Explain a miss' }));
    expect(await screen.findByRole('dialog', { name: /wrong-answer explanation/i })).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('discards an in-flight explanation when the learner selects another miss', async () => {
    setAiCoachOptIn('learner-a', true);
    let settleRequest!: (result: unknown) => void;
    requestLearningAi.mockImplementationOnce(
      () =>
        new Promise<unknown>((resolve) => {
          settleRequest = resolve;
        }),
    );
    render(
      <AiCoachPanel
        item={item}
        context="checkpoint"
        wrongAnswers={[
          { questionId: 'question-2', questionNumber: 2, selectedChoiceIndex: 1 },
          { questionId: 'question-5', questionNumber: 5, selectedChoiceIndex: 0 },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Explain a miss' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    expect(requestLearningAi.mock.calls[0]?.[2]?.signal.aborted).toBe(true);
    settleRequest({ text: 'Guidance for the previous miss' });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('Guidance for the previous miss')).toBeNull();
    expect(screen.getByRole('button', { name: 'Explain a miss' })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('sends an optional learner note only when an action is clicked and supports Pin to board / Save to scratch', async () => {
    setAiCoachOptIn('learner-a', true);
    render(<AiCoachPanel item={item} context="problem" />);

    fireEvent.click(screen.getByText('More ways to learn'));
    const noteInput = screen.getByLabelText(/Your explanation or question/i);
    fireEvent.change(noteInput, {
      target: { value: 'The invariant is that the hash map stores seen complements.' },
    });
    expect(requestLearningAi).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Teach it back' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(requestLearningAi.mock.calls[0]?.[0].prompt).toContain(
      'The invariant is that the hash map stores seen complements.',
    );

    await screen.findByText('Guidance for teach_back');
    const pinBtn = screen.getByRole('button', { name: /Pin Teach-back prompt to board/i });
    fireEvent.click(pinBtn);
    expect(await screen.findByText('Pinned')).toBeTruthy();

    const scratchBtn = screen.getByRole('button', { name: /Save Teach-back prompt to scratch/i });
    fireEvent.click(scratchBtn);
    expect(await screen.findByText('Saved')).toBeTruthy();

    const journalBtn = screen.getByTestId('ai-coach-log-mistake-btn');
    fireEvent.click(journalBtn);
    expect(await screen.findByText('Logged to journal')).toBeTruthy();
    expect(createMistakeJournalEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKind: 'problem',
        itemId: 'two-sum',
      }),
    );
  });

  it('supports MCP tools toggle, renders toolTrace, and confirms pending write tools', async () => {
    setAiCoachOptIn('learner-a', true);
    requestLearningAi
      .mockResolvedValueOnce({
        requestId: 'req-mcp-1',
        mode: 'study_plan',
        text: 'Please approve creating your study plan.',
        fallback: false,
        citations: [],
        quotaRemaining: 10,
        audit: {
          provider: 'mcp',
          policyVersion: 'learning-ai-v1',
          requestedAt: '2026-12-16T00:00:00Z',
        },
        toolTrace: [
          { name: 'get_learning_progress', source: 'linearbits', ok: true, durationMs: 12 },
        ],
        pendingConfirmation: {
          source: 'linearbits',
          serverName: 'LinearBits Platform',
          name: 'create_study_plan',
          qualifiedName: 'linearbits.create_study_plan',
          arguments: { title: 'Two Sum follow-ups' },
        },
      })
      .mockResolvedValueOnce({
        requestId: 'req-mcp-2',
        mode: 'study_plan',
        text: 'Study plan created for Two Sum.',
        fallback: false,
        citations: [],
        quotaRemaining: 9,
        audit: {
          provider: 'mcp',
          policyVersion: 'learning-ai-v1',
          requestedAt: '2026-12-16T00:01:00Z',
        },
        toolTrace: [
          { name: 'get_learning_progress', source: 'linearbits', ok: true, durationMs: 12 },
          { name: 'create_study_plan', source: 'linearbits', ok: true, durationMs: 18 },
        ],
      });

    render(<AiCoachPanel item={item} context="problem" />);

    fireEvent.click(screen.getByText('More ways to learn'));
    const toggle = screen
      .getByTestId('ai-coach-mcp-tools-toggle')
      .querySelector('input[type="checkbox"]') as HTMLInputElement;
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Next study steps' }));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(1));
    expect(requestLearningAi.mock.calls[0]?.[0]).toMatchObject({
      mode: 'study_plan',
      useTools: true,
    });

    await screen.findByTestId('ai-coach-tool-trace');
    expect(screen.getByText(/get_learning_progress/)).toBeTruthy();
    await screen.findByTestId('ai-coach-tool-confirmation');

    fireEvent.click(screen.getByTestId('ai-coach-confirm-tool-btn'));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(2));
    expect(requestLearningAi.mock.calls[1]?.[0]).toMatchObject({
      mode: 'study_plan',
      useTools: true,
      confirmedTool: {
        source: 'linearbits',
        name: 'create_study_plan',
        arguments: { title: 'Two Sum follow-ups' },
      },
    });

    await screen.findByText('Study plan created for Two Sum.');
  });

  it('keeps hint progression intact and replaces pending confirmation in socratic_hint mode', async () => {
    requestLearningAi
      .mockResolvedValueOnce({
        requestId: 'req-hint-pause',
        mode: 'socratic_hint',
        text: 'AI Coach would like to run create_study_plan. Approve to continue.',
        fallback: false,
        citations: [],
        quotaRemaining: 10,
        audit: {
          provider: 'mcp',
          policyVersion: 'learning-ai-v1',
          requestedAt: '2026-12-16T00:00:00Z',
        },
        pendingConfirmation: {
          source: 'linearbits',
          serverName: 'LinearBits Platform',
          name: 'create_study_plan',
          qualifiedName: 'linearbits__create_study_plan',
          arguments: { title: 'Two Sum' },
        },
      })
      .mockResolvedValueOnce({
        requestId: 'req-hint-1',
        mode: 'socratic_hint',
        text: 'Store each visited number so you can test the complement in O(1).',
        fallback: false,
        citations: [],
        quotaRemaining: 9,
        audit: {
          provider: 'mcp',
          policyVersion: 'learning-ai-v1',
          requestedAt: '2026-12-16T00:01:00Z',
        },
        toolTrace: [{ name: 'create_study_plan', source: 'linearbits', ok: true, durationMs: 14 }],
      });

    render(<AiCoachPanel item={item} context="problem" />);

    fireEvent.click(screen.getByText('More ways to learn'));
    const toggle = screen
      .getByTestId('ai-coach-mcp-tools-toggle')
      .querySelector('input[type="checkbox"]') as HTMLInputElement;
    fireEvent.click(toggle);

    fireEvent.click(screen.getByRole('button', { name: 'First hint' }));
    await screen.findByTestId('ai-coach-tool-confirmation');

    // A pending tool confirmation must not count Hint 1 as completed yet.
    expect(screen.getByRole('button', { name: 'First hint' })).toBeTruthy();

    fireEvent.click(screen.getByTestId('ai-coach-confirm-tool-btn'));
    await waitFor(() => expect(requestLearningAi).toHaveBeenCalledTimes(2));
    expect(requestLearningAi.mock.calls[1]?.[0]).toMatchObject({
      mode: 'socratic_hint',
      hintLevel: 1,
      useTools: true,
      confirmedTool: {
        source: 'linearbits',
        name: 'create_study_plan',
        arguments: { title: 'Two Sum' },
      },
    });

    await screen.findByText('Store each visited number so you can test the complement in O(1).');
    expect(screen.queryByTestId('ai-coach-tool-confirmation')).toBeNull();
    expect(screen.getByRole('button', { name: 'Next hint · 2/3' })).toBeTruthy();
  });
});
