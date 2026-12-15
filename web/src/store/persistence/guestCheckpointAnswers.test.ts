/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

const gradeCheckpoint = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/learningApi', () => ({ gradeCheckpoint }));
vi.mock('@/platform', () => ({ pullAssessments: vi.fn(), pushAssessments: vi.fn() }));

import { assessmentFor, assessmentsSnapshot, isCheckpointUnverified } from './assessments';
import {
  GUEST_CHECKPOINT_ANSWERS_TTL_MS,
  MAX_GUEST_CHECKPOINT_ANSWERS,
  keepGuestCheckpointAnswers,
  replayGuestCheckpointAnswers,
} from './guestCheckpointAnswers';

const KEY = STORAGE_KEYS.GUEST_CHECKPOINT_ANSWERS;

function kept(): Record<string, { answers: Record<string, string>; pct: number }> {
  return JSON.parse(localStorage.getItem(KEY) ?? '{}');
}

function grade(checkpointId: string, overrides: Record<string, unknown> = {}) {
  return {
    ok: true,
    status: 200,
    data: {
      checkpointId,
      correct: 2,
      total: 2,
      pct: 100,
      passed: true,
      bestPct: 100,
      attempts: 1,
      passedAt: '2026-12-14T10:00:00Z',
      saved: true,
      ...overrides,
    },
  };
}

describe('guest checkpoint answers', () => {
  beforeEach(() => {
    localStorage.clear();
    gradeCheckpoint.mockReset();
  });

  it('keeps the best attempt per checkpoint', () => {
    keepGuestCheckpointAnswers({ checkpointId: 'cp', answers: { q1: 'a' }, pct: 100 });
    keepGuestCheckpointAnswers({ checkpointId: 'cp', answers: { q1: 'b' }, pct: 50 });
    expect(kept().cp).toMatchObject({ answers: { q1: 'a' }, pct: 100 });
    keepGuestCheckpointAnswers({ checkpointId: 'cp', answers: { q1: 'c' }, pct: 100 });
    expect(kept().cp?.answers).toEqual({ q1: 'c' });
  });

  it('caps how many checkpoints it keeps and lets old attempts expire', () => {
    const now = Date.now();
    const spy = vi.spyOn(Date, 'now');
    for (let index = 0; index <= MAX_GUEST_CHECKPOINT_ANSWERS; index += 1) {
      spy.mockReturnValue(now + index);
      keepGuestCheckpointAnswers({ checkpointId: `cp-${index}`, answers: { q: 'a' }, pct: 100 });
    }
    expect(Object.keys(kept())).toHaveLength(MAX_GUEST_CHECKPOINT_ANSWERS);
    expect(kept()['cp-0']).toBeUndefined();

    spy.mockReturnValue(now + GUEST_CHECKPOINT_ANSWERS_TTL_MS + 1000);
    keepGuestCheckpointAnswers({ checkpointId: 'fresh', answers: { q: 'a' }, pct: 100 });
    expect(Object.keys(kept())).toEqual(['fresh']);
    spy.mockRestore();
  });

  it('saves a pass the grader stores under the account and forgets the answers', async () => {
    keepGuestCheckpointAnswers({
      checkpointId: 'cp-saved',
      answers: { q1: 'a', q2: 'b' },
      contentVersion: 'v3',
      pct: 100,
    });
    gradeCheckpoint.mockResolvedValue(grade('cp-saved'));

    await expect(replayGuestCheckpointAnswers()).resolves.toBeNull();

    expect(gradeCheckpoint).toHaveBeenCalledWith({
      checkpointId: 'cp-saved',
      answers: { q1: 'a', q2: 'b' },
      expectedContentVersion: 'v3',
    });
    expect(assessmentFor(assessmentsSnapshot(), 'cp-saved')).toEqual({
      bestPct: 100,
      attempts: 1,
      passedAt: Date.parse('2026-12-14T10:00:00Z'),
    });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('leaves "retake to save", never a pass, when the account cannot keep the grade', async () => {
    keepGuestCheckpointAnswers({ checkpointId: 'cp-changed', answers: { q1: 'a' }, pct: 100 });
    keepGuestCheckpointAnswers({ checkpointId: 'cp-free', answers: { q1: 'a' }, pct: 100 });
    gradeCheckpoint.mockImplementation(async ({ checkpointId }: { checkpointId: string }) =>
      checkpointId === 'cp-changed'
        ? { ok: false, status: 409, error: 'content changed' }
        : grade('cp-free', { saved: false, passedAt: null }),
    );

    await expect(replayGuestCheckpointAnswers()).resolves.toBeNull();

    for (const id of ['cp-changed', 'cp-free']) {
      expect(isCheckpointUnverified(assessmentsSnapshot(), id)).toBe(true);
      expect(assessmentFor(assessmentsSnapshot(), id)?.passedAt).toBeUndefined();
    }
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('keeps answers the grader never answered for, and fails so the migration retries', async () => {
    keepGuestCheckpointAnswers({ checkpointId: 'cp-later', answers: { q1: 'a' }, pct: 100 });
    gradeCheckpoint.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });

    await expect(replayGuestCheckpointAnswers()).resolves.toMatchObject({ ok: false, status: 503 });

    expect(kept()['cp-later']).toBeDefined();
    expect(assessmentFor(assessmentsSnapshot(), 'cp-later')).toBeNull();
  });
});
