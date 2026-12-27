// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Catalog } from '@/content/catalog';
import { useCommandCenterRecommendation } from './learningCommandCenterRecommendation';

const authState = vi.hoisted(() => ({
  current: { userId: 'learner-a', identityEpoch: 1 },
}));
const recommendation = {
  contractVersion: 1,
  dismissible: true,
  feedbackOptions: ['helpful'],
  id: 'shared-recommendation',
  itemId: 'three-sum-core',
  policyVersion: 'test-policy',
  reason: 'Next skill',
  reasonCode: 'next_skill',
  title: 'Three Sum',
};

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState.current }));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({ canMark: false }),
}));
vi.mock('@/hooks/useServerRecommendations', () => ({
  useServerRecommendations: () => ({ recommendations: [recommendation], status: 'ready' }),
}));
vi.mock('@/hooks/useSkillMastery', () => ({
  useSkillMastery: () => ({ mastery: {}, loading: false, failed: false }),
}));
vi.mock('@/domain/learn/recommendationSignals', () => ({
  buildRecommendationSignals: () => ({}),
}));
vi.mock('@/domain/learn/recommendations', () => ({
  selectLearningRecommendation: () => null,
}));
vi.mock('@/store/persistence/learningEventQueue', () => ({ recordLearningEvent: vi.fn() }));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));

describe('dashboard recommendation account boundary', () => {
  it('does not carry one account’s dismissal into another account', () => {
    const { result, rerender } = renderHook(() =>
      useCommandCenterRecommendation({
        catalog: {
          getItem: () => ({ id: 'three-sum-core', title: 'Three Sum' }),
        } as unknown as Catalog,
        progressStats: {},
        stateFor: () => ({ mastered: false, completed: false }),
        missions: [],
        reviewQueue: [],
        scheduled: {},
        isPracticeBlocked: () => false,
        heroShown: false,
      }),
    );

    expect(result.current.recommendation?.id).toBe('shared-recommendation');
    act(() => result.current.dismiss());
    expect(result.current.recommendation).toBeNull();

    authState.current = { userId: 'learner-b', identityEpoch: 2 };
    rerender();
    expect(result.current.recommendation?.id).toBe('shared-recommendation');
  });
});
