// @vitest-environment happy-dom

import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

// Entitled by default (RunStudioBody.test precedent); flipped per test.
const memorizationState = { allowed: true, resolved: true };
vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => ({
    allowed: memorizationState.allowed,
    resolved: memorizationState.resolved,
  }),
}));

const canvasState = {
  itemId: 'bubble-sort',
  advancePractice: vi.fn(),
};
vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasActions: () => ({ advancePractice: canvasState.advancePractice }),
  useCanvasStatic: () => ({ item: { id: canvasState.itemId, title: 'Bubble sort' } }),
  Meter: () => null,
  Section: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Stat: () => null,
  StatGrid: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  nodeText: { '2xs': '', xs: '', sm: '', base: '' },
}));

vi.mock('./BadgesPanelBody', () => ({ BadgesPanelBody: () => null }));

const srsCards = {
  'bubble-sort': { problemId: 'bubble-sort', due: Date.now() - 1000, intervalDays: 1, reps: 2 },
};
const problemStat = {
  attempts: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  mastered: false,
  runPassed: false,
};
vi.mock('@/store/persistence', async () => {
  const actual = await vi.importActual<typeof import('@/store/persistence')>('@/store/persistence');
  return {
    ...actual,
    useProblemStat: () => problemStat,
    useSrsData: () => ({ cards: srsCards }),
  };
});

const masteredState = { mastered: false };
vi.mock('@/store/study', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/study')>();
  return {
    ...actual,
    useMasteryPort: () => ({ bandFor: () => 'practicing', proficiencyFor: () => 40 }),
    useLearningStateResolver: () => () => ({
      attempted: true,
      completed: true,
      mastered: masteredState.mastered,
      status: 'completed',
      countsTowardCompletion: true,
    }),
  };
});

import { MasteryPanelBody } from './MasteryPanelBody';

describe('MasteryPanelBody due badge memorization gate', () => {
  beforeEach(() => {
    memorizationState.allowed = true;
    memorizationState.resolved = true;
    problemStat.attempts = 0;
    problemStat.correct = 0;
    problemStat.runPassed = false;
  });

  it('shows the due-for-review badge when entitled', () => {
    render(<MasteryPanelBody />);
    expect(screen.getByText('Due for review')).toBeTruthy();
    expect(screen.getByText('practicing')).toBeTruthy();
  });

  it('hides the due badge when locked but keeps the band chip', () => {
    memorizationState.allowed = false;
    render(<MasteryPanelBody />);
    expect(screen.queryByText('Due for review')).toBeNull();
    // Band/mastery signals stay free — only the review-product badge gates.
    expect(screen.getByText('practicing')).toBeTruthy();
  });

  it('credits a canonical runPassed solution with 100% accuracy when quiz attempts are 0', () => {
    problemStat.runPassed = true;
    render(<MasteryPanelBody />);
    expect(screen.getByText('100%')).toBeTruthy();
  });
});

describe('MasteryPanelBody auto-advance', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    canvasState.itemId = 'bubble-sort';
    canvasState.advancePractice = vi.fn();
    masteredState.mastered = false;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not advance when the panel moves to an already-mastered problem', () => {
    const view = render(<MasteryPanelBody />);
    canvasState.itemId = 'insertion-sort';
    masteredState.mastered = true;
    view.rerender(<MasteryPanelBody />);
    act(() => vi.advanceTimersByTime(5000));
    expect(canvasState.advancePractice).not.toHaveBeenCalled();
  });

  it('advances again when a later problem is mastered on the same panel', () => {
    const view = render(<MasteryPanelBody />);
    masteredState.mastered = true;
    view.rerender(<MasteryPanelBody />);
    act(() => vi.advanceTimersByTime(5000));
    expect(canvasState.advancePractice).toHaveBeenCalledTimes(1);

    canvasState.itemId = 'insertion-sort';
    masteredState.mastered = false;
    view.rerender(<MasteryPanelBody />);
    masteredState.mastered = true;
    view.rerender(<MasteryPanelBody />);
    act(() => vi.advanceTimersByTime(5000));
    expect(canvasState.advancePractice).toHaveBeenCalledTimes(2);
  });
});
