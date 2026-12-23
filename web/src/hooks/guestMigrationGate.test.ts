/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  armGuestMigrationGate,
  clearGuestMigrationEntitlementsWait,
  clearGuestMigrationRetry,
  completeGuestMigrationGate,
  consumePendingGuestMigration,
  isGuestMigrationDone,
  isGuestMigrationPendingEntitlements,
  isGuestMigrationRetryPending,
  markGuestMigrationEntitlementsWait,
  markGuestMigrationRetry,
  markPendingGuestMigration,
  resetGuestMigrationGate,
  runGuestMigrationOnce,
  waitForGuestMigrationGate,
} from './guestMigrationGate';

let runtime: AppRuntime;

describe('guestMigrationGate', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
  });
  afterEach(() => {
    resetGuestMigrationGate(runtime);
  });

  it('resolves wait immediately when no gate is armed', async () => {
    await expect(waitForGuestMigrationGate('u1', 50, runtime)).resolves.toBeUndefined();
  });

  it('blocks until completeGuestMigrationGate for the same user', async () => {
    armGuestMigrationGate('u1', runtime);
    const waited = waitForGuestMigrationGate('u1', 5_000, runtime);
    const spy = vi.fn();
    void waited.then(spy);
    await Promise.resolve();
    expect(spy).not.toHaveBeenCalled();
    completeGuestMigrationGate('u1', runtime);
    await waited;
    expect(spy).toHaveBeenCalledOnce();
  });

  it('times out if migration never completes', async () => {
    armGuestMigrationGate('u1', runtime);
    await expect(waitForGuestMigrationGate('u1', 20, runtime)).resolves.toBeUndefined();
  });

  it('keeps waiting past the timeout while migration work is still running', async () => {
    let finishWork!: () => void;
    const started = runGuestMigrationOnce(
      'u1',
      () =>
        new Promise<'done'>((resolve) => {
          finishWork = () => resolve('done');
        }),
      runtime,
    );

    const spy = vi.fn();
    const waited = waitForGuestMigrationGate('u1', 10, runtime).then(spy);
    // Well past the short timeout, but the migration has not finished.
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(spy).not.toHaveBeenCalled();

    finishWork();
    await started;
    await waited;
    expect(spy).toHaveBeenCalledOnce();
  });

  it('extends the wait past the short timeout while entitlements are still loading', async () => {
    // Learn infra flaw audit item 9: `useGuestDataSync`'s effect only calls
    // `runGuestMigrationOnce` (and arms `inFlight`) once `entitlementsLoading`
    // settles. Before that, a gate armed by `useLearningSync` and waited on
    // with the plain short timeout would give up and let hydrate outrun the
    // migration. Marking the entitlements wait must extend it instead.
    armGuestMigrationGate('u1', runtime);
    markGuestMigrationEntitlementsWait('u1', runtime);
    const spy = vi.fn();
    const waited = waitForGuestMigrationGate('u1', 20, runtime).then(spy);

    // Long past the plain 20ms timeout, but still marked as waiting on
    // entitlements: the gate must still be open.
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(spy).not.toHaveBeenCalled();

    completeGuestMigrationGate('u1', runtime);
    await waited;
    expect(spy).toHaveBeenCalledOnce();
  });

  it('keeps waiting on an import that starts after the entitlements wait ends', async () => {
    armGuestMigrationGate('u1', runtime);
    markGuestMigrationEntitlementsWait('u1', runtime);
    const spy = vi.fn();
    const waited = waitForGuestMigrationGate('u1', 20, runtime).then(spy);
    await new Promise((resolve) => setTimeout(resolve, 40));

    // Entitlements settle: the import starts (clearing the wait flag) and runs
    // well past the short bound the waiter would otherwise fall back to.
    let finishWork!: () => void;
    const started = runGuestMigrationOnce(
      'u1',
      () =>
        new Promise<'done'>((resolve) => {
          finishWork = () => resolve('done');
        }),
      runtime,
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(spy).not.toHaveBeenCalled();

    finishWork();
    await started;
    await waited;
    expect(spy).toHaveBeenCalledOnce();
  });

  it('still gives up at the plain timeout once the entitlements wait is cleared', async () => {
    armGuestMigrationGate('u1', runtime);
    markGuestMigrationEntitlementsWait('u1', runtime);
    clearGuestMigrationEntitlementsWait('u1', runtime);
    await expect(waitForGuestMigrationGate('u1', 20, runtime)).resolves.toBeUndefined();
  });

  it('shares one in-flight migration across Strict Mode double invokes', async () => {
    const work = vi.fn().mockResolvedValue('done');
    const first = runGuestMigrationOnce('u1', work, runtime);
    const second = runGuestMigrationOnce('u1', work, runtime);
    await Promise.all([first, second]);
    expect(work).toHaveBeenCalledOnce();
    expect(isGuestMigrationDone('u1', runtime)).toBe(true);
  });

  it('allows retry after empty-catalog skip without marking permanently done', async () => {
    const first = vi.fn().mockResolvedValue('retry');
    await runGuestMigrationOnce('u1', first, runtime);
    expect(isGuestMigrationDone('u1', runtime)).toBe(false);
    expect(isGuestMigrationPendingEntitlements('u1', runtime)).toBe(true);

    const second = vi.fn().mockResolvedValue('done');
    await runGuestMigrationOnce('u1', second, runtime);
    expect(second).toHaveBeenCalledOnce();
    expect(isGuestMigrationDone('u1', runtime)).toBe(true);
    expect(isGuestMigrationPendingEntitlements('u1', runtime)).toBe(false);
  });
});

describe('pending guest migration flag', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
  });
  afterEach(() => {
    resetGuestMigrationGate(runtime);
  });

  it('is false when nothing was marked', () => {
    expect(consumePendingGuestMigration(runtime)).toBe(false);
  });

  it('reads the flag persisted in sessionStorage before a redirect', () => {
    markPendingGuestMigration(runtime);
    // sessionStorage (unlike module state) survives the SPA remount a
    // full-page OAuth redirect causes — this is what makes the flag durable.
    expect(sessionStorage.getItem('linear-pad:pending-guest-migrate')).toBe('1');

    expect(consumePendingGuestMigration(runtime)).toBe(true);
  });

  it('memoizes across callers within the same load and clears storage after first read', () => {
    markPendingGuestMigration(runtime);

    expect(consumePendingGuestMigration(runtime)).toBe(true);
    expect(sessionStorage.getItem('linear-pad:pending-guest-migrate')).toBeNull();
    // A second caller in the same page load (the other sync hook) must agree.
    expect(consumePendingGuestMigration(runtime)).toBe(true);
  });

  it('honours a flag marked after an earlier consume in the same page load', () => {
    // An in-page sign-in (password/OTP/wallet) marks with no reload, so the memo
    // from the cold-load read must not swallow the new migration intent.
    expect(consumePendingGuestMigration(runtime)).toBe(false);

    markPendingGuestMigration(runtime);

    expect(consumePendingGuestMigration(runtime)).toBe(true);
  });
});

describe('guest migration retry notice', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
  });
  afterEach(() => {
    resetGuestMigrationGate(runtime);
  });

  it('stays up until every migration that owes a retry has finished', () => {
    markGuestMigrationRetry('products', runtime);
    markGuestMigrationRetry('learning', runtime);
    clearGuestMigrationRetry('learning', runtime);
    expect(isGuestMigrationRetryPending(runtime)).toBe(true);
    clearGuestMigrationRetry('products', runtime);
    expect(isGuestMigrationRetryPending(runtime)).toBe(false);
  });

  it('clears every source at once on sign-out', () => {
    markGuestMigrationRetry('products', runtime);
    markGuestMigrationRetry('learning', runtime);
    clearGuestMigrationRetry(undefined, runtime);
    expect(isGuestMigrationRetryPending(runtime)).toBe(false);
  });
});
