/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

const mocks = vi.hoisted(() => ({
  fetchBillingPlans: vi.fn(),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => null,
}));

vi.mock('@/platform/api/billingApi', () => ({
  effectivePlanId: (planId: string) => planId,
  entitlementsFor: () => ({}),
  fetchBillingPlans: mocks.fetchBillingPlans,
  hasFeature: () => false,
  minPlanForFeature: () => 'pro',
  normalizePlanId: (planId: string) => planId,
}));

import { invalidateBillingPlansCache, useEntitlements } from './useEntitlements';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function planResponse(id: string) {
  return {
    ok: true,
    data: { enabled: true, plans: [{ id }] },
  };
}

describe('provider-less entitlements catalog cache', () => {
  let runtime: AppRuntime;
  let wrapper: ({ children }: { children: ReactNode }) => ReactNode;

  beforeEach(() => {
    runtime = createTestRuntime();
    wrapper = ({ children }) => <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>;
    invalidateBillingPlansCache(runtime);
    mocks.fetchBillingPlans.mockReset();
  });

  it('does not let a request invalidated during checkout overwrite the refreshed catalog', async () => {
    const stale = deferred<ReturnType<typeof planResponse>>();
    const fresh = deferred<ReturnType<typeof planResponse>>();
    mocks.fetchBillingPlans.mockReturnValueOnce(stale.promise).mockReturnValueOnce(fresh.promise);

    const first = renderHook(() => useEntitlements(), { wrapper });
    act(() => first.result.current.ensureCatalog());
    await waitFor(() => expect(mocks.fetchBillingPlans).toHaveBeenCalledTimes(1));

    invalidateBillingPlansCache(runtime);
    first.unmount();

    const second = renderHook(() => useEntitlements(), { wrapper });
    act(() => second.result.current.ensureCatalog());
    await waitFor(() => expect(mocks.fetchBillingPlans).toHaveBeenCalledTimes(2));

    await act(async () => fresh.resolve(planResponse('fresh')));
    await waitFor(() => expect(second.result.current.catalog[0]?.id).toBe('fresh'));

    await act(async () => stale.resolve(planResponse('stale')));
    const third = renderHook(() => useEntitlements(), { wrapper });
    act(() => third.result.current.ensureCatalog());

    await waitFor(() => expect(third.result.current.catalog[0]?.id).toBe('fresh'));
    expect(mocks.fetchBillingPlans).toHaveBeenCalledTimes(2);
  });
});
