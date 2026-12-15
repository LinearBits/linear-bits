// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockAssessmentRunner } from './MockAssessmentRunner';
import {
  MOCK_DURATION_MINUTES,
  buildMockReport,
  type MockCandidate,
} from '@/store/interview/mockAssessment';
import {
  beginMockAssessmentVerification as beginMockAssessmentVerificationForAudience,
  beginMockAssessment as beginMockAssessmentForAudience,
  clearMockAssessmentForAccountCleanup,
  clearMockAssessment as clearMockAssessmentForAudience,
  dismissMockAssessment as dismissMockAssessmentForAudience,
  finishMockAssessment as finishMockAssessmentForAudience,
  goToMockProblem as goToMockProblemForAudience,
  MOCK_VERIFICATION_TTL_MS,
  mockAssessmentAudienceForAuth,
  mockAssessmentSnapshot as mockAssessmentSnapshotForAudience,
  recordMockAssessmentOutcome as recordMockAssessmentOutcomeForAudience,
  resolveMockAssessmentVerification as resolveMockAssessmentVerificationForAudience,
  resetMockAssessmentForTests,
} from '@/store/interview/mockAssessmentStore';

const authState = vi.hoisted(() => ({
  configured: true,
  loading: false,
  authUnavailable: false,
  userId: 'learner-a',
  identityEpoch: 1,
  isAnonymous: false,
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({ canMark: true }),
}));

const AUDIENCE = mockAssessmentAudienceForAuth(authState)!;
const beginMockAssessment = (input: Parameters<typeof beginMockAssessmentForAudience>[1]) =>
  beginMockAssessmentForAudience(AUDIENCE, input);
const recordMockAssessmentOutcome = (
  ...args: Parameters<typeof recordMockAssessmentOutcomeForAudience> extends [
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never
) => recordMockAssessmentOutcomeForAudience(AUDIENCE, ...args);
const beginMockAssessmentVerification = (
  ...args: Parameters<typeof beginMockAssessmentVerificationForAudience> extends [
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never
) => beginMockAssessmentVerificationForAudience(AUDIENCE, ...args);
const resolveMockAssessmentVerification = (
  ...args: Parameters<typeof resolveMockAssessmentVerificationForAudience> extends [
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never
) => resolveMockAssessmentVerificationForAudience(AUDIENCE, ...args);
const dismissMockAssessment = () => dismissMockAssessmentForAudience(AUDIENCE);
const clearMockAssessment = () => clearMockAssessmentForAudience(AUDIENCE);
const finishMockAssessment = (now: number) =>
  finishMockAssessmentForAudience({ audience: AUDIENCE, now });
const snapshotForCurrentAuth = () =>
  mockAssessmentSnapshotForAudience(mockAssessmentAudienceForAuth(authState));
const mockAssessmentSnapshot = snapshotForCurrentAuth;
const persistedEnvelope = (value: object, revision = 'external-1') => ({
  version: 3,
  owner: { userId: authState.userId },
  revision,
  sessionKey: 'external-session',
  clearedSessionKey: null,
  ...value,
});

const openProblem = vi.fn();
/** Catalog lookups happen once per render of the bar root, so they count its renders. */
const rootRenders = { count: 0 };
const stats: Record<string, { runPassedAt?: number; lastAttemptAt?: number }> = {};

const catalogItems: Record<
  string,
  {
    id: string;
    title: string;
    tags: string[];
    difficulty: string;
    pluginId: string;
    kind: 'problem';
  }
> = {
  'two-sum': {
    id: 'two-sum',
    title: 'Two Sum',
    tags: ['hash-map'],
    difficulty: 'Easy',
    pluginId: 'two-sum',
    kind: 'problem',
  },
  'valid-parens': {
    id: 'valid-parens',
    title: 'Valid Parentheses',
    tags: ['stack'],
    difficulty: 'Easy',
    pluginId: 'valid-parens',
    kind: 'problem',
  },
};

// Production never has a null active item (the catalog's first item is the
// default), so the runner must still open problem 1 from an unrelated page.
const navState: { activeItemId: string | null } = { activeItemId: 'some-other-item' };

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem, activeItemId: navState.activeItemId }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      getItem: (id: string) => {
        rootRenders.count += 1;
        return catalogItems[id];
      },
    },
  }),
}));

vi.mock('@/core/pluginMetaLookup', () => ({
  getPluginMeta: (id: string) =>
    id === 'two-sum'
      ? {
          id: 'two-sum',
          title: 'Two Sum',
          difficulty: 'Easy',
          tags: ['hash-map'],
          pattern: 'Hash map',
          timeComplexity: 'O(n)',
          spaceComplexity: 'O(n)',
        }
      : id === 'valid-parens'
        ? {
            id: 'valid-parens',
            title: 'Valid Parentheses',
            difficulty: 'Easy',
            tags: ['stack'],
            pattern: 'Stack',
            timeComplexity: 'O(n)',
            spaceComplexity: 'O(n)',
          }
        : undefined,
}));

vi.mock('@/store/persistence/progress', () => ({
  progressSnapshot: () => ({ stats }),
}));

const MINUTE = 60_000;
const TICK = 1_000;
const T0 = new Date('2026-03-02T09:00:00Z').getTime();

/** Advance the wall clock to `target` and let the runner's ticker observe it. */
function tickTo(target: number): void {
  act(() => {
    vi.setSystemTime(target - TICK);
    vi.advanceTimersByTime(TICK);
  });
}

/** Match a node whose whole text is `text`, even when JSX split it up. */
function wholeText(text: string) {
  return (_content: string, element: Element | null) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() === text;
}

function candidate(id: string, title: string, topic?: string): MockCandidate {
  return { itemId: id, title, runnerCaseCount: 3, ...(topic ? { topic } : {}) };
}

function begin() {
  return beginMockAssessment({
    id: 'plan-1:w1',
    title: 'Week 1 assessment',
    candidates: [
      candidate('two-sum', 'Two Sum', 'Hash maps'),
      candidate('valid-parens', 'Valid Parentheses', 'Stacks'),
      candidate('no-suite', 'Ungradable', 'Graphs'),
    ],
    count: 2,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  authState.configured = true;
  authState.loading = false;
  authState.authUnavailable = false;
  authState.userId = 'learner-a';
  authState.identityEpoch = 1;
  authState.isAnonymous = false;
  resetMockAssessmentForTests();
  openProblem.mockClear();
  for (const key of Object.keys(stats)) delete stats[key];
});

afterEach(() => {
  cleanup();
  resetMockAssessmentForTests();
  vi.useRealTimers();
});

/** Submit is two clicks now: the bar asks once before grading. */
function submitAssessment() {
  fireEvent.click(screen.getByRole('button', { name: 'Submit assessment' }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
}

describe('MockAssessmentRunner', () => {
  it('renders nothing when no assessment is running', () => {
    const { container } = render(<MockAssessmentRunner />);

    expect(container.innerHTML).toBe('');
  });

  it('opens the first problem on one global clock', () => {
    begin();
    render(<MockAssessmentRunner />);

    expect(openProblem).toHaveBeenCalledWith('two-sum');
    expect(screen.getByRole('timer').textContent).toBe(`${MOCK_DURATION_MINUTES}:00`);
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByLabelText('Timed assessment in progress').className).toMatch(
      /mock-assessment-bar/,
    );
  });

  it('does not steal a mock problem the learner already opened on first sync', () => {
    navState.activeItemId = 'valid-parens';
    begin();
    render(<MockAssessmentRunner />);
    navState.activeItemId = 'some-other-item';

    expect(openProblem).not.toHaveBeenCalled();
  });

  it('asks before submitting and can keep going', () => {
    begin();
    render(<MockAssessmentRunner />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit assessment' }));
    expect(screen.getByText('Submit and grade now?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }));

    expect(screen.getByRole('timer')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('abandons a live assessment without grading it', () => {
    begin();
    const { container } = render(<MockAssessmentRunner />);

    fireEvent.click(screen.getByRole('button', { name: 'Abandon' }));
    expect(screen.getByText('Discard this assessment?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abandon' }));

    expect(container.innerHTML).toBe('');
  });

  it('stops exposing the prior account assessment as soon as the auth audience changes', () => {
    begin();
    const view = render(<MockAssessmentRunner />);
    expect(view.container.querySelector('.mock-assessment-bar')).toBeTruthy();

    authState.userId = 'learner-b';
    authState.identityEpoch = 2;
    view.rerender(<MockAssessmentRunner />);

    expect(view.container.innerHTML).toBe('');
    expect(snapshotForCurrentAuth().session).toBeNull();
  });

  it('hosts Diff / Pattern / Big-O on the assessment bar (one row up from Run)', () => {
    begin();
    render(<MockAssessmentRunner />);

    expect(screen.getByLabelText('Problem learning summary')).toBeTruthy();
    expect(screen.getByLabelText('Difficulty Easy')).toBeTruthy();
    expect(screen.getByLabelText('Time O(n)')).toBeTruthy();
    expect(screen.getByLabelText('Space O(n)')).toBeTruthy();
  });

  it('ticks the clock face alone, without re-rendering the bar or reading storage', () => {
    begin();
    render(<MockAssessmentRunner />);
    const rendersBefore = rootRenders.count;
    const getItem = vi.spyOn(localStorage, 'getItem');
    const setItem = vi.spyOn(localStorage, 'setItem');

    tickTo(T0 + MINUTE);
    tickTo(T0 + 2 * MINUTE);
    tickTo(T0 + 3 * MINUTE);

    expect(screen.getByRole('timer').textContent).toBe(`${MOCK_DURATION_MINUTES - 3}:00`);
    expect(rootRenders.count).toBe(rendersBefore);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    getItem.mockRestore();
    setItem.mockRestore();
  });

  it('moves between problems without restarting the clock', () => {
    begin();
    render(<MockAssessmentRunner />);

    tickTo(T0 + 10 * MINUTE);
    fireEvent.click(screen.getByRole('button', { name: 'Next problem' }));

    expect(openProblem).toHaveBeenLastCalledWith('valid-parens');
    expect(screen.getByText('2/2')).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toBe(`${MOCK_DURATION_MINUTES - 10}:00`);

    fireEvent.click(screen.getByRole('button', { name: 'Previous problem' }));
    expect(openProblem).toHaveBeenLastCalledWith('two-sum');
  });

  it('grades on submit from canonical outcomes recorded during this sitting', () => {
    begin();
    render(<MockAssessmentRunner />);
    act(() => recordMockAssessmentOutcome('two-sum', 'passed', T0 + 8 * MINUTE));

    tickTo(T0 + 10 * MINUTE);
    fireEvent.click(screen.getByRole('button', { name: 'Next problem' }));
    act(() => recordMockAssessmentOutcome('valid-parens', 'attempted', T0 + 20 * MINUTE));
    tickTo(T0 + 25 * MINUTE);
    submitAssessment();

    expect(screen.getByText(wholeText('Week 1 assessment — 1 of 2 solved'))).toBeTruthy();
    expect(screen.getByText(wholeText('Solved · 10 min'))).toBeTruthy();
    expect(screen.getByText(wholeText('Attempted · 15 min'))).toBeTruthy();
    expect(screen.getByText(wholeText('Review next: Stacks.'))).toBeTruthy();
    // The bar the Submit button lived in is gone; focus has to land somewhere a
    // screen reader will read the result from.
    expect(document.activeElement?.getAttribute('aria-labelledby')).toBe(
      'mock-assessment-report-title',
    );
  });

  it('auto-submits when the clock runs out', () => {
    begin();
    render(<MockAssessmentRunner />);

    tickTo(T0 + (MOCK_DURATION_MINUTES + 1) * MINUTE);

    // The buzzer, not the wake-up: elapsed is capped at the budget.
    expect(
      screen.getByText(
        wholeText(
          `Not passed · 0% · ${MOCK_DURATION_MINUTES} min used · submitted automatically when time ran out`,
        ),
      ),
    ).toBeTruthy();
  });

  it('does not count a pass earned before the assessment started', () => {
    stats['two-sum'] = { runPassedAt: T0 - 7 * 24 * 60 * MINUTE };
    begin();
    render(<MockAssessmentRunner />);

    submitAssessment();

    expect(screen.getByText(wholeText('Week 1 assessment — 0 of 2 solved'))).toBeTruthy();
  });

  it('does not count unrelated durable progress written during a fresh sitting', () => {
    begin();
    render(<MockAssessmentRunner />);
    stats['two-sum'] = { runPassedAt: T0 + 8 * MINUTE };

    tickTo(T0 + 10 * MINUTE);
    submitAssessment();

    expect(screen.getByText(wholeText('Week 1 assessment — 0 of 2 solved'))).toBeTruthy();
  });

  it('counts current-sitting outcomes even when durable completion was already latched', () => {
    stats['two-sum'] = { runPassedAt: T0 - 7 * 24 * 60 * MINUTE };
    begin();
    render(<MockAssessmentRunner />);

    act(() => {
      recordMockAssessmentOutcome('two-sum', 'passed', T0 + 5 * MINUTE);
      recordMockAssessmentOutcome('valid-parens', 'attempted', T0 + 8 * MINUTE);
      vi.setSystemTime(T0 + 10 * MINUTE);
    });
    submitAssessment();

    expect(screen.getByText(wholeText('Week 1 assessment — 1 of 2 solved'))).toBeTruthy();
    expect(screen.getByText(wholeText('Attempted · under a minute'))).toBeTruthy();
  });

  it('promotes only the exact submitted attempt when trusted verification finishes late', () => {
    const attemptedAt = T0 + 5 * MINUTE;
    begin();
    render(<MockAssessmentRunner />);
    act(() => recordMockAssessmentOutcome('two-sum', 'attempted', attemptedAt));

    tickTo(T0 + 6 * MINUTE);
    submitAssessment();
    expect(screen.getByText(wholeText('Week 1 assessment — 0 of 2 solved'))).toBeTruthy();

    act(() => {
      recordMockAssessmentOutcome('two-sum', 'attempted', attemptedAt);
      recordMockAssessmentOutcome('two-sum', 'passed', attemptedAt + MINUTE);
    });
    expect(mockAssessmentSnapshot().session?.evidenceByItem['two-sum']).toEqual({
      lastAttemptAt: attemptedAt,
    });

    act(() => recordMockAssessmentOutcome('two-sum', 'passed', attemptedAt));
    expect(screen.getByText(wholeText('Week 1 assessment — 1 of 2 solved'))).toBeTruthy();
    expect(mockAssessmentSnapshot().session?.evidenceByItem['two-sum']).toEqual({
      lastAttemptAt: attemptedAt,
      runPassedAt: attemptedAt,
    });
  });

  it('keeps an auto-submitted report open until its pending verification settles', () => {
    const attemptedAt = T0 + (MOCK_DURATION_MINUTES - 1) * MINUTE;
    begin();
    recordMockAssessmentOutcome('two-sum', 'attempted', attemptedAt);
    const token = beginMockAssessmentVerification('two-sum', attemptedAt, attemptedAt);
    expect(token).toEqual(expect.any(String));
    const { container } = render(<MockAssessmentRunner />);

    tickTo(T0 + (MOCK_DURATION_MINUTES + 1) * MINUTE);

    expect(screen.getByText(/Verifying latest run/)).toBeTruthy();
    const close = screen.getByRole('button', { name: 'Verifying run…' });
    expect(close).toHaveProperty('disabled', true);
    fireEvent.click(close);
    act(() => dismissMockAssessment());
    expect(container.querySelector('.mock-assessment-report')).toBeTruthy();

    act(() => resolveMockAssessmentVerification('two-sum', token!, true));

    expect(screen.getByText(wholeText('Week 1 assessment — 1 of 2 solved'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close assessment' }));
    expect(container.innerHTML).toBe('');
  });

  it('keeps assessment outcome timestamps monotonic', () => {
    begin();

    act(() => {
      recordMockAssessmentOutcome('two-sum', 'passed', T0 + 8 * MINUTE);
      recordMockAssessmentOutcome('two-sum', 'attempted', T0 + 10 * MINUTE);
      recordMockAssessmentOutcome('two-sum', 'passed', T0 + 6 * MINUTE);
    });

    expect(mockAssessmentSnapshot().session?.evidenceByItem['two-sum']).toEqual({
      lastAttemptAt: T0 + 10 * MINUTE,
      runPassedAt: T0 + 8 * MINUTE,
    });
  });

  it('ignores outcomes outside the active assessment pool and clock', () => {
    begin();

    act(() => {
      recordMockAssessmentOutcome('outside-plan', 'passed', T0 + MINUTE);
      recordMockAssessmentOutcome('two-sum', 'passed', T0 - MINUTE);
      recordMockAssessmentOutcome('two-sum', 'passed', T0 + (MOCK_DURATION_MINUTES + 1) * MINUTE);
    });

    expect(mockAssessmentSnapshot().session?.evidenceByItem).toEqual({});
  });

  it('closes out after the report is read', () => {
    begin();
    const { container } = render(<MockAssessmentRunner />);

    submitAssessment();
    fireEvent.click(screen.getByRole('button', { name: 'Close assessment' }));

    expect(container.innerHTML).toBe('');
  });
});

describe('beginMockAssessment', () => {
  it('refuses a pool with nothing the judge can grade', () => {
    expect(
      beginMockAssessment({
        id: 'plan-1:w2',
        title: 'Week 2',
        candidates: [{ itemId: 'essay', title: 'Essay', runnerCaseCount: 0 }],
      }),
    ).toBe(false);
  });

  it('survives a reload by restoring the persisted session', async () => {
    begin();
    render(<MockAssessmentRunner />);
    tickTo(T0 + 12 * MINUTE);
    act(() => recordMockAssessmentOutcome('two-sum', 'passed', T0 + 10 * MINUTE));

    // A fresh module graph is what a reload actually looks like: the store has
    // to rehydrate from storage rather than from anything left in memory.
    authState.identityEpoch = 7;
    vi.resetModules();
    const reloaded = await import('@/store/interview/mockAssessmentStore');
    const reloadedAudience = reloaded.mockAssessmentAudienceForAuth(authState)!;

    const restored = reloaded.mockAssessmentSnapshot(reloadedAudience).session;
    expect(restored?.itemIds).toEqual(['two-sum', 'valid-parens']);
    expect(restored?.startedAt).toBe(T0);
    expect(restored?.evidenceByItem['two-sum']?.runPassedAt).toBe(T0 + 10 * MINUTE);
    reloaded.goToMockProblem(reloadedAudience, 1, T0 + 13 * MINUTE);
    expect(reloaded.mockAssessmentSnapshot(reloadedAudience).session?.index).toBe(1);
    reloaded.resetMockAssessmentForTests();
  });

  it('refuses to replace an existing assessment for the same owner', () => {
    expect(begin()).toBe(true);
    const first = mockAssessmentSnapshot().session;

    expect(
      beginMockAssessment({
        id: 'plan-2:w1',
        title: 'Replacement assessment',
        candidates: [candidate('valid-parens', 'Valid Parentheses')],
      }),
    ).toBe(false);
    expect(mockAssessmentSnapshot().session).toEqual(first);

    finishMockAssessment(T0 + MINUTE);
    expect(mockAssessmentSnapshot().session?.submittedAt).toBe(T0 + MINUTE);
    expect(
      beginMockAssessment({
        id: 'plan-2:w1',
        title: 'Replacement assessment',
        candidates: [candidate('valid-parens', 'Valid Parentheses')],
      }),
    ).toBe(false);
    expect(mockAssessmentSnapshot().session?.id).toBe('plan-1:w1');
  });

  it('fails closed instead of assigning an ownerless legacy session to the current account', async () => {
    stats['two-sum'] = { runPassedAt: T0 + 5 * MINUTE };
    window.localStorage.setItem(
      'linear-pad:mock-assessment',
      JSON.stringify({
        session: {
          id: 'plan-1:w1',
          title: 'Week 1 assessment',
          itemIds: ['two-sum', 'valid-parens'],
          durationMs: MOCK_DURATION_MINUTES * MINUTE,
          startedAt: T0,
          index: 0,
          timeByItem: {},
          segmentStartedAt: T0,
          submittedAt: null,
          autoSubmitted: false,
        },
        problems: [
          candidate('two-sum', 'Two Sum', 'Hash maps'),
          candidate('valid-parens', 'Valid Parentheses', 'Stacks'),
        ],
      }),
    );

    vi.resetModules();
    const reloaded = await import('@/store/interview/mockAssessmentStore');
    const reloadedAudience = reloaded.mockAssessmentAudienceForAuth(authState)!;
    expect(reloaded.mockAssessmentSnapshot(reloadedAudience).session).toBeNull();
    expect(
      reloaded.finishMockAssessment({ audience: reloadedAudience, now: T0 + 10 * MINUTE }),
    ).toBeNull();
    reloaded.resetMockAssessmentForTests();
  });
});

describe('persisted mock validation', () => {
  it('fails closed when a v3 record is missing session-scoped evidence', async () => {
    stats['two-sum'] = { runPassedAt: T0 + 5 * MINUTE };
    window.localStorage.setItem(
      'linear-pad:mock-assessment',
      JSON.stringify(
        persistedEnvelope({
          session: {
            id: 'plan-1:w1',
            title: 'Week 1 assessment',
            itemIds: ['two-sum'],
            durationMs: MOCK_DURATION_MINUTES * MINUTE,
            startedAt: T0,
            index: 0,
            timeByItem: {},
            segmentStartedAt: T0,
            submittedAt: null,
            autoSubmitted: false,
          },
          problems: [candidate('two-sum', 'Two Sum')],
        }),
      ),
    );
    vi.setSystemTime(T0 + 10 * MINUTE);
    vi.resetModules();
    const reloaded = await import('@/store/interview/mockAssessmentStore');
    const audience = reloaded.mockAssessmentAudienceForAuth(authState)!;

    const report = reloaded.finishMockAssessment({ audience, now: T0 + 10 * MINUTE });

    expect(report?.solved).toBe(0);
    expect(report?.results[0]?.verdict).toBe('untouched');
    reloaded.resetMockAssessmentForTests();
  });

  it('bounds and sanitizes a malformed completed session without corrupting its report', async () => {
    window.localStorage.setItem(
      'linear-pad:mock-assessment',
      JSON.stringify({
        version: 3,
        owner: { userId: authState.userId },
        revision: 'malformed-complete',
        sessionKey: 'malformed-session',
        clearedSessionKey: null,
        session: {
          id: null,
          title: { unsafe: true },
          itemIds: [null, ' two-sum ', 'two-sum', 42, 'valid-parens'],
          durationMs: MOCK_DURATION_MINUTES * MINUTE,
          startedAt: T0,
          index: 99,
          timeByItem: {
            'two-sum': MOCK_DURATION_MINUTES * MINUTE + 1,
            'valid-parens': 10 * MINUTE,
            outside: 5 * MINUTE,
          },
          segmentStartedAt: T0 - 5 * MINUTE,
          submittedAt: T0 + (MOCK_DURATION_MINUTES + 30) * MINUTE,
          autoSubmitted: true,
          evidenceByItem: {
            'two-sum': {
              runPassedAt: T0 - MINUTE,
              lastAttemptAt: T0 + 5 * MINUTE,
            },
            'valid-parens': {
              runPassedAt: T0 + (MOCK_DURATION_MINUTES + 1) * MINUTE,
              lastAttemptAt: 'not-a-time',
            },
            outside: { runPassedAt: T0 + MINUTE },
          },
          pendingVerificationByItem: { 'two-sum': T0 + 5 * MINUTE },
        },
        problems: [
          null,
          {
            itemId: 'two-sum',
            title: { unsafe: true },
            runnerCaseCount: Number.POSITIVE_INFINITY,
            topic: ['unsafe'],
          },
          {
            itemId: 'valid-parens',
            title: ' Valid Parentheses ',
            runnerCaseCount: 3.9,
            topic: ' Stacks ',
          },
          { itemId: 'outside', title: 'Outside', runnerCaseCount: 2 },
        ],
      }),
    );

    vi.resetModules();
    const reloaded = await import('@/store/interview/mockAssessmentStore');
    const reloadedAudience = reloaded.mockAssessmentAudienceForAuth(authState)!;
    const snapshot = reloaded.mockAssessmentSnapshot(reloadedAudience);
    const restored = snapshot.session!;

    expect(restored).toMatchObject({
      id: 'mock',
      title: 'Timed assessment',
      itemIds: ['two-sum', 'valid-parens'],
      index: 1,
      segmentStartedAt: T0,
      submittedAt: T0 + MOCK_DURATION_MINUTES * MINUTE,
      autoSubmitted: true,
      timeByItem: { 'two-sum': MOCK_DURATION_MINUTES * MINUTE },
      evidenceByItem: { 'two-sum': { lastAttemptAt: T0 + 5 * MINUTE } },
      pendingVerificationByItem: {},
    });
    expect(snapshot.problems).toEqual([
      { itemId: 'two-sum', title: 'two-sum', runnerCaseCount: 0 },
      {
        itemId: 'valid-parens',
        title: 'Valid Parentheses',
        runnerCaseCount: 3,
        topic: 'Stacks',
      },
    ]);
    expect(() =>
      buildMockReport(restored, snapshot.problems, restored.evidenceByItem),
    ).not.toThrow();
    reloaded.resetMockAssessmentForTests();
  });

  it('caps live persisted time and evidence at the observed wall clock', async () => {
    vi.setSystemTime(T0 + 10 * MINUTE);
    window.localStorage.setItem(
      'linear-pad:mock-assessment',
      JSON.stringify(
        persistedEnvelope({
          session: {
            id: 'plan-1:w1',
            title: 'Week 1 assessment',
            itemIds: ['two-sum', 'valid-parens'],
            durationMs: MOCK_DURATION_MINUTES * MINUTE,
            startedAt: T0,
            index: 0,
            timeByItem: { 'two-sum': 40 * MINUTE, 'valid-parens': 40 * MINUTE },
            segmentStartedAt: T0 + 40 * MINUTE,
            submittedAt: null,
            autoSubmitted: false,
            evidenceByItem: {
              'two-sum': { runPassedAt: T0 + 20 * MINUTE },
            },
          },
          problems: [],
        }),
      ),
    );

    vi.resetModules();
    const reloaded = await import('@/store/interview/mockAssessmentStore');
    const reloadedAudience = reloaded.mockAssessmentAudienceForAuth(authState)!;
    expect(reloaded.mockAssessmentSnapshot(reloadedAudience).session).toMatchObject({
      segmentStartedAt: T0 + 10 * MINUTE,
      timeByItem: { 'two-sum': 10 * MINUTE },
      evidenceByItem: {},
    });

    reloaded.goToMockProblem(reloadedAudience, 1, T0 + 12 * MINUTE);
    expect(reloaded.mockAssessmentSnapshot(reloadedAudience).session).toMatchObject({
      index: 1,
      timeByItem: { 'two-sum': 12 * MINUTE },
      segmentStartedAt: T0 + 12 * MINUTE,
    });
    reloaded.resetMockAssessmentForTests();
  });

  it('rejects a persisted session with no valid items or a non-numeric submitted time', async () => {
    const base = {
      id: 'plan-1:w1',
      title: 'Week 1 assessment',
      durationMs: MOCK_DURATION_MINUTES * MINUTE,
      startedAt: T0,
      index: 0,
      timeByItem: {},
      segmentStartedAt: T0,
      autoSubmitted: false,
    };
    window.localStorage.setItem(
      'linear-pad:mock-assessment',
      JSON.stringify(
        persistedEnvelope({ session: { ...base, itemIds: [null, ' ', 42], submittedAt: null } }),
      ),
    );
    vi.resetModules();
    let reloaded = await import('@/store/interview/mockAssessmentStore');
    let reloadedAudience = reloaded.mockAssessmentAudienceForAuth(authState)!;
    expect(reloaded.mockAssessmentSnapshot(reloadedAudience).session).toBeNull();

    window.localStorage.setItem(
      'linear-pad:mock-assessment',
      JSON.stringify(
        persistedEnvelope(
          { session: { ...base, itemIds: ['two-sum'], submittedAt: 'later' } },
          'external-2',
        ),
      ),
    );
    vi.resetModules();
    reloaded = await import('@/store/interview/mockAssessmentStore');
    reloadedAudience = reloaded.mockAssessmentAudienceForAuth(authState)!;
    expect(reloaded.mockAssessmentSnapshot(reloadedAudience).session).toBeNull();
    reloaded.resetMockAssessmentForTests();
  });
});

describe('cross-tab assessment convergence', () => {
  it('persists pending verification across reload and expires a lost request', async () => {
    begin();
    const attemptedAt = T0 + 5 * MINUTE;
    recordMockAssessmentOutcome('two-sum', 'attempted', attemptedAt);
    const token = beginMockAssessmentVerification('two-sum', attemptedAt, attemptedAt)!;
    const persisted = JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!);
    expect(persisted.session.pendingVerificationByItem['two-sum'][0]).toMatchObject({
      token,
      attemptedAt,
      settled: false,
    });

    authState.identityEpoch = 9;
    vi.setSystemTime(T0 + 6 * MINUTE);
    vi.resetModules();
    const reloaded = await import('@/store/interview/mockAssessmentStore');
    const audience = reloaded.mockAssessmentAudienceForAuth(authState)!;
    expect(
      reloaded.mockAssessmentHasPendingVerification(
        reloaded.mockAssessmentSnapshot(audience).session!,
      ),
    ).toBe(true);

    reloaded.finishMockAssessment({ audience, now: T0 + 6 * MINUTE });
    const expiredAt = attemptedAt + MOCK_VERIFICATION_TTL_MS + 1;
    vi.setSystemTime(expiredAt);
    reloaded.expireMockAssessmentVerifications(audience, expiredAt);
    reloaded.resolveMockAssessmentVerification(audience, 'two-sum', token, true, expiredAt);
    const expired = reloaded.mockAssessmentSnapshot(audience).session!;
    expect(reloaded.mockAssessmentHasPendingVerification(expired, expiredAt)).toBe(false);
    expect(expired.evidenceByItem['two-sum']).toEqual({ lastAttemptAt: attemptedAt });
    reloaded.dismissMockAssessment(audience);
    expect(reloaded.mockAssessmentSnapshot(audience).session).toBeNull();
    reloaded.resetMockAssessmentForTests();
  });

  it('preserves a pending token across navigation and submission for an exact late result', () => {
    begin();
    const attemptedAt = T0 + 5 * MINUTE;
    recordMockAssessmentOutcome('two-sum', 'attempted', attemptedAt);
    const token = beginMockAssessmentVerification('two-sum', attemptedAt, attemptedAt)!;

    goToMockProblemForAudience(AUDIENCE, 1, T0 + 6 * MINUTE);
    finishMockAssessment(T0 + 7 * MINUTE);
    expect(
      mockAssessmentSnapshot().session?.pendingVerificationByItem['two-sum']?.[0],
    ).toMatchObject({ token, settled: false });

    resolveMockAssessmentVerification('two-sum', token, true, T0 + 8 * MINUTE);
    expect(mockAssessmentSnapshot().session?.evidenceByItem['two-sum']).toEqual({
      lastAttemptAt: attemptedAt,
      runPassedAt: attemptedAt,
    });
  });

  it('merges concurrent evidence and pending tokens, with settled tokens winning', () => {
    begin();
    const base = JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!);
    const attemptedAt = T0 + 5 * MINUTE;
    recordMockAssessmentOutcome('two-sum', 'attempted', attemptedAt);
    const localToken = beginMockAssessmentVerification('two-sum', attemptedAt, attemptedAt)!;

    const remote = JSON.parse(JSON.stringify(base));
    remote.revision = 'remote-concurrent';
    remote.session.evidenceByItem = {
      'valid-parens': { lastAttemptAt: attemptedAt },
    };
    remote.session.pendingVerificationByItem = {
      'valid-parens': [
        {
          token: 'remote-verification',
          attemptedAt,
          expiresAt: attemptedAt + MOCK_VERIFICATION_TTL_MS,
          settled: false,
        },
      ],
    };
    vi.setSystemTime(T0 + 6 * MINUTE);
    localStorage.setItem('linear-pad:mock-assessment', JSON.stringify(remote));

    const merged = mockAssessmentSnapshot().session!;
    expect(Object.keys(merged.evidenceByItem).sort()).toEqual(['two-sum', 'valid-parens']);
    expect(merged.pendingVerificationByItem['two-sum']?.[0]?.token).toBe(localToken);
    expect(merged.pendingVerificationByItem['valid-parens']?.[0]?.token).toBe(
      'remote-verification',
    );

    const staleBeforeResolution = JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!);
    resolveMockAssessmentVerification('two-sum', localToken, true, T0 + 6 * MINUTE);
    staleBeforeResolution.revision = 'remote-stale-after-resolution';
    staleBeforeResolution.session.pendingVerificationByItem['two-sum'][0].settled = false;
    localStorage.setItem('linear-pad:mock-assessment', JSON.stringify(staleBeforeResolution));

    const converged = mockAssessmentSnapshot().session!;
    expect(converged.evidenceByItem['two-sum']?.runPassedAt).toBe(attemptedAt);
    expect(converged.pendingVerificationByItem['two-sum']?.[0]?.settled).toBe(true);
  });

  it('keeps an exact-session tombstone ahead of a stale tab write', () => {
    begin();
    const stale = JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!);
    clearMockAssessment();
    expect(JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!).session).toBeNull();

    stale.revision = 'stale-tab-after-clear';
    localStorage.setItem('linear-pad:mock-assessment', JSON.stringify(stale));
    expect(mockAssessmentSnapshot().session).toBeNull();
    expect(JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!).session).toBeNull();
  });

  it('retains in-memory state after a failed write and persists it on recovery', () => {
    const nativeSetItem = window.localStorage.setItem.bind(window.localStorage);
    let rejectWrites = true;
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation((key, value) => {
      if (rejectWrites && key === 'linear-pad:mock-assessment') throw new Error('quota');
      nativeSetItem(key, value);
    });

    expect(begin()).toBe(true);
    expect(mockAssessmentSnapshot().session?.index).toBe(0);
    rejectWrites = false;
    goToMockProblemForAudience(AUDIENCE, 1, T0 + MINUTE);
    expect(mockAssessmentSnapshot().session?.index).toBe(1);
    expect(JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!).session.index).toBe(1);
    setItem.mockRestore();
  });

  it('merges a concurrent same-session write while local persistence is failing', () => {
    begin();
    const base = JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!);
    const nativeSetItem = window.localStorage.setItem.bind(window.localStorage);
    let rejectWrites = true;
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation((key, value) => {
      if (rejectWrites && key === 'linear-pad:mock-assessment') throw new Error('quota');
      nativeSetItem(key, value);
    });

    recordMockAssessmentOutcome('two-sum', 'attempted', T0 + 5 * MINUTE);
    const remote = JSON.parse(JSON.stringify(base));
    remote.revision = 'remote-during-local-failure';
    remote.session.evidenceByItem = {
      'valid-parens': { lastAttemptAt: T0 + 6 * MINUTE },
    };
    rejectWrites = false;
    localStorage.setItem('linear-pad:mock-assessment', JSON.stringify(remote));
    rejectWrites = true;
    vi.setSystemTime(T0 + 6 * MINUTE);

    const merged = mockAssessmentSnapshot().session!;
    expect(Object.keys(merged.evidenceByItem).sort()).toEqual(['two-sum', 'valid-parens']);

    rejectWrites = false;
    expect(mockAssessmentSnapshot().session?.evidenceByItem).toEqual(merged.evidenceByItem);
    expect(
      JSON.parse(localStorage.getItem('linear-pad:mock-assessment')!).session.evidenceByItem,
    ).toEqual(merged.evidenceByItem);
    setItem.mockRestore();
  });

  it('retries a failed account-cleanup removal without exposing the cleared session', () => {
    begin();
    const nativeRemoveItem = window.localStorage.removeItem.bind(window.localStorage);
    let rejectRemovals = true;
    const removeItem = vi
      .spyOn(window.localStorage, 'removeItem')
      .mockImplementation((key: string) => {
        if (rejectRemovals && key === 'linear-pad:mock-assessment') throw new Error('blocked');
        nativeRemoveItem(key);
      });

    clearMockAssessmentForAccountCleanup();
    expect(mockAssessmentSnapshot().session).toBeNull();
    expect(localStorage.getItem('linear-pad:mock-assessment')).not.toBeNull();

    rejectRemovals = false;
    expect(mockAssessmentSnapshot().session).toBeNull();
    expect(localStorage.getItem('linear-pad:mock-assessment')).toBeNull();
    removeItem.mockRestore();
  });
});
