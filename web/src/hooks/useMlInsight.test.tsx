// @vitest-environment happy-dom

import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

type AuthState = {
  userId: string | null;
  isAnonymous: boolean;
  loading: boolean;
  identityEpoch: number;
} | null;

type EntitlementsState = {
  loading: boolean;
  can: (feature: string) => boolean;
  me?: { effective_plan_id: 'free' | 'pro' };
} | null;

const { auth, entitlements, fetchMlInsight, fetchMlTool } = vi.hoisted(() => ({
  auth: { current: null as AuthState },
  entitlements: { current: null as EntitlementsState },
  fetchMlInsight: vi.fn(),
  fetchMlTool: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => entitlements.current,
}));
vi.mock('@/platform/api/mlApi', () => ({ fetchMlInsight, fetchMlTool }));

import { useMlInsight, useMlTool } from './useMlInsight';

const study = {
  top_slots: [{ weekday: 1, hour: 19, share: 0.4 }],
  reminder_hour_local: 19,
  confidence: 0.6,
};

describe('useMlInsight', () => {
  beforeEach(() => {
    auth.current = { userId: 'u1', isAnonymous: false, loading: false, identityEpoch: 1 };
    entitlements.current = { loading: false, can: () => true, me: { effective_plan_id: 'pro' } };
    fetchMlInsight.mockReset();
    fetchMlTool.mockReset();
  });

  it('stays idle for guests and never calls the gateway', () => {
    auth.current = { userId: 'guest', isAnonymous: true, loading: false, identityEpoch: 1 };
    const { result } = renderHook(() => useMlInsight('study_time', { tz_offset_minutes: 120 }));
    expect(result.current).toEqual({ status: 'idle', data: null, reason: null });
    expect(fetchMlInsight).not.toHaveBeenCalled();
  });

  it('stays idle while the session is resolving', () => {
    auth.current = { userId: null, isAnonymous: true, loading: true, identityEpoch: 0 };
    const { result } = renderHook(() => useMlInsight('study_time', { tz_offset_minutes: 120 }));
    expect(result.current.status).toBe('idle');
    expect(fetchMlInsight).not.toHaveBeenCalled();
  });

  it('reports a Free plan as unavailable without a request', () => {
    entitlements.current = { loading: false, can: () => true, me: { effective_plan_id: 'free' } };
    const { result } = renderHook(() => useMlInsight('study_time', { tz_offset_minutes: 120 }));
    expect(result.current).toEqual({ status: 'unavailable', data: null, reason: 'plan' });
    expect(fetchMlInsight).not.toHaveBeenCalled();
  });

  it('waits for the plan before asking for a Pro insight', () => {
    entitlements.current = { loading: true, can: () => true };
    renderHook(() => useMlInsight('study_time', { tz_offset_minutes: 120 }));
    expect(fetchMlInsight).not.toHaveBeenCalled();
  });

  it('keeps insights shut without an entitlements provider', () => {
    entitlements.current = null;
    renderHook(() => useMlInsight('study_time', { tz_offset_minutes: 120 }));
    expect(fetchMlInsight).not.toHaveBeenCalled();
  });

  it('loads then exposes the result for a Pro learner', async () => {
    fetchMlInsight.mockResolvedValue({ available: true, module: 'study_time', result: study });
    const { result } = renderHook(() => useMlInsight('study_time', { tz_offset_minutes: 120 }));

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data).toEqual(study);
    expect(fetchMlInsight).toHaveBeenCalledWith(
      'study_time',
      { tz_offset_minutes: 120 },
      currentAppRuntime(),
    );
  });

  it('surfaces available:false as unavailable', async () => {
    fetchMlInsight.mockResolvedValue({ available: false, reason: 'pad_unconfigured' });
    const { result } = renderHook(() => useMlInsight('study_time', {}));
    await waitFor(() => expect(result.current.status).toBe('unavailable'));
    expect(result.current).toEqual({
      status: 'unavailable',
      data: null,
      reason: 'pad_unconfigured',
    });
  });

  it('does not re-ask for an equal payload in a new object', async () => {
    fetchMlInsight.mockResolvedValue({ available: true, module: 'study_time', result: study });
    const { result, rerender } = renderHook(
      ({ offset }) => useMlInsight('study_time', { tz_offset_minutes: offset }),
      { initialProps: { offset: 120 } },
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    rerender({ offset: 120 });
    expect(fetchMlInsight).toHaveBeenCalledTimes(1);

    rerender({ offset: 60 });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(fetchMlInsight).toHaveBeenCalledTimes(2));
  });

  it('stays idle with no payload', () => {
    const { result } = renderHook(() => useMlInsight('plan_pacing', null));
    expect(result.current.status).toBe('idle');
    expect(fetchMlInsight).not.toHaveBeenCalled();
  });
});

describe('useMlTool', () => {
  beforeEach(() => {
    auth.current = { userId: 'u1', isAnonymous: false, loading: false, identityEpoch: 1 };
    entitlements.current = { loading: false, can: () => false };
    fetchMlTool.mockReset();
  });

  it('is open to any signed-in account, Free included', async () => {
    fetchMlTool.mockResolvedValue({
      available: true,
      module: 'codelang',
      result: { lang: 'python', confidence: 0.9, top: [] },
    });
    const { result } = renderHook(() => useMlTool('codelang', { code: 'print(1)' }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data?.lang).toBe('python');
  });

  it('stays idle for guests', () => {
    auth.current = null;
    const { result } = renderHook(() => useMlTool('codelang', { code: 'print(1)' }));
    expect(result.current.status).toBe('idle');
    expect(fetchMlTool).not.toHaveBeenCalled();
  });

  it('waits for a settled account before spending the meter', () => {
    entitlements.current = null;
    renderHook(() => useMlTool('codelang', { code: 'print(1)' }));
    entitlements.current = { loading: true, can: () => true };
    renderHook(() => useMlTool('codelang', { code: 'print(1)' }));
    expect(fetchMlTool).not.toHaveBeenCalled();
  });

  it('drops a late answer after the account changes', async () => {
    let settle: (value: unknown) => void = () => undefined;
    fetchMlTool.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
    fetchMlTool.mockReturnValueOnce(new Promise(() => undefined));
    const { result, rerender } = renderHook(() => useMlTool('codelang', { code: 'print(1)' }));
    auth.current = { userId: 'u2', isAnonymous: false, loading: false, identityEpoch: 2 };
    rerender();
    settle({
      available: true,
      module: 'codelang',
      result: { lang: 'python', confidence: 0.9, top: [] },
    });
    await Promise.resolve();
    expect(result.current.status).toBe('loading');
  });
});
