/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { type AdminBillingCatalog } from '@linearbits/shared/billing/types';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { fetchAdminBillingCatalogResult } from './billingCatalogApi';
import { useBillingCatalogModel } from './useBillingCatalogModel';

vi.mock('./billingCatalogApi', () => ({
  fetchAdminBillingCatalogResult: vi.fn(),
  invalidateSharedAdminBillingCatalog: vi.fn(),
}));

const fetchCatalog = vi.mocked(fetchAdminBillingCatalogResult);

function catalogWith(planId: string): AdminBillingCatalog {
  return { plans: [{ id: planId }] } as unknown as AdminBillingCatalog;
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>{children}</ToastProvider>
);

afterEach(() => {
  cleanup();
  fetchCatalog.mockReset();
});

describe('useBillingCatalogModel reload sequencing', () => {
  it('keeps the latest reload when an older one answers last', async () => {
    fetchCatalog.mockResolvedValueOnce({ ok: true, data: catalogWith('initial') } as never);
    const { result } = renderHook(() => useBillingCatalogModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    let answerOlder: (value: Awaited<ReturnType<typeof fetchCatalog>>) => void = () => {};
    fetchCatalog.mockImplementationOnce(() => new Promise((resolve) => (answerOlder = resolve)));
    fetchCatalog.mockResolvedValueOnce({ ok: true, data: catalogWith('newest') } as never);

    let older!: Promise<AdminBillingCatalog | null>;
    await act(async () => {
      older = result.current.reload('refresh');
      await result.current.reload('refresh');
    });
    await act(async () => {
      answerOlder({ ok: true, data: catalogWith('stale') } as never);
      expect(await older).toBeNull();
    });

    expect(result.current.plans.map((plan) => plan.id)).toEqual(['newest']);
    expect(result.current.refreshing).toBe(false);
  });
});
