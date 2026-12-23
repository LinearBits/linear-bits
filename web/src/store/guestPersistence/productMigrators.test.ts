/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  claimGuestProductData,
  isGuestProductDataClaimedBy,
  registerGuestProductMigrator,
  releaseGuestProductClaimUnlessOwnedBy,
  resetGuestProductMigratorsForTests,
  runGuestProductMigrators,
} from './productMigrators';

const can = () => true;

describe('guest product migrators', () => {
  const runtime = createTestRuntime();
  beforeEach(() => resetGuestProductMigratorsForTests(runtime));

  it('runs only for the claimed account and only once per product', async () => {
    const migrate = vi.fn().mockResolvedValue({ message: 'Saved 1 pipeline job.', retry: false });
    registerGuestProductMigrator({ id: 'jobs', migrate }, runtime);

    await expect(runGuestProductMigrators({ userId: 'user-1', can }, runtime)).resolves.toEqual({
      messages: [],
      retry: false,
    });
    expect(migrate).not.toHaveBeenCalled();

    claimGuestProductData('user-1');
    await expect(runGuestProductMigrators({ userId: 'user-1', can }, runtime)).resolves.toEqual({
      messages: ['Saved 1 pipeline job.'],
      retry: false,
    });
    await runGuestProductMigrators({ userId: 'user-1', can }, runtime);
    expect(migrate).toHaveBeenCalledTimes(1);
  });

  it('keeps a product owed when it asks for a retry or throws', async () => {
    const migrate = vi
      .fn()
      .mockResolvedValueOnce({ message: null, retry: true })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ message: null, retry: false });
    registerGuestProductMigrator({ id: 'jobs', migrate }, runtime);
    claimGuestProductData('user-1');

    expect((await runGuestProductMigrators({ userId: 'user-1', can }, runtime)).retry).toBe(true);
    expect((await runGuestProductMigrators({ userId: 'user-1', can }, runtime)).retry).toBe(true);
    expect((await runGuestProductMigrators({ userId: 'user-1', can }, runtime)).retry).toBe(false);
    expect(migrate).toHaveBeenCalledTimes(3);
  });

  it('shares one in-flight pass between concurrent callers', async () => {
    let finish!: () => void;
    const migrate = vi.fn(
      () =>
        new Promise<{ message: null; retry: false }>((resolve) => {
          finish = () => resolve({ message: null, retry: false });
        }),
    );
    registerGuestProductMigrator({ id: 'jobs', migrate }, runtime);
    claimGuestProductData('user-1');

    const first = runGuestProductMigrators({ userId: 'user-1', can }, runtime);
    const second = runGuestProductMigrators({ userId: 'user-1', can }, runtime);
    await vi.waitFor(() => expect(migrate).toHaveBeenCalled());
    finish();
    await Promise.all([first, second]);
    expect(migrate).toHaveBeenCalledTimes(1);
  });

  it('drops another account’s claim on an account switch', () => {
    claimGuestProductData('user-1');
    releaseGuestProductClaimUnlessOwnedBy('user-1');
    expect(isGuestProductDataClaimedBy('user-1')).toBe(true);
    releaseGuestProductClaimUnlessOwnedBy('user-2');
    expect(isGuestProductDataClaimedBy('user-1')).toBe(false);
  });
});
