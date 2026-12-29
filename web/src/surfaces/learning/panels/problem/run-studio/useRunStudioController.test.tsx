/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  buildRunnableProgram,
  buildRunnableSuiteProgram,
  runCode,
  suiteCaseMarker,
  type RunResult,
} from '@/lib/run';
import type { RunTestCase } from './runStudioShared';
import { appendRunHistory, clearRunHistory, readRunHistory } from '@/store/persistence/runHistory';
import type { MockAssessmentAudience } from '@/store/interview/mockAssessmentStore';
import {
  useRunStudioController as useRunStudioControllerBase,
  type UseRunStudioControllerArgs,
} from './useRunStudioController';

vi.mock('@/lib/run', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/run')>();
  return {
    ...actual,
    runCode: vi.fn(),
    buildRunnableProgram: vi.fn(),
    buildRunnableSuiteProgram: vi.fn(),
  };
});

const schedulerMocks = vi.hoisted(() => ({
  recordRunPassed: vi.fn(() => true),
  scheduleReview: vi.fn(),
  isReviewDue: vi.fn(() => false),
  recordSubmission: vi.fn(async () => true),
}));

const attestationMocks = vi.hoisted(() => ({
  createRunChallenge: vi.fn(),
  judgeTrustedRun: vi.fn(),
  releaseRunChallenge: vi.fn(),
  verifyTrustedRunResult: vi.fn(),
  trustedJudgeAvailability: vi.fn(async () => 'available' as const),
  trustedJudgeRejectionMessage: vi.fn(() => 'The hosted judge did not verify this submission.'),
}));
const activationMocks = vi.hoisted(() => ({
  completeFirstRun: vi.fn(() => null as { itemId: string } | null),
}));
const assessmentMocks = vi.hoisted(() => ({
  beginMockAssessmentVerification: vi.fn<() => string | null>(() => 'verification-token'),
  recordMockAssessmentOutcome: vi.fn(),
  resolveMockAssessmentVerification: vi.fn(),
}));

vi.mock('@/store/persistence/progress', () => ({
  recordRunPassed: schedulerMocks.recordRunPassed,
}));
vi.mock('@/store/persistence/srs', () => ({
  scheduleReview: schedulerMocks.scheduleReview,
  isReviewDue: schedulerMocks.isReviewDue,
}));
vi.mock('@/store/persistence/learningEventQueue', () => ({ recordLearningEvent: vi.fn() }));
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';
vi.mock('@/surfaces/learning/learn/submissions/submissionsClient', () => ({
  notifySubmissionHistory: vi.fn(),
  submissionsApi: { record: schedulerMocks.recordSubmission, list: vi.fn(), detail: vi.fn() },
}));
vi.mock('@/platform/api/learningApi', () => attestationMocks);
vi.mock('@/store/acquisition/publicProblemActivation', () => ({
  completePublicProblemFirstRun: activationMocks.completeFirstRun,
}));
vi.mock('@/store/interview/mockAssessmentStore', () => assessmentMocks);
vi.mock('@/content/publicProblemPreviews', () => ({
  publicProblemPreview: (itemId: string) =>
    itemId === 'next-public'
      ? { itemId, title: 'Next public problem', relatedItemIds: [] }
      : { itemId, title: 'Current public problem', relatedItemIds: ['next-public'] },
}));

const runCodeMock = vi.mocked(runCode);
const buildSingleMock = vi.mocked(buildRunnableProgram);
const buildSuiteMock = vi.mocked(buildRunnableSuiteProgram);

function useRunStudioController(
  args: Omit<UseRunStudioControllerArgs, 'verificationAudienceKey' | 'mockAssessmentAudience'> & {
    verificationAudienceKey?: string;
    mockAssessmentAudience?: MockAssessmentAudience | null;
  },
) {
  return useRunStudioControllerBase({
    verificationAudienceKey: 'learner-a:1',
    mockAssessmentAudience: 'learner-a:1' as MockAssessmentAudience,
    ...args,
  });
}

const caseA: RunTestCase = {
  id: 'case-a',
  label: 'Case A',
  detail: '',
  input: { nums: [1, 2], target: 3 },
  runnerCase: { id: 'runner-a', inputId: 'case-a', comparator: { kind: 'exact', expected: 3 } },
};
const caseB: RunTestCase = {
  id: 'case-b',
  label: 'Case B',
  detail: '',
  input: { nums: [4, 5], target: 9 },
  runnerCase: { id: 'runner-b', inputId: 'case-b', comparator: { kind: 'exact', expected: 9 } },
};

function runResult(overrides: Partial<RunResult>): RunResult {
  return {
    ok: true,
    stdout: '',
    stderr: '',
    exitCode: 0,
    timeMs: 100,
    engine: 'piston',
    ...overrides,
  };
}

const suiteStdout = [
  suiteCaseMarker(0, 'BEGIN'),
  '3',
  suiteCaseMarker(0, 'END'),
  suiteCaseMarker(1, 'BEGIN'),
  '9',
  suiteCaseMarker(1, 'END'),
  '',
].join('\n');

let itemCounter = 0;
let lastJudgedSource = '';
let lastChallengeRequest = { problemId: '', contentVersion: '', language: '' };

function sha256(source: string): string {
  return createHash('sha256').update(source).digest('hex');
}

function renderController(overrides: Partial<UseRunStudioControllerArgs> = {}) {
  const itemId = `suite-item-${(itemCounter += 1)}`;
  return renderHook(() =>
    useRunStudioController({
      practiceAllowed: true,
      verificationAudienceKey: 'learner-a:1',
      mockAssessmentAudience: 'learner-a:1' as MockAssessmentAudience,
      itemId,
      contentVersion: 'v1',
      skillIds: [],
      methodKey: 'method',
      lang: 'go',
      reference: '',
      runnable: true,
      canonicalSuiteCurrent: true,
      completionMode: 'guest',
      gradedCases: [caseA, caseB],
      selectedCase: null,
      independentModeRef: { current: false },
      draftRef: { current: 'func search(nums []int, target int) int { return target }' },
      runningRef: { current: false },
      running: false,
      result: null,
      clear: vi.fn(),
      setIoOpen: vi.fn(),
      setWarning: vi.fn(),
      setTimerRunning: vi.fn(),
      ...overrides,
    }),
  );
}

describe('passed-case evidence identity', () => {
  it('keeps the already-empty passed set when evidence is invalidated', () => {
    // Every keystroke invalidates; a fresh empty Set each time broke the console memo.
    const { result } = renderController();
    const before = result.current.passedCaseIds;
    act(() => result.current.invalidateSuiteEvidence());
    expect(result.current.passedCaseIds).toBe(before);
    expect(result.current.passedCaseIds.size).toBe(0);
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  runCodeMock.mockReset();
  assessmentMocks.beginMockAssessmentVerification.mockReturnValue('verification-token');
  schedulerMocks.recordRunPassed.mockReturnValue(true);
  schedulerMocks.isReviewDue.mockReturnValue(false);
  activationMocks.completeFirstRun.mockReturnValue(null);
  lastJudgedSource = '';
  lastChallengeRequest = { problemId: '', contentVersion: '', language: '' };
  attestationMocks.createRunChallenge.mockImplementation(async (request) => {
    lastChallengeRequest = request;
    return {
      ok: true,
      status: 201,
      data: {
        challenge: 'opaque-challenge',
        expiresAt: '2026-08-11T18:00:00Z',
        policyVersion: 'canonical-v2',
      },
    };
  });
  attestationMocks.judgeTrustedRun.mockImplementation(async ({ source }: { source: string }) => {
    lastJudgedSource = source;
    return { ok: true, status: 200, data: { result: 'opaque-result' } };
  });
  attestationMocks.verifyTrustedRunResult.mockImplementation(async () => ({
    ok: true,
    status: 200,
    data: {
      ok: true,
      problemId: lastChallengeRequest.problemId,
      contentVersion: lastChallengeRequest.contentVersion,
      policyVersion: 'canonical-v2',
      language: lastChallengeRequest.language,
      sourceSha256: sha256(lastJudgedSource),
      runPassed: true,
      replayed: false,
    },
  }));
  buildSingleMock.mockReturnValue({
    ok: true,
    program: { source: 'single-src', harness: '', stdin: '', entrypoint: 'search' },
  });
  buildSuiteMock.mockReturnValue({
    ok: true,
    program: { source: 'suite-src', harness: '', stdin: '', entrypoint: 'suite of 2 cases' },
  });
});

describe('useRunStudioController triggerRunAll', () => {
  it('runs the whole suite as ONE program when markers parse', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderController();
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(runCodeMock).toHaveBeenCalledTimes(1);
    expect(runCodeMock).toHaveBeenCalledWith(expect.objectContaining({ code: 'suite-src' }));
    expect(buildSingleMock).not.toHaveBeenCalled();
    expect(result.current.suiteReport?.cases).toHaveLength(2);
    expect(result.current.suiteReport?.cases.every((item) => item.passed)).toBe(true);
    expect(result.current.suiteReport?.cases.map((item) => item.result.stdout)).toEqual(['3', '9']);
    expect(result.current.passedCaseIds).toEqual(new Set(['case-a', 'case-b']));
    expect(result.current.suiteRunning).toBe(false);
  });

  it('reports an empty wallet as a refusal, not as a broken runner', async () => {
    // A denial arrives on the same channel as an outage, and routing it there
    // told a learner with no tokens that the code runner was down — and then
    // put them in a cooldown for a run they could have fixed by upgrading.
    const onSuiteDenied = vi.fn();
    runCodeMock.mockResolvedValue(
      runResult({
        ok: false,
        error: 'You are out of tokens for this month.',
        denied: { reason: 'insufficient', message: 'You are out of tokens for this month.' },
      }),
    );
    const { result } = renderController({ onSuiteDenied });
    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(onSuiteDenied).toHaveBeenCalledWith(expect.objectContaining({ reason: 'insufficient' }));
    // No outage treatment: no warning, no cooldown, no half-populated report.
    expect(result.current.cooldownSeconds).toBe(0);
    expect(result.current.suiteRunning).toBe(false);
    expect(result.current.suiteReport).toBeNull();
    // And it never fanned out into per-case runs against a wallet that just
    // refused the first one.
    expect(runCodeMock).toHaveBeenCalledTimes(1);
  });

  it('keeps an unparseable hosted suite to one execution', async () => {
    runCodeMock
      .mockResolvedValueOnce(runResult({ stdout: 'panic: markers missing' }))
      .mockResolvedValueOnce(runResult({ stdout: '3\n' }))
      .mockResolvedValueOnce(runResult({ stdout: '9\n' }));
    const { result } = renderController();
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(runCodeMock).toHaveBeenCalledTimes(1);
    expect(buildSingleMock).not.toHaveBeenCalled();
    expect(result.current.suiteRunning).toBe(false);
  });

  it('falls back to per-case runs when a browser-local combined run fails', async () => {
    runCodeMock
      .mockResolvedValueOnce(
        runResult({ ok: false, engine: 'worker', exitCode: 2, stderr: 'compile error' }),
      )
      .mockResolvedValueOnce(runResult({ engine: 'worker', stdout: '3\n' }))
      .mockResolvedValueOnce(runResult({ engine: 'worker', stdout: '8\n' }));
    const { result } = renderController({ lang: 'javascript' });
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(runCodeMock).toHaveBeenCalledTimes(3);
    expect(result.current.suiteReport?.cases.map((item) => item.passed)).toEqual([true, false]);
    expect(result.current.passedCaseIds).toEqual(new Set(['case-a']));
    expect(assessmentMocks.recordMockAssessmentOutcome).toHaveBeenCalledWith(
      'learner-a:1',
      expect.stringMatching(/^suite-item-/),
      'attempted',
      expect.any(Number),
    );
  });

  it('falls back to per-case runs when the suite program cannot be built', async () => {
    buildSuiteMock.mockReturnValue({ ok: false, error: 'solution runs its own main' });
    runCodeMock
      .mockResolvedValueOnce(runResult({ stdout: '3\n' }))
      .mockResolvedValueOnce(runResult({ stdout: '9\n' }));
    const { result } = renderController({ lang: 'javascript' });
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(runCodeMock).toHaveBeenCalledTimes(2);
    expect(runCodeMock).not.toHaveBeenCalledWith(expect.objectContaining({ code: 'suite-src' }));
    expect(result.current.suiteReport?.cases.every((item) => item.passed)).toBe(true);
  });

  it('surfaces an infra error immediately instead of cascading into per-case retries', async () => {
    const setWarning = vi.fn();
    runCodeMock.mockResolvedValueOnce(
      runResult({ ok: false, stdout: '', stderr: '', error: 'Run service unreachable' }),
    );
    const itemId = `suite-item-${(itemCounter += 1)}`;
    const { result } = renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId,
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'go',
        reference: '',
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'trusted',
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: false },
        draftRef: { current: 'func search(nums []int, target int) int { return target }' },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning,
        setTimerRunning: vi.fn(),
      }),
    );
    await act(async () => {
      await result.current.triggerRunAll();
    });
    // Only the single combined-program attempt — never falls through to N per-case retries.
    expect(runCodeMock).toHaveBeenCalledTimes(1);
    expect(buildSingleMock).not.toHaveBeenCalled();
    expect(result.current.suiteRunning).toBe(false);
    expect(setWarning).toHaveBeenCalledWith(expect.stringContaining('Run service unreachable'));
  });

  it('stops mid per-case run on an infra error instead of retrying every remaining case', async () => {
    const setWarning = vi.fn();
    buildSuiteMock.mockReturnValue({ ok: false, error: 'solution runs its own main' });
    runCodeMock
      .mockResolvedValueOnce(runResult({ stdout: '3\n' }))
      .mockResolvedValueOnce(
        runResult({ ok: false, stdout: '', stderr: '', error: 'Timed out after 16000ms' }),
      );
    const itemId = `suite-item-${(itemCounter += 1)}`;
    const { result } = renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId,
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'javascript',
        reference: '',
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'guest',
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: false },
        draftRef: { current: 'func search(nums []int, target int) int { return target }' },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning,
        setTimerRunning: vi.fn(),
      }),
    );
    await act(async () => {
      await result.current.triggerRunAll();
    });
    // One combined attempt (fallback) + exactly the cases run before hitting the infra error.
    expect(runCodeMock).toHaveBeenCalledTimes(2);
    expect(result.current.suiteRunning).toBe(false);
    expect(setWarning).toHaveBeenCalledWith(expect.stringContaining('Timed out after 16000ms'));
  });
  it('records a local build failure as a failing case, not a runner outage', async () => {
    const setWarning = vi.fn();
    buildSuiteMock.mockReturnValue({ ok: false, error: 'solution runs its own main' });
    buildSingleMock
      .mockReturnValueOnce({
        ok: true,
        program: { source: 'single-src', harness: '', stdin: '', entrypoint: 'search' },
      })
      .mockReturnValueOnce({ ok: false, error: 'No runnable Go function was found.' });
    runCodeMock.mockResolvedValue(runResult({ stdout: '3\n' }));
    const itemId = `suite-item-${(itemCounter += 1)}`;
    const { result } = renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId,
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'javascript',
        reference: '',
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'guest',
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: false },
        draftRef: { current: 'func search(nums []int, target int) int { return target }' },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning,
        setTimerRunning: vi.fn(),
      }),
    );
    await act(async () => {
      await result.current.triggerRunAll();
    });
    // The build never reached the sandbox, so only the first case was run — and the
    // suite keeps going instead of blaming the runner.
    expect(runCodeMock).toHaveBeenCalledTimes(1);
    expect(result.current.suiteReport?.cases.map((item) => item.passed)).toEqual([true, false]);
    expect(result.current.suiteReport?.cases[1]?.result.stderr).toContain(
      'No runnable Go function was found.',
    );
    expect(setWarning).not.toHaveBeenCalledWith(
      expect.stringContaining("Couldn't reach the code runner"),
    );
  });

  it('stops naming Start fresh once it is taken — the action is no longer rendered', async () => {
    const setWarning = vi.fn();
    const draft = 'func search(nums []int, target int) int { return target }';
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const itemId = `suite-item-${(itemCounter += 1)}`;
    const { result } = renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId,
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'go',
        // Started fresh, then typed the reference back out: still not independent.
        reference: draft,
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'guest',
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: true },
        draftRef: { current: draft },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning,
        setTimerRunning: vi.fn(),
      }),
    );
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(setWarning).toHaveBeenCalledWith(expect.stringContaining('too closely'));
    expect(setWarning).not.toHaveBeenCalledWith(expect.stringContaining('Start fresh'));
  });

  it('labels a sandbox kill as a time limit instead of an ordinary failure', async () => {
    buildSuiteMock.mockReturnValue({ ok: false, error: 'solution runs its own main' });
    runCodeMock
      .mockResolvedValueOnce(runResult({ stdout: '3\n' }))
      // Piston's run_timeout kill: null exit code, no stderr, no infra error.
      .mockResolvedValueOnce(runResult({ ok: false, exitCode: null, stdout: '', timeMs: 3000 }));
    const { result } = renderController({ lang: 'javascript' });
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(result.current.suiteReport?.cases.map((item) => item.verdict)).toEqual([
      'accepted',
      'time-limit-exceeded',
    ]);
    expect(result.current.history[0]?.verdict).toBe('time-limit-exceeded');
  });

  it('attributes a local build failure to the learner as a compile error', async () => {
    buildSuiteMock.mockReturnValue({ ok: false, error: 'solution runs its own main' });
    buildSingleMock.mockReturnValue({ ok: false, error: 'No runnable Go function was found.' });
    const { result } = renderController();
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(
      result.current.suiteReport?.cases.every((item) => item.verdict === 'compile-error'),
    ).toBe(true);
  });
});

describe('useRunStudioController review seeding', () => {
  function renderIndependentController(itemId: string, deferReviewScheduling = false) {
    return renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId,
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'go',
        reference: 'func other() {}',
        runnable: true,
        canonicalSuiteCurrent: true,
        deferReviewScheduling,
        completionMode: 'trusted',
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: true },
        draftRef: { current: 'func search(nums []int, target int) int { return target }' },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning: vi.fn(),
        setTimerRunning: vi.fn(),
      }),
    );
  }

  it('keeps a Free solve in this browser: latch and review, but no submission or learning event', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    schedulerMocks.recordSubmission.mockClear();
    vi.mocked(recordLearningEvent).mockClear();
    const { result } = renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId: 'free-seed-item',
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'go',
        reference: 'func other() {}',
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'trusted',
        savePersonalization: false,
        saveLocally: true,
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: true },
        draftRef: { current: 'func search(nums []int, target int) int { return target }' },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning: vi.fn(),
        setTimerRunning: vi.fn(),
      }),
    );
    await act(async () => {
      await result.current.triggerRunAll();
      await result.current.triggerSubmit();
    });
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledWith('free-seed-item', 'v1');
    expect(schedulerMocks.scheduleReview).toHaveBeenCalledWith('free-seed-item', true);
    expect(schedulerMocks.recordSubmission).not.toHaveBeenCalled();
    expect(recordLearningEvent).not.toHaveBeenCalled();
  });

  it('seeds a review card the first time the canonical suite passes', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderIndependentController('seed-item');
    await act(async () => {
      await result.current.triggerRunAll();
      await result.current.triggerSubmit();
    });
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledWith('seed-item', 'v1');
    expect(schedulerMocks.scheduleReview).toHaveBeenCalledWith('seed-item', true);
  });

  it('surfaces the next public problem and Free-plan handoff after activation', async () => {
    activationMocks.completeFirstRun.mockReturnValue({ itemId: 'seed-item' });
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderIndependentController('seed-item');
    await act(async () => {
      await result.current.triggerRunAll();
      await result.current.triggerSubmit();
    });
    expect(result.current.activationFollowup).toEqual({
      nextItemId: 'next-public',
      nextTitle: 'Next public problem',
      reviewScheduled: true,
      solveSaved: true,
    });
  });

  it('schedules the activation review after a failing first judged suite', async () => {
    activationMocks.completeFirstRun.mockReturnValue({ itemId: 'seed-item' });
    runCodeMock.mockResolvedValue(
      runResult({
        stdout: [
          suiteCaseMarker(0, 'BEGIN'),
          '3',
          suiteCaseMarker(0, 'END'),
          suiteCaseMarker(1, 'BEGIN'),
          '8',
          suiteCaseMarker(1, 'END'),
          '',
        ].join('\n'),
      }),
    );
    const { result } = renderIndependentController('seed-item');
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(schedulerMocks.scheduleReview).toHaveBeenCalledWith('seed-item', false);
    expect(result.current.activationFollowup).toEqual({
      nextItemId: 'next-public',
      nextTitle: 'Next public problem',
      reviewScheduled: true,
      solveSaved: false,
    });
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });

  it('does not re-grade the card when an already-passed problem is run again', async () => {
    // The progress latch reports "already latched" and the card is not due;
    // the deck must not see a review.
    schedulerMocks.recordRunPassed.mockReturnValue(false);
    schedulerMocks.isReviewDue.mockReturnValue(false);
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderIndependentController('repeat-item');
    await act(async () => {
      await result.current.triggerRunAll();
      await result.current.triggerSubmit();
    });
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalled();
    expect(schedulerMocks.scheduleReview).not.toHaveBeenCalled();
  });

  it('reschedules a due card when a later green run does not newly latch', async () => {
    schedulerMocks.recordRunPassed.mockReturnValue(false);
    schedulerMocks.isReviewDue.mockReturnValue(true);
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderIndependentController('due-again');
    await act(async () => {
      await result.current.triggerRunAll();
      await result.current.triggerSubmit();
    });
    expect(schedulerMocks.scheduleReview).toHaveBeenCalledWith('due-again', true);
  });

  it('leaves an active due card untouched until DueReviewBar submits its awaited grade', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderIndependentController('due-item', true);
    await act(async () => {
      await result.current.triggerRunAll();
      await result.current.triggerSubmit();
    });
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledWith('due-item', 'v1');
    expect(schedulerMocks.scheduleReview).not.toHaveBeenCalled();
  });
});

describe('useRunStudioController trusted completion', () => {
  const source = 'func search(nums []int, target int) int { return target }';

  function renderTrustedController(
    options: {
      completionMode?: 'trusted' | 'unavailable';
      itemId?: string;
      lang?: string;
      draftRef?: { current: string };
      unavailableMessage?: string;
      verificationAudienceKey?: string;
      setWarning?: (warning: string | null) => void;
      onSuiteCharged?: UseRunStudioControllerArgs['onSuiteCharged'];
      onContentVersionStale?: () => void;
    } = {},
  ) {
    const draftRef = options.draftRef ?? { current: source };
    const itemId = options.itemId ?? 'trusted-item';
    const lang = options.lang ?? 'go';
    const verificationAudienceKey = options.verificationAudienceKey ?? 'learner-a:1';
    return {
      draftRef,
      ...renderHook(
        (props: { verificationAudienceKey: string }) =>
          useRunStudioController({
            practiceAllowed: true,
            verificationAudienceKey: props.verificationAudienceKey,
            mockAssessmentAudience: props.verificationAudienceKey as MockAssessmentAudience,
            itemId,
            contentVersion: 'v1',
            skillIds: ['arrays'],
            methodKey: 'method',
            lang,
            reference: 'func other() {}',
            runnable: true,
            canonicalSuiteCurrent: true,
            completionMode: options.completionMode ?? 'trusted',
            ...(options.unavailableMessage
              ? { verificationUnavailableMessage: options.unavailableMessage }
              : {}),
            gradedCases: [caseA, caseB],
            selectedCase: null,
            independentModeRef: { current: true },
            draftRef,
            runningRef: { current: false },
            running: false,
            result: null,
            clear: vi.fn(),
            setIoOpen: vi.fn(),
            setWarning: options.setWarning ?? vi.fn(),
            setTimerRunning: vi.fn(),
            ...(options.onSuiteCharged ? { onSuiteCharged: options.onSuiteCharged } : {}),
            ...(options.onContentVersionStale
              ? { onContentVersionStale: options.onContentVersionStale }
              : {}),
          }),
        { initialProps: { verificationAudienceKey } },
      ),
    };
  }

  it('stops Submit before any charge when the judge cannot certify the problem here', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    attestationMocks.trustedJudgeAvailability.mockResolvedValueOnce('unavailable' as never);
    const { result } = renderTrustedController();
    await act(async () => {
      await result.current.triggerRunAll();
    });
    await act(async () => {
      await result.current.triggerSubmit();
    });
    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    expect(attestationMocks.judgeTrustedRun).not.toHaveBeenCalled();
    expect(result.current.verificationState).toMatchObject({
      status: 'unavailable',
      message: expect.stringContaining('Nothing was charged'),
    });
  });

  async function submitAfterGreenSuite(controller: ReturnType<typeof renderTrustedController>) {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    await act(async () => {
      await controller.result.current.triggerRunAll();
    });
    await act(async () => {
      await controller.result.current.triggerSubmit();
    });
  }

  it('hands a busy judge its challenge back and says the submit was not charged', async () => {
    attestationMocks.judgeTrustedRun.mockResolvedValueOnce({
      ok: false,
      status: 429,
      error: 'Trusted judge is at capacity.',
      code: 'judge-busy',
      retryAfterSeconds: 30,
    });
    attestationMocks.releaseRunChallenge.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        released: true,
        refunded: true,
        retryAfterSeconds: 30,
        quota: { unlimited: false, limit: 10, remaining: 7, resets_at: '2026-12-16T00:00:00Z' },
      },
    });
    const onSuiteCharged = vi.fn();
    const controller = renderTrustedController({ onSuiteCharged });

    await submitAfterGreenSuite(controller);

    const nonce = attestationMocks.createRunChallenge.mock.calls[0]![0].nonce;
    expect(attestationMocks.releaseRunChallenge).toHaveBeenCalledWith(
      { nonce, code: 'judge-busy', retryAfterSeconds: 30 },
      expect.any(AbortSignal),
    );
    expect(onSuiteCharged).toHaveBeenLastCalledWith(undefined, {
      limit: 10,
      remaining: 7,
      resetsAt: '2026-12-16T00:00:00Z',
    });
    expect(controller.result.current.verificationState).toEqual({
      status: 'unavailable',
      message: expect.stringMatching(/about 30 seconds.*This submit was not charged\./),
    });
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();

    // The released challenge is revoked, so the next submit mints a fresh one.
    await act(async () => {
      await controller.result.current.triggerSubmit();
    });
    expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(2);
    expect(attestationMocks.createRunChallenge.mock.calls[1]![0].nonce).not.toBe(nonce);
  });

  it('says the submit still counts once the day of refunds is spent', async () => {
    attestationMocks.judgeTrustedRun.mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'Trusted judge is unavailable.',
      code: 'runner-oom',
    });
    attestationMocks.releaseRunChallenge.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { released: false, refunded: false, reason: 'daily-limit' },
    });
    const controller = renderTrustedController();

    await submitAfterGreenSuite(controller);

    expect(controller.result.current.verificationState).toEqual({
      status: 'unavailable',
      message: expect.stringContaining('This submit still counts against your allowance'),
    });
    // Not released: the paid challenge stays valid and the retry reuses it.
    await act(async () => {
      await controller.result.current.triggerSubmit();
    });
    expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(1);
    expect(attestationMocks.judgeTrustedRun).toHaveBeenCalledTimes(2);
  });

  it('does not release a refusal the judge made after judging the source', async () => {
    attestationMocks.judgeTrustedRun.mockResolvedValueOnce({
      ok: false,
      status: 429,
      error: 'Too many trusted judge requests. Wait a moment and try again.',
      code: 'rate-limited',
    });
    const controller = renderTrustedController();

    await submitAfterGreenSuite(controller);

    expect(attestationMocks.releaseRunChallenge).not.toHaveBeenCalled();
    expect(controller.result.current.verificationState.status).toBe('unavailable');
  });

  it('reloads a problem that changed before anything is charged', async () => {
    attestationMocks.createRunChallenge.mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'this problem changed; reload it and submit again',
      code: 'content-version-stale',
    });
    const setWarning = vi.fn();
    const onContentVersionStale = vi.fn();
    const controller = renderTrustedController({ setWarning, onContentVersionStale });

    await submitAfterGreenSuite(controller);

    expect(onContentVersionStale).toHaveBeenCalledTimes(1);
    expect(setWarning).toHaveBeenLastCalledWith(
      expect.stringContaining('This problem was updated since you opened it'),
    );
    expect(attestationMocks.judgeTrustedRun).not.toHaveBeenCalled();
    expect(controller.result.current.verificationState).toEqual({ status: 'idle' });
  });

  it('completes an assisted pass and says it does not count toward certifications', async () => {
    attestationMocks.verifyTrustedRunResult.mockImplementationOnce(async () => ({
      ok: true,
      status: 200,
      data: {
        ok: true,
        problemId: lastChallengeRequest.problemId,
        contentVersion: lastChallengeRequest.contentVersion,
        policyVersion: 'canonical-v2',
        language: lastChallengeRequest.language,
        sourceSha256: sha256(lastJudgedSource),
        runPassed: true,
        replayed: false,
        assisted: true,
      },
    }));
    const controller = renderTrustedController();

    await submitAfterGreenSuite(controller);

    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledWith('trusted-item', 'v1');
    expect(controller.result.current.verificationState).toEqual({
      status: 'verified',
      replayed: false,
      message: expect.stringContaining('does not count toward certifications'),
    });
  });

  it('shows the judge verdict code and counts on a rejected submission', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const rejection = { code: 'wrong-answer', passed: 4, total: 9 };
    attestationMocks.judgeTrustedRun.mockResolvedValueOnce({
      ok: false,
      status: 422,
      error: 'Trusted judge rejected the run.',
      rejection,
    });
    attestationMocks.trustedJudgeRejectionMessage.mockReturnValueOnce('Wrong answer: 4/9');
    const { result } = renderTrustedController();
    await act(async () => {
      await result.current.triggerRunAll();
    });
    await act(async () => {
      await result.current.triggerSubmit();
    });
    expect(attestationMocks.trustedJudgeRejectionMessage).toHaveBeenCalledWith(rejection);
    expect(result.current.verificationState).toEqual({
      status: 'rejected',
      message: 'Wrong answer: 4/9',
    });
  });

  it('schedules mastery only after challenge, judge, and API consume all succeed', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderTrustedController();

    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.triggerSubmit();
    });

    expect(attestationMocks.createRunChallenge).toHaveBeenCalledWith(
      {
        problemId: 'trusted-item',
        contentVersion: 'v1',
        language: 'go',
        nonce: expect.any(String),
        sourceSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      },
      expect.any(AbortSignal),
    );
    expect(attestationMocks.judgeTrustedRun).toHaveBeenCalledWith(
      { challenge: 'opaque-challenge', source },
      expect.any(AbortSignal),
    );
    expect(attestationMocks.verifyTrustedRunResult).toHaveBeenCalledWith(
      { result: 'opaque-result' },
      expect.any(AbortSignal),
    );
    expect(attestationMocks.verifyTrustedRunResult.mock.invocationCallOrder[0]).toBeLessThan(
      schedulerMocks.recordRunPassed.mock.invocationCallOrder[0]!,
    );
    expect(
      assessmentMocks.beginMockAssessmentVerification.mock.invocationCallOrder[0],
    ).toBeLessThan(attestationMocks.createRunChallenge.mock.invocationCallOrder[0]!);
    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledWith(
      'learner-a:1',
      'trusted-item',
      'verification-token',
      true,
    );
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledWith('trusted-item', 'v1');
    expect(schedulerMocks.scheduleReview).toHaveBeenCalledTimes(1);
    expect(result.current.verificationState).toMatchObject({ status: 'verified', replayed: false });
  });

  it('does not record mastery when secure verification is unavailable up front', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderTrustedController({
      completionMode: 'unavailable',
      unavailableMessage: 'This Java port is not supported by the trusted judge.',
    });

    await act(async () => {
      await result.current.triggerSubmit();
    });

    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(schedulerMocks.scheduleReview).not.toHaveBeenCalled();
    expect(result.current.verificationState).toEqual({
      status: 'unavailable',
      message: 'This Java port is not supported by the trusted judge.',
    });
  });

  it.each([
    [0, 'network'],
    [401, 'auth'],
  ])('does not mint mastery when challenge creation fails with %s (%s)', async (status) => {
    attestationMocks.createRunChallenge.mockResolvedValue({
      ok: false,
      status,
      error: 'not included in UI state',
    });
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderTrustedController();

    await act(async () => {
      await result.current.triggerSubmit();
    });

    expect(result.current.verificationState.status).toBe('unavailable');
    expect(attestationMocks.judgeTrustedRun).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });

  it('treats judge 422 and consume 409 as rejected, never as local mastery', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    attestationMocks.judgeTrustedRun.mockResolvedValueOnce({
      ok: false,
      status: 422,
      error: 'rejected',
    });
    const first = renderTrustedController();
    await act(async () => {
      await first.result.current.triggerSubmit();
    });
    expect(first.result.current.verificationState.status).toBe('rejected');
    expect(attestationMocks.verifyTrustedRunResult).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    first.unmount();

    vi.clearAllMocks();
    schedulerMocks.recordRunPassed.mockReturnValue(true);
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    attestationMocks.createRunChallenge.mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        challenge: 'opaque-challenge',
        expiresAt: '2026-08-11T18:00:00Z',
        policyVersion: 'canonical-v2',
      },
    });
    attestationMocks.judgeTrustedRun.mockResolvedValue({
      ok: true,
      status: 200,
      data: { result: 'opaque-result' },
    });
    attestationMocks.verifyTrustedRunResult.mockResolvedValue({
      ok: false,
      status: 409,
      error: 'conflict',
    });
    const second = renderTrustedController();
    await act(async () => {
      await second.result.current.triggerSubmit();
    });
    expect(second.result.current.verificationState.status).toBe('rejected');
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });

  it('suggests a follow-up only on a new independent verify, never on a repeated submit', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    assessmentMocks.beginMockAssessmentVerification.mockReturnValue(null);
    const controller = renderTrustedController();
    await submitAfterGreenSuite(controller);
    expect(controller.result.current.verificationState).toMatchObject({
      status: 'verified',
      freshSolve: true,
    });
    await act(async () => {
      await controller.result.current.triggerSubmit();
    });
    expect(controller.result.current.verificationState).not.toHaveProperty('freshSolve');
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledTimes(1);
  });

  it('accepts an exact replay but schedules only once for the same source', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    attestationMocks.verifyTrustedRunResult.mockImplementation(async () => ({
      ok: true,
      status: 200,
      data: {
        ok: true,
        problemId: 'trusted-item',
        contentVersion: 'v1',
        policyVersion: 'canonical-v2',
        language: 'go',
        sourceSha256: sha256(lastJudgedSource),
        runPassed: true,
        replayed: true,
      },
    }));
    const { result } = renderTrustedController();

    await act(async () => {
      await result.current.triggerSubmit();
    });
    await act(async () => {
      await result.current.triggerSubmit();
    });

    expect(result.current.verificationState).toMatchObject({ status: 'verified', replayed: true });
    expect(result.current.verificationState).not.toHaveProperty('freshSolve');
    expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(1);
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledTimes(1);
    expect(schedulerMocks.scheduleReview).toHaveBeenCalledTimes(1);
  });

  it('does not reuse verified evidence after the authenticated account changes', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result, rerender } = renderTrustedController({
      verificationAudienceKey: 'learner-a:1',
    });

    await act(async () => {
      await result.current.triggerSubmit();
    });
    rerender({ verificationAudienceKey: 'learner-b:1' });
    await act(async () => {
      await result.current.triggerSubmit();
    });

    expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(2);
    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledTimes(2);
  });

  it('discards a suite result when the authenticated audience changes mid-run', async () => {
    let resolveRun!: (value: RunResult) => void;
    runCodeMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRun = resolve;
      }),
    );
    const { result, rerender } = renderTrustedController({
      itemId: `audience-suite-${(itemCounter += 1)}`,
      verificationAudienceKey: 'learner-a:1',
    });
    let pending!: Promise<void>;

    await act(async () => {
      pending = result.current.triggerRunAll();
      await vi.waitFor(() => expect(runCodeMock).toHaveBeenCalledTimes(1));
    });
    rerender({ verificationAudienceKey: 'learner-b:1' });
    resolveRun(runResult({ stdout: suiteStdout }));
    await act(async () => pending);

    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalled();
    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(schedulerMocks.recordSubmission).not.toHaveBeenCalled();
    expect(activationMocks.completeFirstRun).not.toHaveBeenCalled();
    expect(result.current.history).toHaveLength(0);
  });

  it('clears pending mock verification when an aborted adapter never settles', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    attestationMocks.createRunChallenge.mockReturnValue(new Promise(() => undefined));
    const { result, rerender } = renderTrustedController({
      itemId: 'never-settling-verification',
      verificationAudienceKey: 'learner-a:1',
    });

    await act(async () => {
      void result.current.triggerSubmit();
      await vi.waitFor(() =>
        expect(assessmentMocks.beginMockAssessmentVerification).toHaveBeenCalledTimes(1),
      );
    });
    rerender({ verificationAudienceKey: 'learner-a:2' });

    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledWith(
      'learner-a:1',
      'never-settling-verification',
      'verification-token',
      false,
    );
    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledTimes(1);
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });

  it('does not let an aborted verification clear its replacement pending token', async () => {
    assessmentMocks.beginMockAssessmentVerification
      .mockReturnValueOnce('first-verification-token')
      .mockReturnValueOnce('second-verification-token');
    type ChallengeResponse = {
      ok: true;
      status: number;
      data: { challenge: string; expiresAt: string; policyVersion: string };
    };
    let resolveFirst!: (value: ChallengeResponse) => void;
    let resolveSecond!: (value: ChallengeResponse) => void;
    const firstChallenge = new Promise<ChallengeResponse>((resolve) => {
      resolveFirst = resolve;
    });
    const secondChallenge = new Promise<ChallengeResponse>((resolve) => {
      resolveSecond = resolve;
    });
    attestationMocks.createRunChallenge
      .mockImplementationOnce(async (request) => {
        lastChallengeRequest = request;
        return firstChallenge;
      })
      .mockImplementationOnce(async (request) => {
        lastChallengeRequest = request;
        return secondChallenge;
      });
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result, rerender } = renderTrustedController({
      itemId: 'replacement-pending-verification',
      verificationAudienceKey: 'learner-a:1',
    });
    let firstRun!: Promise<void>;
    let secondRun!: Promise<void>;

    await act(async () => {
      firstRun = result.current.triggerSubmit();
      await vi.waitFor(() => expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(1));
    });
    rerender({ verificationAudienceKey: 'learner-b:1' });
    await act(async () => {
      secondRun = result.current.triggerSubmit();
      await vi.waitFor(() => expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(2));
    });
    await act(async () => {
      resolveFirst({
        ok: true,
        status: 201,
        data: {
          challenge: 'obsolete-challenge',
          expiresAt: '2026-08-11T18:00:00Z',
          policyVersion: 'canonical-v2',
        },
      });
      await firstRun;
    });
    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledTimes(1);
    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledWith(
      'learner-a:1',
      'replacement-pending-verification',
      'first-verification-token',
      false,
    );

    await act(async () => {
      resolveSecond({
        ok: true,
        status: 201,
        data: {
          challenge: 'replacement-challenge',
          expiresAt: '2026-08-11T18:00:00Z',
          policyVersion: 'canonical-v2',
        },
      });
      await secondRun;
    });
    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenNthCalledWith(
      2,
      'learner-b:1',
      'replacement-pending-verification',
      'second-verification-token',
      true,
    );
  });

  it('rejects a late verification after the same user adopts a replacement session', async () => {
    let resolveChallenge!: (value: {
      ok: true;
      status: number;
      data: { challenge: string; expiresAt: string; policyVersion: string };
    }) => void;
    attestationMocks.createRunChallenge.mockReturnValue(
      new Promise((resolve) => {
        resolveChallenge = resolve;
      }),
    );
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result, rerender } = renderTrustedController({
      verificationAudienceKey: 'learner-a:1',
    });
    let pending!: Promise<void>;

    await act(async () => {
      pending = result.current.triggerSubmit();
      await vi.waitFor(() => expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(1));
    });
    rerender({ verificationAudienceKey: 'learner-a:2' });
    resolveChallenge({
      ok: true,
      status: 201,
      data: {
        challenge: 'stale-challenge',
        expiresAt: '2026-08-11T18:00:00Z',
        policyVersion: 'canonical-v2',
      },
    });
    await act(async () => pending);

    expect(attestationMocks.judgeTrustedRun).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledWith(
      'learner-a:1',
      'trusted-item',
      'verification-token',
      false,
    );
    expect(result.current.verificationState.status).toBe('idle');
  });

  it('clears pending mock verification when the verification request rejects', async () => {
    attestationMocks.createRunChallenge.mockRejectedValue(new Error('network failed'));
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderTrustedController();

    await act(async () => {
      await result.current.triggerSubmit();
    });

    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledWith(
      'learner-a:1',
      'trusted-item',
      'verification-token',
      false,
    );
    expect(result.current.verificationState.status).toBe('unavailable');
  });

  it('records a verified re-solve for the active mock even when mastery was already latched', async () => {
    schedulerMocks.recordRunPassed.mockReturnValue(false);
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderTrustedController({ itemId: 'already-mastered' });

    await act(async () => {
      await result.current.triggerRunAll();
      await result.current.triggerSubmit();
    });

    expect(schedulerMocks.recordRunPassed).toHaveBeenCalledWith('already-mastered', 'v1');
    expect(assessmentMocks.recordMockAssessmentOutcome).toHaveBeenNthCalledWith(
      1,
      'learner-a:1',
      'already-mastered',
      'attempted',
      expect.any(Number),
    );
    const completedAt = assessmentMocks.recordMockAssessmentOutcome.mock.calls[1]?.[3];
    expect(assessmentMocks.beginMockAssessmentVerification).toHaveBeenCalledWith(
      'learner-a:1',
      'already-mastered',
      completedAt,
    );
    expect(assessmentMocks.resolveMockAssessmentVerification).toHaveBeenCalledWith(
      'learner-a:1',
      'already-mastered',
      'verification-token',
      true,
    );
    expect(assessmentMocks.recordMockAssessmentOutcome).toHaveBeenCalledTimes(2);
  });

  it('aborts a pending verification when the source changes and blocks a duplicate submit', async () => {
    let resolveChallenge!: (value: {
      ok: true;
      status: number;
      data: { challenge: string; expiresAt: string; policyVersion: string };
    }) => void;
    attestationMocks.createRunChallenge.mockReturnValue(
      new Promise((resolve) => {
        resolveChallenge = resolve;
      }),
    );
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const draftRef = { current: source };
    const { result } = renderTrustedController({ draftRef });
    let pending!: Promise<void>;

    await act(async () => {
      pending = result.current.triggerSubmit();
      await vi.waitFor(() => expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(1));
    });
    await act(async () => {
      await result.current.triggerSubmit();
    });
    expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(1);

    draftRef.current = `${source}\n// changed`;
    act(() => result.current.invalidateSuiteEvidence());
    resolveChallenge({
      ok: true,
      status: 201,
      data: {
        challenge: 'stale-challenge',
        expiresAt: '2026-08-11T18:00:00Z',
        policyVersion: 'canonical-v2',
      },
    });
    await act(async () => pending);

    expect(attestationMocks.judgeTrustedRun).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(result.current.verificationState.status).toBe('idle');
  });

  it.each([
    ['problem', { itemId: 'different-item', lang: 'go' }],
    ['language', { itemId: 'trusted-item', lang: 'python' }],
  ])('ignores a challenge response after the %s changes', async (_label, next) => {
    let resolveChallenge!: (value: {
      ok: true;
      status: number;
      data: { challenge: string; expiresAt: string; policyVersion: string };
    }) => void;
    attestationMocks.createRunChallenge.mockReturnValue(
      new Promise((resolve) => {
        resolveChallenge = resolve;
      }),
    );
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const draftRef = { current: source };
    const { result, rerender } = renderHook(
      (props: { itemId: string; lang: string }) =>
        useRunStudioController({
          practiceAllowed: true,
          itemId: props.itemId,
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: props.lang,
          reference: 'func other() {}',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'trusted',
          gradedCases: [caseA, caseB],
          selectedCase: null,
          independentModeRef: { current: true },
          draftRef,
          runningRef: { current: false },
          running: false,
          result: null,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      { initialProps: { itemId: 'trusted-item', lang: 'go' } },
    );
    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.triggerSubmit();
      await vi.waitFor(() => expect(attestationMocks.createRunChallenge).toHaveBeenCalledTimes(1));
    });

    rerender(next);
    resolveChallenge({
      ok: true,
      status: 201,
      data: {
        challenge: 'stale-challenge',
        expiresAt: '2026-08-11T18:00:00Z',
        policyVersion: 'canonical-v2',
      },
    });
    await act(async () => pending);

    expect(attestationMocks.judgeTrustedRun).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });

  it('waits for explicit submission after a single-case pass', async () => {
    const draftRef = { current: source };
    const { result, rerender } = renderHook(
      ({ runResultValue }: { runResultValue: RunResult | null }) =>
        useRunStudioController({
          practiceAllowed: true,
          itemId: 'trusted-item',
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: 'func other() {}',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'trusted',
          gradedCases: [caseA],
          selectedCase: caseA,
          independentModeRef: { current: true },
          draftRef,
          runningRef: { current: false },
          running: false,
          result: runResultValue,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      { initialProps: { runResultValue: null as RunResult | null } },
    );

    act(() => result.current.beginSingleRun(caseA, true));
    rerender({ runResultValue: runResult({ stdout: '3\n' }) });
    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    await act(async () => result.current.triggerSubmit());
    await waitFor(() => expect(result.current.verificationState.status).toBe('verified'));

    expect(attestationMocks.judgeTrustedRun).toHaveBeenCalledWith(
      { challenge: 'opaque-challenge', source },
      expect.any(AbortSignal),
    );
    expect(schedulerMocks.scheduleReview).toHaveBeenCalledTimes(1);
  });

  it('keeps guest runs local-only without minting mastery', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId: 'guest-item',
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'go',
        reference: 'func other() {}',
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'guest',
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: true },
        draftRef: { current: source },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning: vi.fn(),
        setTimerRunning: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(schedulerMocks.scheduleReview).not.toHaveBeenCalled();
    expect(assessmentMocks.recordMockAssessmentOutcome).toHaveBeenCalledWith(
      'learner-a:1',
      'guest-item',
      'passed',
      expect.any(Number),
    );
    expect(result.current.verificationState.status).toBe('idle');
  });
});

describe('useRunStudioController mock attempt evidence', () => {
  function renderSingleAttempt(selectedCase: RunTestCase | null, cases = [caseA]) {
    const draftRef = {
      current: 'func search(nums []int, target int) int { return target }',
    };
    return renderHook(
      ({ runResultValue }: { runResultValue: RunResult | null }) =>
        useRunStudioController({
          practiceAllowed: true,
          itemId: 'mock-item',
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: 'func other() {}',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'guest',
          gradedCases: cases,
          selectedCase,
          independentModeRef: { current: true },
          draftRef,
          runningRef: { current: false },
          running: false,
          result: runResultValue,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      { initialProps: { runResultValue: null as RunResult | null } },
    );
  }

  it('records a completed failed canonical single-case run as attempted', () => {
    const { result, rerender } = renderSingleAttempt(caseA);

    act(() => result.current.beginSingleRun(caseA, true));
    rerender({ runResultValue: runResult({ stdout: 'wrong\n' }) });

    expect(assessmentMocks.recordMockAssessmentOutcome).toHaveBeenCalledWith(
      'learner-a:1',
      'mock-item',
      'attempted',
      expect.any(Number),
    );
    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalledWith(
      'learner-a:1',
      'mock-item',
      'passed',
      expect.any(Number),
    );
  });

  it('does not turn a shape-only single run into an assessment pass or accepted history', () => {
    const shapeCase: RunTestCase = {
      ...caseA,
      runnerCase: {
        ...caseA.runnerCase!,
        comparator: { kind: 'predicate', predicate: 'any-json' },
      },
    };
    const { result, rerender } = renderSingleAttempt(shapeCase, [shapeCase]);

    act(() => result.current.beginSingleRun(shapeCase, true));
    rerender({ runResultValue: runResult({ stdout: '0\n' }) });

    expect(result.current.history[0]).toMatchObject({ status: 'ran', preview: '0' });
    expect(result.current.history[0]?.verdict).toBeUndefined();
    expect(assessmentMocks.recordMockAssessmentOutcome).toHaveBeenCalledWith(
      'learner-a:1',
      'mock-item',
      'attempted',
      expect.any(Number),
    );
    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalledWith(
      'learner-a:1',
      'mock-item',
      'passed',
      expect.any(Number),
    );
    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
  });

  it('records a completed custom run as attempted', () => {
    const { result, rerender } = renderSingleAttempt(null);

    act(() => result.current.beginSingleRun(null, false));
    rerender({ runResultValue: runResult({ stdout: 'custom output\n' }) });

    expect(assessmentMocks.recordMockAssessmentOutcome).toHaveBeenCalledWith(
      'learner-a:1',
      'mock-item',
      'attempted',
      expect.any(Number),
    );
  });

  it.each([
    ['an aborted run', runResult({ ok: false, error: 'Run canceled' })],
    ['a runner outage', runResult({ ok: false, error: 'Run service error (HTTP 503): down' })],
  ])('does not record %s as an assessment attempt', (_label, failedResult) => {
    const { result, rerender } = renderSingleAttempt(caseA);

    act(() => result.current.beginSingleRun(caseA, true));
    rerender({ runResultValue: failedResult });

    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalled();
  });

  it('discards a single-run result when the authenticated audience changes mid-run', () => {
    type Props = {
      verificationAudienceKey: string;
      running: boolean;
      runResultValue: RunResult | null;
    };
    const draftRef = {
      current: 'func search(nums []int, target int) int { return target }',
    };
    const initialProps: Props = {
      verificationAudienceKey: 'learner-a:1',
      running: false,
      runResultValue: null,
    };
    activationMocks.completeFirstRun.mockReturnValue({ itemId: 'audience-single' });
    const { result, rerender } = renderHook(
      (props: Props) =>
        useRunStudioController({
          practiceAllowed: true,
          verificationAudienceKey: props.verificationAudienceKey,
          mockAssessmentAudience: props.verificationAudienceKey as MockAssessmentAudience,
          itemId: 'audience-single',
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: 'func other() {}',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'trusted',
          gradedCases: [caseA],
          selectedCase: caseA,
          independentModeRef: { current: true },
          draftRef,
          runningRef: { current: props.running },
          running: props.running,
          result: props.runResultValue,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      {
        initialProps,
      },
    );

    act(() => result.current.beginSingleRun(caseA, true));
    rerender({
      verificationAudienceKey: 'learner-b:1',
      running: true,
      runResultValue: null,
    });
    rerender({
      verificationAudienceKey: 'learner-b:1',
      running: false,
      runResultValue: runResult({ stdout: '3\n' }),
    });

    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalled();
    expect(assessmentMocks.beginMockAssessmentVerification).not.toHaveBeenCalled();
    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(schedulerMocks.scheduleReview).not.toHaveBeenCalled();
    expect(activationMocks.completeFirstRun).not.toHaveBeenCalled();
    expect(result.current.history).toHaveLength(0);
  });

  function renderGuestSingleRun(itemId: string) {
    type Props = { runResultValue: RunResult | null };
    return renderHook(
      (props: Props) =>
        useRunStudioController({
          practiceAllowed: true,
          verificationAudienceKey: 'learner-a:1',
          itemId,
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: '',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'guest',
          gradedCases: [caseA],
          selectedCase: caseA,
          independentModeRef: { current: false },
          draftRef: { current: 'func search() {}' },
          runningRef: { current: false },
          running: false,
          result: props.runResultValue,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      { initialProps: { runResultValue: null } as Props },
    );
  }

  it('never claims a saved solve for a first run nothing verified', () => {
    activationMocks.completeFirstRun.mockReturnValue({ itemId: 'guest-first-run' });
    const { result, rerender } = renderGuestSingleRun('guest-first-run');

    act(() => result.current.beginSingleRun(caseA, false));
    rerender({ runResultValue: runResult({ stdout: '3\n' }) });

    expect(result.current.activationFollowup).toEqual({
      nextItemId: 'next-public',
      nextTitle: 'Next public problem',
      reviewScheduled: false,
      solveSaved: false,
    });
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });

  it('keeps the one-time activation for a run that errored', () => {
    activationMocks.completeFirstRun.mockReturnValue({ itemId: 'guest-error-run' });
    const { result, rerender } = renderGuestSingleRun('guest-error-run');

    act(() => result.current.beginSingleRun(caseA, false));
    rerender({
      runResultValue: runResult({ ok: false, exitCode: 1, stderr: 'syntax error' }),
    });

    expect(result.current.history).toHaveLength(1);
    expect(result.current.history[0]?.status).toBe('error');
    expect(activationMocks.completeFirstRun).not.toHaveBeenCalled();
    expect(result.current.activationFollowup).toBeNull();
  });

  it('hides the previous audience’s run history and activation follow-up', () => {
    activationMocks.completeFirstRun.mockReturnValue({ itemId: 'audience-history' });
    type Props = { verificationAudienceKey: string; runResultValue: RunResult | null };
    const { result, rerender } = renderHook(
      (props: Props) =>
        useRunStudioController({
          practiceAllowed: true,
          verificationAudienceKey: props.verificationAudienceKey,
          itemId: 'audience-history',
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: '',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'guest',
          gradedCases: [caseA],
          selectedCase: caseA,
          independentModeRef: { current: false },
          draftRef: { current: 'func search() {}' },
          runningRef: { current: false },
          running: false,
          result: props.runResultValue,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      {
        initialProps: { verificationAudienceKey: 'learner-a:1', runResultValue: null } as Props,
      },
    );

    act(() => result.current.beginSingleRun(caseA, false));
    rerender({
      verificationAudienceKey: 'learner-a:1',
      runResultValue: runResult({ stdout: '3\n' }),
    });
    expect(result.current.history).toHaveLength(1);
    expect(result.current.activationFollowup?.nextItemId).toBe('next-public');

    rerender({ verificationAudienceKey: 'learner-b:1', runResultValue: null });
    expect(result.current.history).toHaveLength(0);
    expect(result.current.activationFollowup).toBeNull();
  });

  it('isolates persisted run history and clearing by account', () => {
    const itemId = `account-history-${(itemCounter += 1)}`;
    const entry = {
      at: Date.now(),
      status: 'passed' as const,
      caseLabel: 'Suite',
      ms: 240,
      preview: '2/2 passed',
      code: 'private source from account A',
    };
    appendRunHistory('learner-a', itemId, 'method', entry);
    try {
      const options: Partial<UseRunStudioControllerArgs> = {
        itemId,
        completionMode: 'trusted',
        savePersonalization: true,
        historyOwnerId: 'learner-a',
        verificationAudienceKey: 'learner-a:1',
      };
      const view = renderController(options);
      expect(view.result.current.history[0]?.code).toBe(entry.code);

      Object.assign(options, {
        historyOwnerId: 'learner-b',
        verificationAudienceKey: 'learner-b:1',
      });
      view.rerender();
      expect(view.result.current.history).toHaveLength(0);
      act(() => view.result.current.onClearHistory());
      expect(readRunHistory('learner-a', itemId, 'method')[0]?.code).toBe(entry.code);

      Object.assign(options, {
        historyOwnerId: 'learner-a',
        verificationAudienceKey: 'learner-a:2',
      });
      view.rerender();
      expect(view.result.current.history[0]?.code).toBe(entry.code);
      view.unmount();
    } finally {
      clearRunHistory('learner-a', itemId, 'method');
      clearRunHistory('learner-b', itemId, 'method');
    }
  });
});

describe('useRunStudioController runner cooldown', () => {
  it('pauses runs after the runner rate-limits and explains why', async () => {
    const setWarning = vi.fn();
    runCodeMock.mockResolvedValue(
      runResult({
        ok: false,
        error:
          'Run service error (HTTP 429): Too many run requests from this client. Try again shortly.',
      }),
    );
    const itemId = `suite-item-${(itemCounter += 1)}`;
    const { result } = renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId,
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'go',
        reference: '',
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'guest',
        gradedCases: [caseA, caseB],
        selectedCase: null,
        independentModeRef: { current: false },
        draftRef: { current: 'func search(nums []int, target int) int { return target }' },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning,
        setTimerRunning: vi.fn(),
      }),
    );
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(setWarning).toHaveBeenCalledWith(
      expect.stringContaining('Too many run requests from this client'),
    );
    expect(result.current.cooldownSeconds).toBeGreaterThan(0);

    // Running again while cooling must not reach the runner at all.
    runCodeMock.mockClear();
    await act(async () => {
      await result.current.triggerRunAll();
    });
    expect(runCodeMock).not.toHaveBeenCalled();
  });

  it('pauses and explains after a single run is rate-limited', () => {
    const setWarning = vi.fn();
    // A single run is where the proxy's per-IP budget is actually spent. The
    // result identity is what the history effect dedupes on, so build it once.
    const rateLimited = runResult({
      ok: false,
      exitCode: null,
      error: 'Run service error (HTTP 429): Too many run requests from this client.',
    });
    const itemId = `suite-item-${(itemCounter += 1)}`;
    const { result, rerender } = renderHook(
      ({ runResultValue }) =>
        useRunStudioController({
          practiceAllowed: true,
          itemId,
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: '',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'guest',
          gradedCases: [caseA, caseB],
          selectedCase: caseA,
          independentModeRef: { current: false },
          draftRef: { current: 'func search(nums []int, target int) int { return target }' },
          runningRef: { current: false },
          running: false,
          result: runResultValue,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning,
          setTimerRunning: vi.fn(),
        }),
      { initialProps: { runResultValue: null as RunResult | null } },
    );
    act(() => result.current.beginSingleRun(caseA, false));
    rerender({ runResultValue: rateLimited });

    expect(result.current.cooldownSeconds).toBeGreaterThan(0);
    expect(setWarning).toHaveBeenCalledWith(
      expect.stringContaining('Too many run requests from this client'),
    );
    expect(result.current.history[0]?.verdict).toBe('internal-error');
  });
});

describe('useRunStudioController suite charge key', () => {
  // The batch's charge key is what makes a retry free: the debit is idempotent
  // on it, so a click that never reached the sandbox hands it back. It must NOT
  // be handed back once the proxy or the API is finished with it, or every
  // later click presents the same refused token and "Run tests" stays dead.
  const outOfTokens = 'You are out of tokens for this month.';
  const expiredRun = 'This run has expired. Start a new run.';
  const charged = { cost: 1, balance: 9, unlimited: false };
  const emptyWallet = runResult({
    ok: false,
    error: outOfTokens,
    denied: { reason: 'insufficient', message: outOfTokens },
  });
  const noAnswer = runResult({ ok: false, error: 'Timed out after 16000ms' });
  const closedWindow = runResult({
    ok: false,
    error: expiredRun,
    denied: { reason: 'unavailable', message: expiredRun },
  });
  const spentToken = runResult({
    ok: false,
    error: 'Run service error (HTTP 409): This run token was already used. Start a new run.',
    charged,
  });
  const unverifiableToken = runResult({
    ok: false,
    error: 'Run service error (HTTP 401): A short-lived run token is required.',
    charged,
  });

  /** The charge key each combined-program run presented, in click order. */
  const suiteKeys = () =>
    runCodeMock.mock.calls
      .filter(([request]) => request.code === 'suite-src')
      .map(([request]) => request.meterAttempt);

  async function clickRunTests(result: { current: { triggerRunAll: () => Promise<void> } }) {
    await act(async () => {
      await result.current.triggerRunAll();
    });
  }

  it.each([
    ['an empty wallet', emptyWallet],
    ['a run that got no answer', noAnswer],
  ])('hands the key back after %s, so the retry is free', async (_label, refusal) => {
    runCodeMock
      .mockResolvedValueOnce(refusal)
      .mockResolvedValueOnce(runResult({ stdout: suiteStdout }));
    const { result } = renderController();
    await clickRunTests(result);
    await clickRunTests(result);

    const [first, second] = suiteKeys();
    expect(first).toEqual(expect.any(String));
    expect(second).toBe(first);
  });

  it('does not pass one audience’s suite retry key to another', async () => {
    runCodeMock
      .mockResolvedValueOnce(emptyWallet)
      .mockResolvedValueOnce(runResult({ stdout: suiteStdout }));
    const { result, rerender } = renderHook(
      ({ verificationAudienceKey }: { verificationAudienceKey: string }) =>
        useRunStudioController({
          practiceAllowed: true,
          verificationAudienceKey,
          itemId: 'audience-suite-key',
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: '',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'guest',
          gradedCases: [caseA, caseB],
          selectedCase: null,
          independentModeRef: { current: false },
          draftRef: { current: 'func search() {}' },
          runningRef: { current: false },
          running: false,
          result: null,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      { initialProps: { verificationAudienceKey: 'learner-a:1' } },
    );

    await clickRunTests(result);
    rerender({ verificationAudienceKey: 'learner-b:1' });
    await clickRunTests(result);

    const [first, second] = suiteKeys();
    expect(first).toEqual(expect.any(String));
    expect(second).not.toBe(first);
  });

  it.each([
    ['a paid window the API has closed', closedWindow],
    ['a token the proxy already spent', spentToken],
    ['a token the proxy could not verify', unverifiableToken],
  ])('buys a new key after %s', async (_label, refusal) => {
    runCodeMock
      .mockResolvedValueOnce(refusal)
      .mockResolvedValueOnce(runResult({ stdout: suiteStdout }));
    const { result } = renderController();
    await clickRunTests(result);
    await clickRunTests(result);

    const [first, second] = suiteKeys();
    expect(first).toEqual(expect.any(String));
    expect(second).not.toBe(first);
  });

  it.each([
    ['an empty wallet', emptyWallet],
    ['a run that got no answer', noAnswer],
  ])(
    'does not present the spent batch key again after %s on a single case',
    async (_label, refusal) => {
      // The per-case fallback only follows a combined program that ran, so that
      // program's token is spent; each case then presents a key of its own, and a
      // refusal there says nothing that makes the batch's key worth replaying.
      runCodeMock
        .mockResolvedValueOnce(
          runResult({ ok: false, engine: 'worker', exitCode: 2, stderr: 'compile error' }),
        )
        .mockResolvedValueOnce(refusal)
        .mockResolvedValueOnce(runResult({ stdout: suiteStdout }));
      const { result } = renderController();
      await clickRunTests(result);
      await clickRunTests(result);

      const [first, second] = suiteKeys();
      expect(first).toEqual(expect.any(String));
      expect(second).not.toBe(first);
    },
  );
});

const hiddenCase: RunTestCase = {
  id: 'hidden-scale',
  label: 'Hidden 1',
  detail: 'Held-out large input · 4,000 elements',
  input: { nums: [7, 8], target: 15 },
  visibility: 'hidden',
  runnerCase: {
    id: 'hidden-scale',
    inputId: 'hidden-scale',
    comparator: { kind: 'exact', expected: 15 },
  },
};

const hiddenSuiteStdout = [
  suiteCaseMarker(0, 'BEGIN'),
  '3',
  suiteCaseMarker(0, 'END'),
  suiteCaseMarker(1, 'BEGIN'),
  '9',
  suiteCaseMarker(1, 'END'),
  suiteCaseMarker(2, 'BEGIN'),
  '15',
  suiteCaseMarker(2, 'END'),
  '',
].join('\n');

describe('useRunStudioController held-out cases', () => {
  function renderWithHidden(
    cases: RunTestCase[],
    judge?: Parameters<typeof useRunStudioController>[0]['judge'],
    savePersonalization = false,
  ) {
    const itemId = `hidden-item-${(itemCounter += 1)}`;
    return renderHook(() =>
      useRunStudioController({
        practiceAllowed: true,
        itemId,
        contentVersion: 'v1',
        skillIds: [],
        methodKey: 'method',
        lang: 'go',
        reference: 'func other() {}',
        runnable: true,
        canonicalSuiteCurrent: true,
        completionMode: 'guest',
        savePersonalization,
        gradedCases: cases,
        selectedCase: null,
        ...(judge ? { judge } : {}),
        independentModeRef: { current: true },
        draftRef: { current: 'func search(nums []int, target int) int { return target }' },
        runningRef: { current: false },
        running: false,
        result: null,
        clear: vi.fn(),
        setIoOpen: vi.fn(),
        setWarning: vi.fn(),
        setTimerRunning: vi.fn(),
      }),
    );
  }

  it('grades a held-out case the learner never sees an expectation for', async () => {
    buildSuiteMock.mockReturnValue({
      ok: true,
      program: { source: 'suite-src', harness: '', stdin: '', entrypoint: 'suite of 3 cases' },
    });
    runCodeMock.mockResolvedValue(runResult({ stdout: hiddenSuiteStdout }));
    const { result } = renderWithHidden([caseA, caseB, hiddenCase]);
    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(result.current.suiteReport?.total).toBe(3);
    expect(result.current.passedCaseIds.has('hidden-scale')).toBe(true);
    // The held-out case carries no `expected`, so nothing can render one.
    expect(result.current.suiteReport?.cases[2]?.testCase.expected).toBeUndefined();
  });

  it('withholds the pass when only the visible cases succeed', async () => {
    buildSuiteMock.mockReturnValue({
      ok: true,
      program: { source: 'suite-src', harness: '', stdin: '', entrypoint: 'suite of 3 cases' },
    });
    // Visible cases green, held-out case wrong — a hardcoded lookup table looks
    // exactly like this, and it must not earn completion evidence.
    runCodeMock.mockResolvedValue(
      runResult({ stdout: hiddenSuiteStdout.replace('\n15\n', '\n0\n') }),
    );
    const { result } = renderWithHidden([caseA, caseB, hiddenCase]);
    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(result.current.passedCaseIds.has('hidden-scale')).toBe(false);
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });

  it('never latches completion on a suite of shape-only checks', async () => {
    // "Any non-empty value" passes for any answer of the right kind, so a green
    // suite of these is not evidence — printing a plausible list must not mark
    // the problem done.
    const shapeCase: RunTestCase = {
      id: 'case-shape',
      label: 'Case shape',
      detail: '',
      input: { nums: [1, 2] },
      runnerCase: {
        id: 'runner-shape',
        inputId: 'case-shape',
        comparator: { kind: 'predicate', predicate: 'non-empty' },
      },
    };
    buildSuiteMock.mockReturnValue({
      ok: true,
      program: { source: 'suite-src', harness: '', stdin: '', entrypoint: 'suite of 1 case' },
    });
    runCodeMock.mockResolvedValue(
      runResult({
        stdout: [suiteCaseMarker(0, 'BEGIN'), '["anything"]', suiteCaseMarker(0, 'END'), ''].join(
          '\n',
        ),
      }),
    );
    const { result } = renderWithHidden([shapeCase], undefined, true);
    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(result.current.suiteReport?.cases.every((item) => item.passed)).toBe(true);
    expect(result.current.history[0]).toMatchObject({
      status: 'ran',
      preview: '1/1 returned',
    });
    expect(result.current.history[0]?.verdict).toBeUndefined();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(schedulerMocks.scheduleReview).not.toHaveBeenCalled();
    expect(schedulerMocks.recordSubmission).not.toHaveBeenCalled();
    expect(attestationMocks.createRunChallenge).not.toHaveBeenCalled();
    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalledWith(
      'learner-a:1',
      expect.any(String),
      'passed',
      expect.any(Number),
    );
  });

  it('routes every pass/fail decision through the judge seam', async () => {
    const judge = { authority: 'server' as const, grade: vi.fn(() => false) };
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderWithHidden([caseA, caseB], judge);
    await act(async () => {
      await result.current.triggerRunAll();
    });

    // Output that the bundled comparator would accept, refused by the injected
    // judge: the controller never compares outputs itself.
    expect(judge.grade).toHaveBeenCalledTimes(2);
    expect(result.current.suiteReport?.cases.every((item) => item.passed)).toBe(false);
  });

  it('reports one honest measurement for a combined run instead of a per-case average', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout, timeMs: 900 }));
    const { result } = renderWithHidden([caseA, caseB]);
    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(result.current.suiteReport?.measurement).toBe('suite-total');
    expect(result.current.suiteReport?.durationMs).toBe(900);
    // Not 450 apiece: nothing measured a single case.
    expect(result.current.suiteReport?.cases.map((item) => item.result.timeMs)).toEqual([900, 900]);
  });

  it('records a Pro attempt as a submission with the code that produced it', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout, timeMs: 750 }));
    const { result } = renderWithHidden([caseA, caseB], undefined, true);
    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(schedulerMocks.recordSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        id: result.current.history[0]?.submissionId,
        language: 'go',
        verdict: 'accepted',
        passed: 2,
        total: 2,
        runtimeMs: 750,
        code: 'func search(nums []int, target int) int { return target }',
        contentVersion: 'v1',
      }),
    );
    // The Pro history ring keeps the same source for later sessions.
    expect(result.current.history[0]?.submissionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.current.history[0]?.code).toContain('func search');
  });

  it('grades suite cases closed with :ERROR>>> as runtime-error even if pre-crash stdout matched expected JSON', async () => {
    buildSuiteMock.mockReturnValue({
      ok: true,
      program: { source: 'suite-src', harness: '', stdin: '', entrypoint: 'suite of 2 cases' },
    });
    const crashedSuiteStdout = [
      suiteCaseMarker(0, 'BEGIN'),
      '3',
      'Traceback (most recent call last):',
      'RuntimeError: crashed after printing 3',
      suiteCaseMarker(0, 'ERROR'),
      suiteCaseMarker(1, 'BEGIN'),
      '9',
      suiteCaseMarker(1, 'END'),
    ].join('\n');
    runCodeMock.mockResolvedValue(runResult({ stdout: crashedSuiteStdout }));

    const { result } = renderWithHidden([caseA, caseB], undefined, true);
    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(result.current.passedCaseIds.size).toBe(1);
    expect(result.current.history[0]?.verdict).toBe('runtime-error');
    expect(result.current.suiteReport?.cases[0]?.passed).toBe(false);
    expect(result.current.suiteReport?.cases[0]?.verdict).toBe('runtime-error');
    expect(result.current.suiteReport?.cases[0]?.result.ok).toBe(false);
    expect(result.current.suiteReport?.cases[0]?.result.stderr).toContain(
      'RuntimeError: crashed after printing 3',
    );
    expect(result.current.suiteReport?.cases[1]?.passed).toBe(true);
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
  });
});

describe('useRunStudioController when practice is withheld', () => {
  it('runs no suite, so nothing reaches the sandbox or My Learning', async () => {
    runCodeMock.mockResolvedValue(runResult({ stdout: suiteStdout }));
    const { result } = renderController({ practiceAllowed: false });

    await act(async () => {
      await result.current.triggerRunAll();
    });

    expect(runCodeMock).not.toHaveBeenCalled();
    expect(result.current.suiteRunning).toBe(false);
    expect(result.current.suiteReport).toBeNull();
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(schedulerMocks.recordSubmission).not.toHaveBeenCalled();
  });

  it('latches no completion when a single run happens to pass', async () => {
    const blockedSource = 'func search(nums []int, target int) int { return target }';
    const { result, rerender } = renderHook(
      ({ runResultValue }: { runResultValue: RunResult | null }) =>
        useRunStudioController({
          practiceAllowed: false,
          itemId: 'blocked-item',
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: 'func other() {}',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'guest',
          gradedCases: [caseA],
          selectedCase: caseA,
          independentModeRef: { current: true },
          draftRef: { current: blockedSource },
          runningRef: { current: false },
          running: false,
          result: runResultValue,
          clear: vi.fn(),
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      { initialProps: { runResultValue: null as RunResult | null } },
    );

    // The body never calls this for a blocked viewer, but the keyboard path and
    // a stale closure both could — the hook itself has to refuse.
    act(() => result.current.beginSingleRun(caseA, true));
    rerender({ runResultValue: runResult({ stdout: '3\n' }) });

    expect(result.current.passedCaseIds.size).toBe(0);
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalled();
    expect(result.current.verificationState.status).toBe('idle');
  });

  it('aborts and banks no result when practice is revoked during a run', () => {
    const source = 'func search(nums []int, target int) int { return target }';
    const clear = vi.fn();
    const { result, rerender } = renderHook(
      ({ practiceAllowed, runResultValue }) =>
        useRunStudioController({
          practiceAllowed,
          itemId: 'revoked-item',
          contentVersion: 'v1',
          skillIds: [],
          methodKey: 'method',
          lang: 'go',
          reference: 'func other() {}',
          runnable: true,
          canonicalSuiteCurrent: true,
          completionMode: 'guest',
          gradedCases: [caseA],
          selectedCase: caseA,
          independentModeRef: { current: true },
          draftRef: { current: source },
          runningRef: { current: false },
          running: false,
          result: runResultValue,
          clear,
          setIoOpen: vi.fn(),
          setWarning: vi.fn(),
          setTimerRunning: vi.fn(),
        }),
      {
        initialProps: {
          practiceAllowed: true,
          runResultValue: null as RunResult | null,
        },
      },
    );

    act(() => result.current.beginSingleRun(caseA, true));
    rerender({ practiceAllowed: false, runResultValue: null });
    expect(clear).toHaveBeenCalledTimes(1);

    rerender({
      practiceAllowed: false,
      runResultValue: runResult({ stdout: '3\n' }),
    });
    expect(result.current.passedCaseIds.size).toBe(0);
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(activationMocks.completeFirstRun).not.toHaveBeenCalled();
    expect(result.current.history).toHaveLength(0);
    expect(result.current.verificationState.status).toBe('idle');

    // If access returns while the runner still exposes that late result, it
    // must not resurrect the revoked attempt and bank its evidence.
    rerender({
      practiceAllowed: true,
      runResultValue: runResult({ stdout: '3\n' }),
    });
    expect(result.current.passedCaseIds.size).toBe(0);
    expect(schedulerMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(assessmentMocks.recordMockAssessmentOutcome).not.toHaveBeenCalled();
    expect(activationMocks.completeFirstRun).not.toHaveBeenCalled();
    expect(result.current.history).toHaveLength(0);
  });
});
