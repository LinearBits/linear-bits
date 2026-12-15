/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ coach: false, jobsFlag: false, jobsAccess: false }));
vi.mock('@/shell/config/FeatureGate', () => ({ useFeatureGate: () => () => state.jobsFlag }));
vi.mock('@/hooks/useJobsAccess', () => ({ useJobsAccess: () => state.jobsAccess }));
vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => state.coach,
}));

import { useIntegrationsAvailable } from './useIntegrationsAvailable';

describe('useIntegrationsAvailable', () => {
  beforeEach(() => {
    state.coach = false;
    state.jobsFlag = false;
    state.jobsAccess = false;
  });

  it('shows AI providers to Jobs customers even when AI Coach is closed', () => {
    state.jobsFlag = true;
    state.jobsAccess = true;
    expect(renderHook(() => useIntegrationsAvailable()).result.current).toEqual({
      ai: true,
      storage: true,
    });
  });

  it('keeps Jobs integrations closed without Jobs access', () => {
    state.jobsFlag = true;
    expect(renderHook(() => useIntegrationsAvailable()).result.current).toEqual({
      ai: false,
      storage: false,
    });
  });

  it('keeps AI Coach integrations available independently of Jobs', () => {
    state.coach = true;
    expect(renderHook(() => useIntegrationsAvailable()).result.current).toEqual({
      ai: true,
      storage: false,
    });
  });
});
