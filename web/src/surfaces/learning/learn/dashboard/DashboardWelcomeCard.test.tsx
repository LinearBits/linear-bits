// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { DashboardWelcomeCard } from './DashboardWelcomeCard';
import { isFirstRunLearner } from '@/store/learn/firstRunLearner';

const featureFlags = vi.hoisted(() => ({ mobile: false }));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => featureFlags.mobile,
}));

function renderCard(overrides: Partial<Parameters<typeof DashboardWelcomeCard>[0]> = {}) {
  return render(
    <DashboardWelcomeCard
      onOpenProblem={vi.fn()}
      onEnterPlans={vi.fn()}
      onEnterMobile={vi.fn()}
      {...overrides}
    />,
  );
}

describe('DashboardWelcomeCard', () => {
  beforeEach(() => {
    setLiveCatalog(staticCatalog, 'static');
    localStorage.clear();
    featureFlags.mobile = false;
  });

  it('walks the loop and starts a first problem from the catalog', () => {
    const onOpenProblem = vi.fn();
    renderCard({ onOpenProblem });

    expect(
      screen.getByRole('heading', { name: 'Remember the pattern on interview day' }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Walk a memory room, rebuild the code notes-away, then review/),
    ).toBeTruthy();
    expect(screen.getByText('Review')).toBeTruthy();
    expect(screen.queryByText('Recall Dojo')).toBeNull();
    expect(screen.queryByText('Quiz')).toBeNull();
    expect(screen.getByLabelText('The study loop')).toBeTruthy();
    expect(screen.queryByText('Swipe mode')).toBeNull();
    expect(screen.queryByRole('button', { name: /Open Swipe mode/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Start your first problem/ }));
    expect(onOpenProblem).toHaveBeenCalledOnce();
    const [startedId] = onOpenProblem.mock.calls[0] as [string];
    expect(staticCatalog.getItem(startedId)).toBeTruthy();
  });

  it('offers the onboarding walk as the primary action when provided', () => {
    const onEnterOnboarding = vi.fn();
    const onOpenProblem = vi.fn();
    renderCard({ onEnterOnboarding, onOpenProblem });

    fireEvent.click(screen.getByRole('button', { name: /Walk your first room \(3 min\)/ }));
    expect(onEnterOnboarding).toHaveBeenCalledOnce();
    expect(onEnterOnboarding).toHaveBeenCalledWith();
    fireEvent.click(screen.getByRole('button', { name: /Start your first problem/ }));
    expect(onOpenProblem).toHaveBeenCalledOnce();
  });

  it('routes to Practice and Swipe mode', () => {
    const onEnterPlans = vi.fn();
    const onEnterMobile = vi.fn();
    featureFlags.mobile = true;
    renderCard({ onEnterPlans, onEnterMobile });

    expect(screen.getByText('Swipe mode')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Browse Practice/ }));
    fireEvent.click(screen.getByRole('button', { name: /Open Swipe mode/ }));
    expect(onEnterPlans).toHaveBeenCalledOnce();
    expect(onEnterMobile).toHaveBeenCalledOnce();
  });

  it('dismisses for good', () => {
    const first = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss welcome' }));
    expect(first.container.firstChild).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LEARN_WELCOME_DISMISSED)).toBe('1');
    first.unmount();

    const second = renderCard();
    expect(second.container.firstChild).toBeNull();
  });
});

describe('isFirstRunLearner', () => {
  const stat = { attempts: 1, correct: 1, streak: 1, bestStreak: 1, mastered: false };
  const noReadings = { readings: {} };

  it('is true only with zero progress, zero readings, and zero activity', () => {
    expect(isFirstRunLearner({ stats: {} }, {}, noReadings)).toBe(true);
    expect(isFirstRunLearner({ stats: {} }, { '2026-08-01': 0 }, noReadings)).toBe(true);
    expect(isFirstRunLearner({ stats: { 'two-sum': stat } }, {}, noReadings)).toBe(false);
    expect(isFirstRunLearner({ stats: {} }, { '2026-08-01': 2 }, noReadings)).toBe(false);
  });

  it('is false for a lesson-only learner with readings but no attempts', () => {
    const readings = { readings: { 'arrays-two-pointer-sorted': 1754000000000 } };
    expect(isFirstRunLearner({ stats: {} }, {}, readings)).toBe(false);
  });
});
