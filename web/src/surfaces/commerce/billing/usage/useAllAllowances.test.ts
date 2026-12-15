/**
 * @vitest-environment happy-dom
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const fetchBillingUsage = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({
  isAnonymous: false,
  userId: 'alice',
  identityEpoch: 1,
  profile: { id: 'alice', plan_id: 'free' } as Record<string, unknown>,
}));

vi.mock('@linearbits/shared/billing/api', () => ({ fetchBillingUsage }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => null,
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth }));
vi.mock('@/hooks/useEntitlements', () => ({ useEntitlements: () => ({ catalog: [] }) }));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => false,
}));

import { useAllAllowances } from './useAllAllowances';

const usage = (used: number) => ({
  meters: { sandbox_runs: { used, limit: 3, balance: 3 - used } },
});
const runs = (rows: { key: string; used: number }[]) =>
  rows.find((row) => row.key === 'sandbox_runs')?.used;

describe('useAllAllowances', () => {
  it('never shows the previous account’s counts after an account switch', async () => {
    fetchBillingUsage.mockResolvedValueOnce(usage(3));
    const { result, rerender } = renderHook(() => useAllAllowances());
    await waitFor(() => expect(runs(result.current.meters)).toBe(3));

    let answerBob: (value: unknown) => void = () => undefined;
    fetchBillingUsage.mockReturnValueOnce(new Promise((resolve) => (answerBob = resolve)));
    auth.userId = 'bob';
    auth.identityEpoch = 2;
    auth.profile = { id: 'bob', plan_id: 'free' };
    rerender();
    expect(runs(result.current.meters)).toBeUndefined();
    expect(fetchBillingUsage).toHaveBeenCalledTimes(2);

    answerBob(usage(1));
    await waitFor(() => expect(runs(result.current.meters)).toBe(1));
  });
});
