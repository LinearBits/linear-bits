/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingCatalog } from '@linearbits/shared/billing/types';
import { checkoutBlockedNotice, usePricingModel } from './pricingCatalog';

const requests = vi.hoisted(
  () => [] as { signal: AbortSignal | undefined; resolve: (c: BillingCatalog | null) => void }[],
);
const fetchBillingCatalog = vi.hoisted(() =>
  vi.fn(
    (signal?: AbortSignal) =>
      new Promise<BillingCatalog | null>((resolve) => requests.push({ signal, resolve })),
  ),
);
vi.mock('@linearbits/shared/billing/api', () => ({ fetchBillingCatalog }));
const providerState = vi.hoisted(() => ({
  value: null as null | {
    fullCatalog: BillingCatalog | null;
    ensureCatalog: () => void;
    loading: boolean;
    catalogAttempted: boolean;
  },
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => providerState.value,
}));
vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => ({ enabled: false }),
}));
const categories = vi.hoisted(() => ({ difficulties: [], courseTitles: [] }));
vi.mock('./freeTierCopy', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./freeTierCopy')>()),
  useFreeTierCategories: () => categories,
}));

describe('usePricingModel without an entitlements provider', () => {
  beforeEach(() => {
    requests.length = 0;
    fetchBillingCatalog.mockClear();
    providerState.value = null;
  });

  it('shows pending rather than unavailable before the provider completes its first request', () => {
    providerState.value = {
      fullCatalog: null,
      ensureCatalog: vi.fn(),
      loading: false,
      catalogAttempted: false,
    };
    const { result, rerender } = renderHook(() => usePricingModel());
    expect(result.current.loading).toBe(true);
    expect(checkoutBlockedNotice(result.current)).toBeNull();

    providerState.value = { ...providerState.value, loading: true, catalogAttempted: true };
    rerender();
    expect(checkoutBlockedNotice(result.current)).toBeNull();

    providerState.value = { ...providerState.value, loading: false };
    rerender();
    expect(checkoutBlockedNotice(result.current)).toMatch(/Live pricing is unavailable/);
  });

  it('aborts its catalog request on unmount', () => {
    const { result, unmount } = renderHook(() => usePricingModel());
    expect(requests).toHaveLength(1);
    expect(requests[0]!.signal?.aborted).toBe(false);
    expect(checkoutBlockedNotice(result.current)).toBeNull();

    unmount();

    expect(requests[0]!.signal?.aborted).toBe(true);
  });

  it('aborts the superseded request on refresh so its late answer cannot land', async () => {
    const { result } = renderHook(() => usePricingModel());
    expect(result.current.loading).toBe(true);

    act(() => {
      window.dispatchEvent(new Event('linearbits:billing-catalog-refresh'));
    });
    expect(requests).toHaveLength(2);
    expect(requests[0]!.signal?.aborted).toBe(true);

    await act(async () => requests[0]!.resolve(null));
    expect(result.current.loading).toBe(true);

    await act(async () => requests[1]!.resolve(null));
    expect(result.current.loading).toBe(false);
    expect(checkoutBlockedNotice(result.current)).toMatch(/Live pricing is unavailable/);
  });
});
