import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

describe('isExperimentsEnabled', () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it('is off until the site-config flag says otherwise, even in dev', async () => {
    const runtime = createTestRuntime();
    const { isExperimentsEnabled } = await import('./experimentsAccess');
    expect(isExperimentsEnabled(runtime)).toBe(false);
  });

  it('opens once the flag is published on, and closes again', async () => {
    const runtime = createTestRuntime();
    const { isExperimentsEnabled, setExperimentsEnabled } = await import('./experimentsAccess');

    setExperimentsEnabled(true, runtime);
    expect(isExperimentsEnabled(runtime)).toBe(true);
    setExperimentsEnabled(false, runtime);
    expect(isExperimentsEnabled(runtime)).toBe(false);
  });

  it('stays shut in a production build even with the flag on — no lab chunk to open', async () => {
    const runtime = createTestRuntime();
    vi.stubEnv('DEV', false);
    vi.stubEnv('PROD', true);
    const { isExperimentsEnabled, setExperimentsEnabled } = await import('./experimentsAccess');

    setExperimentsEnabled(true, runtime);
    expect(isExperimentsEnabled(runtime)).toBe(false);
  });
});
