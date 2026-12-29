/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { TechPrepReview, TechPrepStatePayload } from '@/platform/api/techPrepApi';

const api = vi.hoisted(() => ({
  fetchTechPrepState: vi.fn(),
  gradeTechPrepReview: vi.fn(),
  mergeTechPrepReviews: vi.fn(),
}));
const logActivityToday = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));
const billing = vi.hoisted(() => ({
  value: null as {
    me: object | null;
    meError: boolean;
    loading: boolean;
    can: (feature: string) => boolean;
    refresh: () => Promise<boolean>;
  } | null,
}));

vi.mock('@/platform/api/techPrepApi', () => ({ ...api, TECH_PREP_REVIEW_MERGE_LIMIT: 200 }));
vi.mock('@/store/persistence/activity', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/persistence/activity')>()),
  logActivityToday,
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.value }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared/billing/EntitlementsProvider')>()),
  useOptionalEntitlements: () => billing.value,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    can: (feature: string) => billing.value?.can(feature) ?? false,
    loading: false,
    minPlan: () => 'pro',
    catalog: [],
  }),
}));

import { publishAccountSession } from '@/lib/session/accountSession';
import { resetLearningStoragePrefsForTests } from '@/store/user-prefs/learningStoragePrefs';
import { gradeTopicCard, type TopicReviewCard } from './topicReviewCards';
import {
  readTopicReviewCopy,
  topicReviewCopyKey,
  writeTopicReviewCopy,
} from '@/hooks/techPrep/topicReviewDeviceCopy';
import { useTopicReviews } from './useTopicReviews';

const render = { id: 'react-guide-render', skillId: 'react' };
const keys = { id: 'react-guide-keys', skillId: 'react' };
const YESTERDAY = Date.now() - 86_400_000;

function row(card: TopicReviewCard): TechPrepReview {
  return {
    questionId: card.questionId,
    skillId: card.skillId,
    due: new Date(card.due).toISOString(),
    intervalDays: card.intervalDays,
    reps: card.reps,
    lastRating: card.lastRating,
    fsrs: JSON.parse(JSON.stringify(card.fsrs)),
    updatedAt: new Date(card.updatedAt).toISOString(),
  };
}

function state(reviews: TechPrepReview[] = []): TechPrepStatePayload {
  return {
    profile: { categoryOrder: [], studyPackItems: [] },
    skills: [],
    recentAttempts: [],
    statsBySkill: {},
    reviews,
  };
}

const ok = <T,>(data: T) => ({ ok: true as const, status: 200, data });
const failed = { ok: false as const, status: 503, error: 'unavailable' };

function signIn(id: string, plan: 'pro' | 'free') {
  auth.value = {
    loading: false,
    configured: true,
    isAnonymous: false,
    userId: id,
    profile: { id },
    identityEpoch: 1,
  };
  billing.value = {
    me: {},
    meError: false,
    loading: false,
    can: () => plan === 'pro',
    refresh: vi.fn(async () => true),
  };
  publishAccountSession({ id, anonymous: false });
}

beforeEach(() => {
  localStorage.clear();
  resetLearningStoragePrefsForTests();
  logActivityToday.mockReset();
  for (const mock of Object.values(api)) mock.mockReset();
  api.gradeTechPrepReview.mockImplementation(
    async (body: { skillId: string; questionId: string; rating: 1 | 2 | 3 | 4 }) =>
      ok({
        review: row(
          gradeTopicCard({ id: body.questionId, skillId: body.skillId }, undefined, body.rating),
        ),
      }),
  );
  api.mergeTechPrepReviews.mockImplementation(async (cards: TopicReviewCard[]) =>
    ok({ reviews: cards.map(row) }),
  );
  publishAccountSession({ id: null, anonymous: true });
  auth.value = null;
  billing.value = null;
});
afterEach(cleanup);

describe('useTopicReviews', () => {
  it('keeps a guest schedule on the device and counts the day', () => {
    const { result, unmount } = renderHook(() => useTopicReviews());
    expect(result.current.settled).toBe(true);
    act(() => void result.current.grade(render, 3));
    expect(result.current.cards[render.id]).toMatchObject({ reps: 1, lastRating: 3 });
    expect(logActivityToday).toHaveBeenCalledTimes(1);
    expect(api.gradeTechPrepReview).not.toHaveBeenCalled();
    unmount();
    expect(renderHook(() => useTopicReviews()).result.current.cards[render.id]?.reps).toBe(1);
  });

  it('sends a grade to the account and then clears it from the device', async () => {
    signIn('a', 'pro');
    const saved = gradeTopicCard(render, undefined, 3, YESTERDAY);
    api.fetchTechPrepState.mockResolvedValue(ok(state([row(saved)])));
    const { result } = renderHook(() => useTopicReviews());
    expect(result.current.settled).toBe(false);
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(result.current.cards[render.id]?.reps).toBe(1);

    act(() => {
      result.current.grade(render, 2);
      result.current.grade(keys, 1);
    });
    expect(result.current.cards[render.id]).toMatchObject({ reps: 2, lastRating: 2 });
    expect(Object.keys(readTopicReviewCopy('account:a'))).toHaveLength(2);
    await waitFor(() => expect(api.gradeTechPrepReview).toHaveBeenCalledTimes(2));
    expect(api.gradeTechPrepReview.mock.calls.map(([body]) => body)).toEqual([
      { skillId: 'react', questionId: render.id, rating: 2, reps: 1 },
      { skillId: 'react', questionId: keys.id, rating: 1, reps: 0 },
    ]);
    await waitFor(() => expect(localStorage.getItem(topicReviewCopyKey('account:a'))).toBeNull());
    expect(result.current.cards[keys.id]).toMatchObject({ reps: 1, lastRating: 1 });
  });

  it('hands guest reviews to the account that signs in, and keeps what fails to send', async () => {
    writeTopicReviewCopy('guest', { [render.id]: gradeTopicCard(render, undefined, 3, YESTERDAY) });
    api.fetchTechPrepState.mockResolvedValue(ok(state()));
    api.mergeTechPrepReviews.mockResolvedValue(failed);
    signIn('b', 'pro');
    const { result } = renderHook(() => useTopicReviews());
    await waitFor(() => expect(result.current.saveStatus).toBe('unsent'));
    expect(localStorage.getItem(topicReviewCopyKey('guest'))).toBeNull();
    expect(result.current.cards[render.id]?.reps).toBe(1);
    expect(readTopicReviewCopy('account:b')[render.id]?.reps).toBe(1);

    api.mergeTechPrepReviews.mockImplementation(async (cards: TopicReviewCard[]) =>
      ok({ reviews: cards.map(row) }),
    );
    await act(() => result.current.retrySave());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(localStorage.getItem(topicReviewCopyKey('account:b'))).toBeNull();
    expect(result.current.cards[render.id]?.reps).toBe(1);
  });

  it('sends earlier failed grades once one gets through', async () => {
    signIn('c', 'pro');
    api.fetchTechPrepState.mockResolvedValue(ok(state()));
    const { result } = renderHook(() => useTopicReviews());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));

    api.gradeTechPrepReview.mockResolvedValueOnce(failed);
    act(() => void result.current.grade(render, 3));
    await waitFor(() => expect(result.current.saveStatus).toBe('unsent'));
    act(() => void result.current.grade(keys, 3));
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(api.mergeTechPrepReviews.mock.calls[0]![0]).toMatchObject([{ questionId: render.id }]);
    expect(localStorage.getItem(topicReviewCopyKey('account:c'))).toBeNull();
    expect(Object.keys(result.current.cards).sort()).toEqual([keys.id, render.id]);
  });

  it('keeps the account schedule usable after the plan ends', async () => {
    signIn('d', 'pro');
    api.fetchTechPrepState.mockResolvedValue(
      ok(state([row(gradeTopicCard(render, undefined, 3, YESTERDAY))])),
    );
    const { result, rerender } = renderHook(() => useTopicReviews());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    signIn('d', 'free');
    rerender();
    await waitFor(() => expect(result.current.saveStatus).toBe('device'));
    expect(result.current.cards[render.id]?.reps).toBe(1);
    expect(readTopicReviewCopy('account:d')[render.id]?.reps).toBe(1);
  });
});
