/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  can: vi.fn<(feature: string) => boolean>(),
  staff: false,
  curriculum: vi.fn(),
  problem: vi.fn(),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ can: state.can }),
}));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => state.staff,
}));
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PREMIUM_CONTENT: 'premium_content',
}));
vi.mock('@/store/learn/prefetchStudioBodies', () => ({
  prefetchCurriculumBodyNeighbors: state.curriculum,
  prefetchProblemNeighbors: state.problem,
}));

import { useNeighborPrefetch } from './prefetchStudioNeighbors';

describe('useNeighborPrefetch', () => {
  beforeEach(() => {
    state.can.mockReset().mockReturnValue(false);
    state.staff = false;
    state.curriculum.mockReset();
    state.problem.mockReset();
  });

  it('tells the warmers whether this viewer holds Pro content', () => {
    const { result, rerender } = renderHook(() => useNeighborPrefetch());
    result.current.curriculum('lesson-1');
    expect(state.curriculum).toHaveBeenLastCalledWith('lesson-1', false, expect.anything());

    state.can.mockImplementation((feature) => feature === 'premium_content');
    rerender();
    result.current.curriculum('lesson-1');
    result.current.problem('two-sum');
    expect(state.curriculum).toHaveBeenLastCalledWith('lesson-1', true, expect.anything());
    expect(state.problem).toHaveBeenLastCalledWith('two-sum', true, expect.anything());
  });

  it('counts staff as entitled and keeps one identity across renders', () => {
    const { result, rerender } = renderHook(() => useNeighborPrefetch());
    const first = result.current;
    state.staff = true;
    rerender();
    expect(result.current).toBe(first);
    result.current.problem('two-sum');
    expect(state.problem).toHaveBeenLastCalledWith('two-sum', true, expect.anything());
  });
});
