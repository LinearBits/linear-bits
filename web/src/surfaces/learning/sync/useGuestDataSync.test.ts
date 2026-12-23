/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { useGuestDataSync } from './useGuestDataSync';
import {
  registerGuestProductMigrator,
  resetGuestProductMigratorsForTests,
} from '@/store/guestPersistence/productMigrators';
import {
  isGuestMigrationDone,
  isGuestMigrationEntitlementsWaitForTests,
  isGuestMigrationRetryPending,
  markGuestMigrationDone,
  markGuestMigrationRetry,
  markPendingGuestMigration,
  resetGuestMigrationGate,
} from '@/hooks/guestMigrationGate';

const billingUnread = vi.hoisted(() => ({ current: false }));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => (billingUnread.current ? { me: null, meError: false } : null),
}));

const mockMigrate = vi.fn();
const mockPush = vi.fn();
const mockCan = vi.fn();
const mockEnsureCatalog = vi.fn();
const mockEntitlements = vi.fn();

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => mockAuth(),
}));

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => mockEntitlements(),
}));

vi.mock('@linearbits/shared/ui/toast', () => ({
  useToast: () => ({ push: mockPush }),
}));

vi.mock('@/shell/auth/migrateGuestData', () => ({
  migrateGuestData: (...args: unknown[]) => mockMigrate(...args),
  buildMigrationMessage: (result: { prepPlans: number }) =>
    result.prepPlans > 0 ? `Saved ${result.prepPlans} Practice plans to your account.` : null,
  clearAllGuestData: vi.fn(),
}));

const mockAuth = vi.fn();

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

describe('useGuestDataSync', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    resetGuestMigrationGate(runtime);
    resetGuestProductMigratorsForTests(runtime);
    mockMigrate.mockReset();
    mockPush.mockReset();
    mockCan.mockReset();
    mockEnsureCatalog.mockReset();
    mockEntitlements.mockReset();
    billingUnread.current = false;
    mockCan.mockReturnValue(true);
    mockEntitlements.mockReturnValue({
      can: mockCan,
      catalog: [{ id: 'plan-pro' }],
      loading: false,
      ensureCatalog: mockEnsureCatalog,
    });
    mockMigrate.mockResolvedValue({
      prepPlans: 2,
      failedPlans: 0,
      skippedPlans: false,
    });
    mockAuth.mockReturnValue({ userId: 'guest-1', isAnonymous: true, loading: false });
  });

  it('migrates and toasts when a guest signs in', async () => {
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });

    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    rerender();

    await waitFor(() => {
      expect(mockMigrate).toHaveBeenCalledWith({ canPlans: true, userId: 'user-1', runtime });
    });
    expect(mockPush).toHaveBeenCalledWith('Saved 2 Practice plans to your account.', 'good');
  });

  it('migrates on a cold signed-in load that continues an OAuth redirect', async () => {
    // OAuth's full-page redirect remounts the SPA, so the very first resolved
    // session already looks signed-in — the durable flag is what tells this
    // apart from a normal returning-user cold load (which must not migrate).
    markPendingGuestMigration(runtime);
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });

    renderHook(() => useGuestDataSync(), { wrapper });

    await waitFor(() => {
      expect(mockMigrate).toHaveBeenCalledWith({ canPlans: true, userId: 'user-1', runtime });
    });
  });

  it('does not migrate a cold signed-in load when personalization arrives late', async () => {
    // Billing/me is still empty, so can('personalization') is false even for Pro.
    // That window must not look like a guest session.
    billingUnread.current = true;
    mockCan.mockReturnValue(false);
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });

    await act(async () => {});
    expect(mockMigrate).not.toHaveBeenCalled();

    billingUnread.current = false;
    mockCan.mockReturnValue(true);
    rerender();

    await act(async () => {});
    expect(mockMigrate).not.toHaveBeenCalled();
  });

  it('keeps a finished migration while a signed-in account lacks personalization', async () => {
    markGuestMigrationDone('user-1', runtime);
    mockCan.mockReturnValue(false);
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });

    renderHook(() => useGuestDataSync(), { wrapper });

    await act(async () => {});
    expect(isGuestMigrationDone('user-1', runtime)).toBe(true);
    expect(mockMigrate).not.toHaveBeenCalled();
  });

  it('migrates a guest sign-in after personalization resolves', async () => {
    mockCan.mockReturnValue(false);
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });

    billingUnread.current = true;
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    rerender();
    await act(async () => {});
    expect(mockMigrate).not.toHaveBeenCalled();

    billingUnread.current = false;
    mockCan.mockReturnValue(true);
    rerender();

    await waitFor(() => {
      expect(mockMigrate).toHaveBeenCalledWith({ canPlans: true, userId: 'user-1', runtime });
    });
  });

  it('does not migrate on an ordinary cold signed-in load', async () => {
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });

    renderHook(() => useGuestDataSync(), { wrapper });

    await act(async () => {});
    expect(mockMigrate).not.toHaveBeenCalled();
  });

  it('does not migrate on repeat renders for the same user', async () => {
    // Migration only runs on the guest -> account transition, so establish that first.
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    rerender();

    await waitFor(() => expect(mockMigrate).toHaveBeenCalledTimes(1));
    mockMigrate.mockClear();

    await act(async () => {
      rerender();
    });
    expect(mockMigrate).not.toHaveBeenCalled();
  });

  it('does not toast for a migration that finishes after sign-out', async () => {
    let finishMigration!: (result: unknown) => void;
    mockMigrate.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishMigration = resolve;
        }),
    );

    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    rerender();
    await waitFor(() => expect(mockMigrate).toHaveBeenCalledTimes(1));

    // Sign out while the migration is still in flight.
    mockAuth.mockReturnValue({ userId: null, isAnonymous: true, loading: false });
    rerender();

    await act(async () => {
      finishMigration({ prepPlans: 2, skippedPlans: false });
    });

    expect(mockPush).not.toHaveBeenCalled();
  });

  it('stays un-migrated and retries while some plans failed to upload', async () => {
    // A plan that never reached the server is still only on this device: marking
    // the migration done would let a later account switch clear it for good.
    mockMigrate.mockResolvedValue({ prepPlans: 1, failedPlans: 1, skippedPlans: false });
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });

    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    rerender();

    await waitFor(() => expect(mockMigrate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(isGuestMigrationDone('user-1', runtime)).toBe(false));
    expect(mockPush).not.toHaveBeenCalled();

    mockMigrate.mockResolvedValue({ prepPlans: 1, failedPlans: 0, skippedPlans: false });
    // Bounce loading so the effect re-runs.
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: true });
    rerender();
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    rerender();

    await waitFor(() => expect(mockMigrate).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(isGuestMigrationDone('user-1', runtime)).toBe(true));
  });

  it('automatically retries a partial plan upload and warns once if it persists', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockMigrate.mockResolvedValue({ prepPlans: 1, failedPlans: 1, skippedPlans: false });
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    await act(async () => rerender());
    expect(mockPush).not.toHaveBeenCalled();
    expect(isGuestMigrationRetryPending(runtime)).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(mockPush).toHaveBeenCalledWith('Some practice plans haven’t synced. Retrying…', 'warn');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(mockMigrate).toHaveBeenCalledTimes(3);
    expect(mockPush).toHaveBeenCalledOnce();

    mockMigrate.mockResolvedValue({ prepPlans: 1, failedPlans: 0, skippedPlans: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(isGuestMigrationDone('user-1', runtime)).toBe(true);
    expect(isGuestMigrationRetryPending(runtime)).toBe(false);
    expect(mockPush).toHaveBeenLastCalledWith('Saved 1 Practice plans to your account.', 'good');
  });

  it('drops the retry banner when the account signs out', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockMigrate.mockResolvedValue({ prepPlans: 1, failedPlans: 1, skippedPlans: false });
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });
    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    await act(async () => rerender());
    expect(isGuestMigrationRetryPending(runtime)).toBe(true);

    mockAuth.mockReturnValue({ userId: null, isAnonymous: true, loading: false });
    rerender();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(isGuestMigrationRetryPending(runtime)).toBe(false);
    expect(mockMigrate).toHaveBeenCalledOnce();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('retries migration after a failed attempt', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockMigrate.mockRejectedValueOnce(new Error('network'));
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });

    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    await act(async () => rerender());
    expect(mockMigrate).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
    mockMigrate.mockResolvedValue({ prepPlans: 1, skippedPlans: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(mockMigrate).toHaveBeenCalledTimes(2);
    expect(mockPush).toHaveBeenCalledOnce();
    expect(mockPush).toHaveBeenCalledWith('Saved 1 Practice plans to your account.', 'good');
  });

  it('marks the entitlements wait while the catalog is loading, and clears it once ready', async () => {
    // Learn infra flaw audit item 9: `useLearningSync`'s effect arms the gate
    // and races a flat short timeout against it; this flag is what tells
    // `waitForGuestMigrationGate` a migration IS coming so it should extend
    // that wait instead of letting hydrate outrun a still-loading catalog.
    mockEntitlements.mockReturnValue({
      can: mockCan,
      catalog: [],
      loading: true,
      ensureCatalog: mockEnsureCatalog,
    });
    const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });

    mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
    rerender();

    await act(async () => {});
    expect(mockEnsureCatalog).toHaveBeenCalled();
    expect(mockMigrate).not.toHaveBeenCalled();
    expect(isGuestMigrationEntitlementsWaitForTests('user-1', runtime)).toBe(true);

    // Catalog finishes loading: the flag clears, and migration proceeds.
    mockEntitlements.mockReturnValue({
      can: mockCan,
      catalog: [{ id: 'plan-pro' }],
      loading: false,
      ensureCatalog: mockEnsureCatalog,
    });
    rerender();

    await waitFor(() => expect(mockMigrate).toHaveBeenCalledTimes(1));
    expect(isGuestMigrationEntitlementsWaitForTests('user-1', runtime)).toBe(false);
  });

  describe('product migrators (Jobs)', () => {
    it('migrates product data for a Free account that signed in from a guest session', async () => {
      mockCan.mockImplementation((feature: string) => feature !== 'personalization');
      const migrate = vi
        .fn()
        .mockResolvedValue({ message: 'Saved 2 pipeline jobs.', retry: false });
      registerGuestProductMigrator({ id: 'jobs', migrate }, runtime);
      const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });

      mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
      rerender();

      await waitFor(() => expect(migrate).toHaveBeenCalledTimes(1));
      expect(migrate.mock.calls[0]![0]).toMatchObject({ userId: 'user-1' });
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('Saved 2 pipeline jobs.', 'good'));
    });

    it('runs a product that registers after an OAuth sign-in, for that account only', async () => {
      markPendingGuestMigration(runtime);
      mockAuth.mockReturnValue({ userId: 'user-1', isAnonymous: false, loading: false });
      renderHook(() => useGuestDataSync(), { wrapper });

      const migrate = vi.fn().mockResolvedValue({ message: null, retry: false });
      act(() => registerGuestProductMigrator({ id: 'jobs', migrate }, runtime));

      await waitFor(() => expect(migrate).toHaveBeenCalledTimes(1));
    });

    it('never migrates guest product data into an account that loaded already signed in', async () => {
      mockAuth.mockReturnValue({ userId: 'user-2', isAnonymous: false, loading: false });
      const migrate = vi.fn().mockResolvedValue({ message: null, retry: false });
      registerGuestProductMigrator({ id: 'jobs', migrate }, runtime);

      renderHook(() => useGuestDataSync(), { wrapper });
      await act(async () => {
        await Promise.resolve();
      });

      expect(migrate).not.toHaveBeenCalled();
    });

    it('isolates plans, products, and learning retry sources and clears products retry once resolved', async () => {
      // Learning retry stays pending even when a Free account signs in, and a Pro 0-plan
      // migration must not wipe a failed product migrator's retry flag.
      markGuestMigrationRetry('learning', runtime);
      mockCan.mockImplementation((feature: string) => feature !== 'personalization');
      mockAuth.mockReturnValue({ userId: 'user-free', isAnonymous: false, loading: false });
      const { unmount } = renderHook(() => useGuestDataSync(), { wrapper });
      await act(async () => {});
      expect(isGuestMigrationRetryPending(runtime)).toBe(true);
      unmount();

      resetGuestMigrationGate(runtime);
      mockCan.mockReturnValue(true);
      mockMigrate.mockResolvedValue({ prepPlans: 0, failedPlans: 0, skippedPlans: false });
      const productMigrate = vi
        .fn()
        .mockResolvedValueOnce({ message: null, retry: true })
        .mockResolvedValueOnce({ message: 'Saved 1 job.', retry: false });
      registerGuestProductMigrator({ id: 'jobs', migrate: productMigrate }, runtime);

      mockAuth.mockReturnValue({ userId: 'guest-1', isAnonymous: true, loading: false });
      const { rerender } = renderHook(() => useGuestDataSync(), { wrapper });
      mockAuth.mockReturnValue({ userId: 'user-pro', isAnonymous: false, loading: false });
      rerender();

      await waitFor(() => expect(productMigrate).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(isGuestMigrationRetryPending(runtime)).toBe(true));

      // Bounce loading so the product migrator retries and clears its own retry source.
      mockAuth.mockReturnValue({ userId: 'user-pro', isAnonymous: false, loading: true });
      rerender();
      mockAuth.mockReturnValue({ userId: 'user-pro', isAnonymous: false, loading: false });
      rerender();

      await waitFor(() => expect(productMigrate).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(isGuestMigrationRetryPending(runtime)).toBe(false));
    });
  });
});
