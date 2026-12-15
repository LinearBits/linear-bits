/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  recordAttempt: vi.fn(),
  pushAttempts: vi.fn(async () => ({ ok: true, status: 200 })),
}));

vi.mock('@/lib/analytics/track', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics/track')>();
  return { ...actual, track: mocks.track };
});
vi.mock('@/store/persistence/progress', () => ({ recordAttempt: mocks.recordAttempt }));
vi.mock('@/platform/api/learningApi', () => ({ pushAttempts: mocks.pushAttempts }));

import {
  capturePublicProblemActivation,
  clearPublicProblemActivation,
  completePublicProblemFirstRun,
  completePublicProblemSignIn,
  importPendingPublicRecall,
  pendingPublicRecallAttempt,
  readPublicProblemActivation,
  resetPublicProblemActivationForTests,
} from './publicProblemActivation';

const ITEM_ID = 'two-sum-sorted';
const COMPLETED_AT = '2026-08-26T15:00:00.000Z';

describe('public problem activation continuation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-26T15:05:00.000Z'));
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    resetPublicProblemActivationForTests();
    vi.clearAllMocks();
    mocks.pushAttempts.mockResolvedValue({ ok: true, status: 200 });
  });

  afterEach(() => vi.useRealTimers());

  it('captures one public recall and records it locally only once', () => {
    window.sessionStorage.setItem(
      `linear-pad.public-recall.v1.${ITEM_ID}`,
      JSON.stringify({
        answer: 'Opposing two pointers',
        completedAt: COMPLETED_AT,
      }),
    );
    window.history.replaceState(
      {},
      '',
      `/learn/studio?item=${ITEM_ID}&focus=problem&auth=signup&recall=public`,
    );

    const first = capturePublicProblemActivation();
    const second = capturePublicProblemActivation();

    expect(first).toMatchObject({
      itemId: ITEM_ID,
      pattern: 'arrays',
      recallOutcome: 'correct',
      recallCompletedAt: COMPLETED_AT,
      returnPath: `/learn/studio?item=${ITEM_ID}&focus=problem&recall=public`,
    });
    expect(second).toEqual(first);
    expect(mocks.recordAttempt).toHaveBeenCalledOnce();
    expect(mocks.recordAttempt).toHaveBeenCalledWith(ITEM_ID, true);
  });

  it('clears both the pending handoff and raw answer on session teardown', () => {
    const recallKey = `linear-pad.public-recall.v1.${ITEM_ID}`;
    window.sessionStorage.setItem(
      recallKey,
      JSON.stringify({ answer: 'Arrays', completedAt: COMPLETED_AT }),
    );
    window.history.replaceState({}, '', `/learn/studio?item=${ITEM_ID}&recall=public`);
    capturePublicProblemActivation();

    clearPublicProblemActivation();

    expect(readPublicProblemActivation()).toBeNull();
    expect(window.sessionStorage.getItem(recallKey)).toBeNull();
  });

  it('does not treat a sentence that merely contains the answer as a recall', () => {
    window.sessionStorage.setItem(
      `linear-pad.public-recall.v1.${ITEM_ID}`,
      JSON.stringify({
        answer: 'Arrays, with two pointers moving inward',
        completedAt: COMPLETED_AT,
      }),
    );
    window.history.replaceState({}, '', `/learn/studio?item=${ITEM_ID}&recall=public`);

    expect(capturePublicProblemActivation()?.recallOutcome).toBe('wrong');
    expect(mocks.recordAttempt).toHaveBeenCalledWith(ITEM_ID, false);
  });

  it('does not treat a negation of the answer as a recall', () => {
    window.sessionStorage.setItem(
      `linear-pad.public-recall.v1.${ITEM_ID}`,
      JSON.stringify({ answer: 'not two pointers, use a stack', completedAt: COMPLETED_AT }),
    );
    window.history.replaceState({}, '', `/learn/studio?item=${ITEM_ID}&recall=public`);

    expect(capturePublicProblemActivation()?.recallOutcome).toBe('wrong');
    expect(mocks.recordAttempt).toHaveBeenCalledWith(ITEM_ID, false);
  });

  it('does not count the broad topic as the specific recall answer', () => {
    window.sessionStorage.setItem(
      `linear-pad.public-recall.v1.${ITEM_ID}`,
      JSON.stringify({ answer: 'Arrays', completedAt: COMPLETED_AT }),
    );
    window.history.replaceState({}, '', `/learn/studio?item=${ITEM_ID}&recall=public`);

    expect(capturePublicProblemActivation()?.recallOutcome).toBe('wrong');
    expect(mocks.recordAttempt).toHaveBeenCalledWith(ITEM_ID, false);
  });

  it('imports a stable redacted recall attempt and never sends it twice', async () => {
    window.sessionStorage.setItem(
      `linear-pad.public-recall.v1.${ITEM_ID}`,
      JSON.stringify({ answer: 'Opposing two pointers', completedAt: COMPLETED_AT }),
    );
    window.history.replaceState({}, '', `/learn/studio?item=${ITEM_ID}&recall=public`);
    capturePublicProblemActivation();
    const attempt = pendingPublicRecallAttempt();

    expect(attempt).toMatchObject({
      problemId: ITEM_ID,
      kind: 'recall',
      correct: true,
      detail: { source: 'public_problem', version: 1 },
      createdAt: COMPLETED_AT,
    });
    expect(attempt?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.stringify(attempt)).not.toContain('Arrays');

    await importPendingPublicRecall();
    await importPendingPublicRecall();
    expect(mocks.pushAttempts).toHaveBeenCalledOnce();
    expect(readPublicProblemActivation()?.recallImported).toBe(true);
  });

  it('emits the gate conversion once, restores Run, and latches the first judged run', () => {
    window.sessionStorage.setItem(
      `linear-pad.public-recall.v1.${ITEM_ID}`,
      JSON.stringify({ answer: 'Arrays', completedAt: COMPLETED_AT }),
    );
    window.history.replaceState({}, '', `/learn/studio?item=${ITEM_ID}&recall=public`);
    capturePublicProblemActivation();
    window.history.replaceState({}, '', '/start');

    completePublicProblemSignIn(true, 'google');
    completePublicProblemSignIn(true, 'google');

    expect(mocks.track).toHaveBeenCalledOnce();
    expect(mocks.track).toHaveBeenCalledWith('coding_signin_gate_complete', {
      method: 'google',
      pattern: 'arrays',
      surface: 'learning_problem',
    });
    expect(`${location.pathname}${location.search}`).toBe(
      `/learn/studio?item=${ITEM_ID}&focus=problem&recall=public`,
    );
    expect(readPublicProblemActivation()?.accountCreatedAt).toBeTruthy();
    expect(completePublicProblemFirstRun(ITEM_ID)).toMatchObject({ itemId: ITEM_ID });
    expect(completePublicProblemFirstRun(ITEM_ID)).toBeNull();
  });

  it('restores Run for a returning sign-in without counting a new-account activation', () => {
    window.sessionStorage.setItem(
      `linear-pad.public-recall.v1.${ITEM_ID}`,
      JSON.stringify({ answer: 'Arrays', completedAt: COMPLETED_AT }),
    );
    window.history.replaceState({}, '', `/learn/studio?item=${ITEM_ID}&recall=public`);
    capturePublicProblemActivation();
    window.history.replaceState({}, '', '/start');

    completePublicProblemSignIn(false, 'github');

    expect(readPublicProblemActivation()).toMatchObject({
      itemId: ITEM_ID,
      signInCompletedAt: expect.any(String),
    });
    expect(readPublicProblemActivation()?.accountCreatedAt).toBeUndefined();
    expect(completePublicProblemFirstRun(ITEM_ID)).toBeNull();
  });
});
