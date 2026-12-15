/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('guestMigrationGate', () => {
  afterEach(() => {
    resetGuestMigrationGate();
  });

  it('resolves wait immediately when no gate is armed', async () => {
    await expect(waitForGuestMigrationGate('u1', 50)).resolves.toBeUndefined();
  });

  it('blocks until completeGuestMigrationGate for the same user', async () => {
    armGuestMigrationGate('u1');
    const waited = waitForGuestMigrationGate('u1', 5_000);
    const spy = vi.fn();
    void waited.then(spy);
    await Promise.resolve();
    expect(spy).not.toHaveBeenCalled();
    completeGuestMigrationGate('u1');
    await waited;
    expect(spy).toHaveBeenCalledOnce();
  });

  it('times out if migration never completes', async () => {
    armGuestMigrationGate('u1');
    await expect(waitForGuestMigrationGate('u1', 20)).resolves.toBeUndefined();
  });

  it('keeps waiting past the timeout while migration work is still running', async () => {
    let finishWork!: () => void;
    const started = runGuestMigrationOnce(
      'u1',
      () =>
        new Promise<'done'>((resolve) => {
          finishWork = () => resolve('done');
        }),
    );

    const spy = vi.fn();
    const waited = waitForGuestMigrationGate('u1', 10).then(spy);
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
    armGuestMigrationGate('u1');
    markGuestMigrationEntitlementsWait('u1');
    const spy = vi.fn();
    const waited = waitForGuestMigrationGate('u1', 20).then(spy);

    // Long past the plain 20ms timeout, but still marked as waiting on
    // entitlements: the gate must still be open.
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(spy).not.toHaveBeenCalled();

    completeGuestMigrationGate('u1');
    await waited;
    expect(spy).toHaveBeenCalledOnce();
  });

  it('keeps waiting on an import that starts after the entitlements wait ends', async () => {
    armGuestMigrationGate('u1');
    markGuestMigrationEntitlementsWait('u1');
    const spy = vi.fn();
    const waited = waitForGuestMigrationGate('u1', 20).then(spy);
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
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(spy).not.toHaveBeenCalled();

    finishWork();
    await started;
    await waited;
    expect(spy).toHaveBeenCalledOnce();
  });

  it('still gives up at the plain timeout once the entitlements wait is cleared', async () => {
    armGuestMigrationGate('u1');
    markGuestMigrationEntitlementsWait('u1');
    clearGuestMigrationEntitlementsWait('u1');
    await expect(waitForGuestMigrationGate('u1', 20)).resolves.toBeUndefined();
  });

  it('shares one in-flight migration across Strict Mode double invokes', async () => {
    const work = vi.fn().mockResolvedValue('done');
    const first = runGuestMigrationOnce('u1', work);
    const second = runGuestMigrationOnce('u1', work);
    await Promise.all([first, second]);
    expect(work).toHaveBeenCalledOnce();
    expect(isGuestMigrationDone('u1')).toBe(true);
  });

  it('allows retry after empty-catalog skip without marking permanently done', async () => {
    const first = vi.fn().mockResolvedValue('retry');
    await runGuestMigrationOnce('u1', first);
    expect(isGuestMigrationDone('u1')).toBe(false);
    expect(isGuestMigrationPendingEntitlements('u1')).toBe(true);

    const second = vi.fn().mockResolvedValue('done');
    await runGuestMigrationOnce('u1', second);
    expect(second).toHaveBeenCalledOnce();
    expect(isGuestMigrationDone('u1')).toBe(true);
    expect(isGuestMigrationPendingEntitlements('u1')).toBe(false);
  });
});

describe('pending guest migration flag', () => {
  afterEach(() => {
    resetGuestMigrationGate();
  });

  it('is false when nothing was marked', () => {
    expect(consumePendingGuestMigration()).toBe(false);
  });

  it('reads the flag persisted in sessionStorage before a redirect', () => {
    markPendingGuestMigration();
    // sessionStorage (unlike module state) survives the SPA remount a
    // full-page OAuth redirect causes — this is what makes the flag durable.
    expect(sessionStorage.getItem('linear-pad:pending-guest-migrate')).toBe('1');

    expect(consumePendingGuestMigration()).toBe(true);
  });

  it('memoizes across callers within the same load and clears storage after first read', () => {
    markPendingGuestMigration();

    expect(consumePendingGuestMigration()).toBe(true);
    expect(sessionStorage.getItem('linear-pad:pending-guest-migrate')).toBeNull();
    // A second caller in the same page load (the other sync hook) must agree.
    expect(consumePendingGuestMigration()).toBe(true);
  });

  it('honours a flag marked after an earlier consume in the same page load', () => {
    // An in-page sign-in (password/OTP/wallet) marks with no reload, so the memo
    // from the cold-load read must not swallow the new migration intent.
    expect(consumePendingGuestMigration()).toBe(false);

    markPendingGuestMigration();

    expect(consumePendingGuestMigration()).toBe(true);
  });
});

describe('guest migration retry notice', () => {
  afterEach(() => {
    resetGuestMigrationGate();
  });

  it('stays up until every migration that owes a retry has finished', () => {
    markGuestMigrationRetry('products');
    markGuestMigrationRetry('learning');
    clearGuestMigrationRetry('learning');
    expect(isGuestMigrationRetryPending()).toBe(true);
    clearGuestMigrationRetry('products');
    expect(isGuestMigrationRetryPending()).toBe(false);
  });

  it('clears every source at once on sign-out', () => {
    markGuestMigrationRetry('products');
    markGuestMigrationRetry('learning');
    clearGuestMigrationRetry();
    expect(isGuestMigrationRetryPending()).toBe(false);
  });
});
