// @vitest-environment happy-dom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const entitlement = { allowed: true, resolved: true };
const schedulable = vi.fn(() => ({ 'two-sum': { due: 0 } }));
const dueByCourseSpy = vi.fn(() => ({ arrays: 2 }));
const roomLightsSpy = vi.fn(() => [0, 1, 2, 3, 4]);
const forecastSpy = vi.fn(() => ({ today: 1, tomorrow: 0, week: 1 }));

vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => entitlement,
}));
vi.mock('@/store/study', () => ({
  schedulableSrsCards: (...args: unknown[]) => schedulable(...(args as [])),
  useMinuteTick: () => 0,
}));
vi.mock('./city/learnCityDistricts', () => ({
  // The hook sorts due times and resolves course owners once per deck, then
  // re-buckets per minute through these two — the spies stand in for the
  // per-minute half.
  sortedDueTimes: (cards: Record<string, { due: number }>) =>
    Object.values(cards)
      .map((card) => card.due)
      .sort((a, b) => a - b),
  dueCourseOwners: () => [],
  dueByCourseFromOwners: (...args: unknown[]) => dueByCourseSpy(...(args as [])),
  roomLightsFromDue: (...args: unknown[]) => roomLightsSpy(...(args as [])),
  districtState: (journey: { completed: number; total: number }, due: number) =>
    due > 0 ? 'fading' : journey.completed >= journey.total ? 'mastered' : 'active',
}));
vi.mock('./progressSignals', () => ({
  reviewForecast: (...args: unknown[]) => forecastSpy(...(args as [])),
}));

const { useDashboardAggregates } = await import('./useDashboardAggregates');

const catalog = { getItem: () => undefined } as never;
const srs = { cards: { 'two-sum': { problemId: 'two-sum', due: 0, intervalDays: 1, reps: 1 } } };
const journeys = [
  { id: 'arrays', title: 'Arrays', total: 4, completed: 4, nextItemId: null, nextItemTitle: null },
  { id: 'graphs', title: 'Graphs', total: 4, completed: 1, nextItemId: null, nextItemTitle: null },
];

function render() {
  return renderHook(() =>
    useDashboardAggregates({ catalog, srs: srs as never, topicJourneys: journeys }),
  );
}

describe('useDashboardAggregates', () => {
  beforeEach(() => {
    entitlement.allowed = true;
    entitlement.resolved = true;
    schedulable.mockClear();
    dueByCourseSpy.mockClear();
    roomLightsSpy.mockClear();
    forecastSpy.mockClear();
  });

  it('never computes a review reading while the entitlement is unresolved', () => {
    entitlement.resolved = false;
    const { result } = render();

    expect(result.current.due).toBeNull();
    expect(result.current.cityDue).toEqual({});
    expect(result.current.reviewCountsVisible).toBe(false);
    // The gate is at the data seam: these were not called, not merely zeroed.
    expect(schedulable).not.toHaveBeenCalled();
    expect(forecastSpy).not.toHaveBeenCalled();
    expect(roomLightsSpy).not.toHaveBeenCalled();
    expect(dueByCourseSpy).not.toHaveBeenCalled();
  });

  it('never computes a review reading for a resolved-and-locked account', () => {
    entitlement.allowed = false;
    const { result } = render();

    expect(result.current.due).toBeNull();
    expect(result.current.cityDue).toEqual({});
    expect(schedulable).not.toHaveBeenCalled();
    expect(forecastSpy).not.toHaveBeenCalled();
    expect(roomLightsSpy).not.toHaveBeenCalled();
    expect(dueByCourseSpy).not.toHaveBeenCalled();
  });

  it('lets a surface state a review count only when reviews are actually visible', () => {
    // Resolved-and-locked yields an empty cityDue, so a stat gated on
    // `resolved` alone would announce "0 need review" to an account that was
    // never allowed to have the number checked.
    entitlement.allowed = false;
    expect(render().result.current.reviewCountsVisible).toBe(false);

    entitlement.resolved = false;
    expect(render().result.current.reviewCountsVisible).toBe(false);

    entitlement.allowed = true;
    entitlement.resolved = true;
    expect(render().result.current.reviewCountsVisible).toBe(true);
  });

  it('reports the gated readings for an entitled account', () => {
    const { result } = render();

    expect(result.current.due).toEqual({
      cardCount: 1,
      forecast: { today: 1, tomorrow: 0, week: 1 },
      lights: [0, 1, 2, 3, 4],
    });
    expect(result.current.cityDue).toEqual({ arrays: 2 });
  });

  it('counts districts from the gated due map', () => {
    const { result } = render();

    // arrays is finished (4/4) with 2 due: complete AND needs review. A due
    // review must not drop a finished course out of the complete count.
    expect(result.current.fadingDistricts).toBe(1);
    expect(result.current.litDistricts).toBe(1);
  });

  it('caps the room strip at 48 lights', () => {
    roomLightsSpy.mockReturnValueOnce(Array.from({ length: 200 }, () => 4));
    expect(render().result.current.due?.lights).toHaveLength(48);
  });

  it('reuses a parent-computed deck instead of walking the catalog again', () => {
    const scheduled = { 'two-sum': { due: 0 } };
    const { result } = renderHook(() =>
      useDashboardAggregates({
        catalog,
        srs: srs as never,
        topicJourneys: journeys,
        scheduled: scheduled as never,
      }),
    );

    expect(schedulable).not.toHaveBeenCalled();
    expect(result.current.due?.cardCount).toBe(1);
  });

  it('ignores a parent-computed deck while the entitlement is withheld', () => {
    entitlement.allowed = false;
    renderHook(() =>
      useDashboardAggregates({
        catalog,
        srs: srs as never,
        topicJourneys: journeys,
        scheduled: { 'two-sum': { due: 0 } } as never,
      }),
    );

    expect(schedulable).not.toHaveBeenCalled();
    expect(forecastSpy).not.toHaveBeenCalled();
  });
});
