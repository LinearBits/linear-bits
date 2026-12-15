// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalog } from '@/content/catalog';
import { resumeOrStartServerReviewSession } from '@/store/study/reviewSession';
import type { LearningMission } from './learningInsights';
import { useCommandCenterPrimaryAction } from './learningCommandCenterPrimaryAction';

vi.mock('@/lib/analytics/useExperimentVariant', () => ({
  useExperimentVariant: () => 'control',
}));
vi.mock('@/store/study/reviewSession', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/study/reviewSession')>()),
  resumeOrStartServerReviewSession: vi.fn(),
}));

const resumeMock = vi.mocked(resumeOrStartServerReviewSession);
const reviewMission: LearningMission = {
  id: 'review',
  eyebrow: 'Review',
  title: 'Review due cards',
  detail: '',
  itemId: 'fallback-item',
  minutes: 5,
};

describe('dashboard review action', () => {
  beforeEach(() => resumeMock.mockReset());

  it('lets the new account start while discarding the previous account’s pending review', async () => {
    let finishOld!: (id: string | null) => void;
    resumeMock
      .mockReturnValueOnce(new Promise((resolve) => (finishOld = resolve)))
      .mockResolvedValueOnce('new-account-item');
    const onOpenProblem = vi.fn();
    const { result, rerender } = renderHook(
      ({ ownerId }: { ownerId: string }) =>
        useCommandCenterPrimaryAction({
          catalog: { getItem: () => undefined } as unknown as Catalog,
          missions: [reviewMission],
          recommendation: {
            recommendation: null,
            recordStarted: vi.fn(),
            dismiss: vi.fn(),
            sendFeedback: vi.fn(),
          } as Parameters<typeof useCommandCenterPrimaryAction>[0]['recommendation'],
          scheduled: {},
          ownerId,
          reviewAllowed: true,
          dueCount: 1,
          activeReview: null,
          lockHold: null,
          isPracticeBlocked: () => false,
          heroShown: false,
          onRefreshPlan: vi.fn(),
          onOpenProblem,
        }),
      { initialProps: { ownerId: 'owner-a' } },
    );

    const oldAttempt = result.current.startMission(reviewMission);
    rerender({ ownerId: 'owner-b' });
    expect(resumeMock.mock.calls[0]?.[3]?.()).toBe(false);
    await act(async () => {
      await result.current.startMission(reviewMission);
    });
    expect(resumeMock).toHaveBeenCalledTimes(2);
    expect(onOpenProblem).toHaveBeenCalledWith('new-account-item', { stage: 'run' });

    await act(async () => {
      finishOld('old-account-item');
      await oldAttempt;
    });
    expect(onOpenProblem).toHaveBeenCalledTimes(1);
  });

  it('discards a pending review when saved review access is revoked', async () => {
    let finish!: (id: string | null) => void;
    resumeMock.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const onOpenProblem = vi.fn();
    const { result, rerender } = renderHook(
      ({ reviewAllowed }: { reviewAllowed: boolean }) =>
        useCommandCenterPrimaryAction({
          catalog: { getItem: () => undefined } as unknown as Catalog,
          missions: [reviewMission],
          recommendation: {
            recommendation: null,
            recordStarted: vi.fn(),
            dismiss: vi.fn(),
            sendFeedback: vi.fn(),
          } as Parameters<typeof useCommandCenterPrimaryAction>[0]['recommendation'],
          scheduled: {},
          ownerId: 'owner-a',
          reviewAllowed,
          dueCount: 1,
          activeReview: null,
          lockHold: null,
          isPracticeBlocked: () => false,
          heroShown: false,
          onRefreshPlan: vi.fn(),
          onOpenProblem,
        }),
      { initialProps: { reviewAllowed: true } },
    );

    const pending = result.current.startMission(reviewMission);
    rerender({ reviewAllowed: false });
    expect(resumeMock.mock.calls[0]?.[3]?.()).toBe(false);
    await act(async () => {
      finish('revoked-review-item');
      await pending;
    });
    expect(onOpenProblem).not.toHaveBeenCalled();
  });
});
