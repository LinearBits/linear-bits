// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { useAccountQuery } from '../query/accountQuery';
import { techPrepStateQuery } from './techPrepQueries';
import { companyLoopsQuery } from './companyLoopsQueries';

const techApi = vi.hoisted(() => ({ fetchTechPrepState: vi.fn() }));
const loopsApi = vi.hoisted(() => ({ fetchCompanyLoops: vi.fn() }));

vi.mock('../techPrepApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...techApi,
}));

vi.mock('../companyLoopsApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...loopsApi,
}));

beforeEach(() => {
  publishAccountSession({ id: 'user-a', anonymous: false });
});

afterEach(() => {
  techApi.fetchTechPrepState.mockReset();
  loopsApi.fetchCompanyLoops.mockReset();
  resetAccountSessionForTests();
});

describe('techPrepQueries and companyLoopsQueries', () => {
  it('isolates tech prep server state across account switches', async () => {
    techApi.fetchTechPrepState.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        profile: { categoryOrder: ['frontend'], studyPackItems: [] },
        skills: [],
        recentAttempts: [],
        statsBySkill: {},
      },
    });
    const { result } = renderHook(() => useAccountQuery(techPrepStateQuery()));
    await waitFor(() => expect(result.current.data?.profile.categoryOrder).toEqual(['frontend']));

    techApi.fetchTechPrepState.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        profile: { categoryOrder: ['backend'], studyPackItems: [] },
        skills: [],
        recentAttempts: [],
        statsBySkill: {},
      },
    });
    act(() => publishAccountSession({ id: 'user-b', anonymous: false }));
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data?.profile.categoryOrder).toEqual(['backend']));
  });

  it('refetches company loops when billing standing changes', async () => {
    loopsApi.fetchCompanyLoops.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { playbooks: [], progress: {}, hasProLoops: false },
    });
    const { result, rerender } = renderHook(
      ({ standing }: { standing: string }) => useAccountQuery(companyLoopsQuery(standing)),
      { initialProps: { standing: 'free' } },
    );
    await waitFor(() => expect(result.current.data?.hasProLoops).toBe(false));

    loopsApi.fetchCompanyLoops.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { playbooks: [], progress: {}, hasProLoops: true },
    });
    rerender({ standing: 'pro' });
    await waitFor(() => expect(result.current.data?.hasProLoops).toBe(true));
  });
});
