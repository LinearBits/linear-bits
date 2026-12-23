/**
 * @vitest-environment happy-dom
 *
 * Learn infra flaw audit item 17: `enableDojoProgressSync` used to set
 * `hydrated = true` before the pull ran, so a failed pull still permanently
 * marked the module hydrated. Sync stayed on and the next level completion
 * pushed this device's rows without ever having merged the account's — the
 * hook only reset that flag on unmount. A failed pull must be a failed
 * hydrate, same as notes/bookmarks, so the next enable call retries it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({
  pullProgress: vi.fn(),
  pushProgress: vi.fn(),
}));

vi.mock('@/platform', () => ({
  isPlatformConfigured: () => Promise.resolve(true),
  platformFetch: () => Promise.resolve({ id: 'u1', is_anonymous: false }),
  platformFetchResult: () =>
    Promise.resolve({ ok: true, status: 200, data: { id: 'u1', is_anonymous: false } }),
  pullProgress: () => platform.pullProgress(),
  pushProgress: (...args: unknown[]) => platform.pushProgress(...args),
}));

import { enableDojoProgressSync, resetDojoProgressSync } from './dojoProgressSync';
import { clearDojoProgress } from './dojoProgress';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createAppRuntime();
  localStorage.clear();
  clearDojoProgress(runtime);
  platform.pushProgress.mockReset().mockResolvedValue({ ok: true, retryable: false, status: 200 });
});

afterEach(() => {
  resetDojoProgressSync(runtime);
});

describe('dojo sync hydrate retry after a failed pull', () => {
  it('retries the pull on the next enable instead of skipping straight to push', async () => {
    platform.pullProgress
      .mockReset()
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'boom', retryable: true })
      .mockResolvedValue({ ok: true, status: 200, data: [] });

    const firstEnable = await enableDojoProgressSync('u1', runtime);
    expect(firstEnable).toBe(true);
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);

    // A second enable call (e.g. the next mount, or a retry after the outage
    // clears) must attempt the pull again rather than treating the module as
    // already hydrated from the failed attempt.
    await enableDojoProgressSync('u1', runtime);
    expect(platform.pullProgress).toHaveBeenCalledTimes(2);
  });

  it('does not retry once a pull has actually succeeded', async () => {
    platform.pullProgress.mockReset().mockResolvedValue({ ok: true, status: 200, data: [] });

    await enableDojoProgressSync('u1', runtime);
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);

    await enableDojoProgressSync('u1', runtime);
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);
  });
});
