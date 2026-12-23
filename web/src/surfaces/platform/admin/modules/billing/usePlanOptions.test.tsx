/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { fetchAdminBillingCatalog } from '@linearbits/shared/billing/adminApi';
import { fetchBillingCatalog } from '@linearbits/shared/billing/api';
import { invalidateSharedAdminBillingCatalog } from './billingCatalogApi';
import { usePlanOptions, type PlanCatalogAudience } from './usePlanOptions';

vi.mock('@linearbits/shared/billing/adminApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  )),
  fetchAdminBillingCatalog: vi.fn(),
}));
vi.mock('@linearbits/shared/billing/api', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/api')>(
    '@linearbits/shared/billing/api',
  )),
  fetchBillingCatalog: vi.fn(),
}));

function catalog(...ids: string[]) {
  return { plans: ids.map((id) => ({ id })) } as never;
}

function catalogRows(...plans: { id: string; active?: boolean }[]) {
  return { plans } as never;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

let runtime = createTestRuntime();
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
  invalidateSharedAdminBillingCatalog(runtime);
  vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(null);
  vi.mocked(fetchBillingCatalog).mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('usePlanOptions', () => {
  it('loads, trims, and deduplicates the live admin catalog', async () => {
    vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(catalog('free', ' team ', 'team'));

    const { result } = renderHook(() => usePlanOptions('admin'));

    expect(result.current).toEqual({
      planIds: ['free', 'starter', 'pro'],
      assignablePlanIds: ['free', 'starter', 'pro'],
      loading: true,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.planIds).toEqual(['free', 'team']);
    expect(fetchBillingCatalog).not.toHaveBeenCalled();
  });

  it('never offers a plan id the server would coerce to free', async () => {
    // `team` is an active catalog plan, but NormalizePlanID whitelists only
    // free/starter/pro — assigning it writes the customer to `free`. Retired
    // plans stay filterable so the accounts still on them can be found.
    vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(
      catalogRows(
        { id: 'free', active: true },
        { id: 'team', active: true },
        { id: 'starter', active: false },
        { id: 'pro' },
      ),
    );

    const { result } = renderHook(() => usePlanOptions('admin'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.planIds).toEqual(['free', 'team', 'starter', 'pro']);
    expect(result.current.assignablePlanIds).toEqual(['free', 'pro']);
  });

  it('offers nothing assignable rather than re-offering retired plans', async () => {
    // Only a catalog-only plan is left active, so the free/starter/pro fallback
    // would hand back exactly the three ids the `active` filter just excluded.
    vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(
      catalogRows(
        { id: 'team', active: true },
        { id: 'free', active: false },
        { id: 'starter', active: false },
        { id: 'pro', active: false },
      ),
    );

    const { result } = renderHook(() => usePlanOptions('admin'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.planIds).toEqual(['team', 'free', 'starter', 'pro']);
    expect(result.current.assignablePlanIds).toEqual([]);
  });

  it('keeps the hardcoded ids when the catalog read itself fails', async () => {
    vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(null);

    const { result } = renderHook(() => usePlanOptions('admin'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.planIds).toEqual(['free', 'starter', 'pro']);
    expect(result.current.assignablePlanIds).toEqual(['free', 'starter', 'pro']);
  });

  it('uses the public catalog for support and ignores a stale admin response', async () => {
    const pendingAdmin = deferred<Awaited<ReturnType<typeof fetchAdminBillingCatalog>>>();
    vi.mocked(fetchAdminBillingCatalog).mockReturnValue(pendingAdmin.promise);
    vi.mocked(fetchBillingCatalog).mockResolvedValue(catalog('free', 'plus'));

    const { result, rerender } = renderHook(
      ({ audience }: { audience: PlanCatalogAudience }) => usePlanOptions(audience),
      { initialProps: { audience: 'admin' } },
    );
    rerender({ audience: 'public' });

    await waitFor(() => expect(result.current.planIds).toEqual(['free', 'plus']));
    await act(async () => {
      pendingAdmin.resolve(catalog('private-plan'));
      await pendingAdmin.promise;
    });
    expect(result.current.planIds).toEqual(['free', 'plus']);
  });

  it('shares one admin catalog read between mounts and drops it after a write', async () => {
    vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(catalog('free', 'team'));

    const first = renderHook(() => usePlanOptions('admin'), { wrapper });
    const second = renderHook(() => usePlanOptions('admin'), { wrapper });
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    first.unmount();
    second.unmount();

    const third = renderHook(() => usePlanOptions('admin'), { wrapper });
    await waitFor(() => expect(third.result.current.loading).toBe(false));
    expect(third.result.current.planIds).toEqual(['free', 'team']);
    expect(fetchAdminBillingCatalog).toHaveBeenCalledTimes(1);

    invalidateSharedAdminBillingCatalog(runtime);
    const fourth = renderHook(() => usePlanOptions('admin'), { wrapper });
    await waitFor(() => expect(fourth.result.current.loading).toBe(false));
    expect(fetchAdminBillingCatalog).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed admin catalog read', async () => {
    vi.mocked(fetchAdminBillingCatalog).mockResolvedValueOnce(null);
    const first = renderHook(() => usePlanOptions('admin'), { wrapper });
    await waitFor(() => expect(first.result.current.loading).toBe(false));

    vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(catalog('free', 'team'));
    const second = renderHook(() => usePlanOptions('admin'), { wrapper });
    await waitFor(() => expect(second.result.current.planIds).toEqual(['free', 'team']));
    expect(fetchAdminBillingCatalog).toHaveBeenCalledTimes(2);
  });
});
