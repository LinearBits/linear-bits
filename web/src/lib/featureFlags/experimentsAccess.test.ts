import { afterEach, describe, expect, it, vi } from 'vitest';

describe('isExperimentsEnabled', () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it('is off until the site-config flag says otherwise, even in dev', async () => {
    const { isExperimentsEnabled } = await import('./experimentsAccess');
    expect(isExperimentsEnabled()).toBe(false);
  });

  it('opens once the flag is published on, and closes again', async () => {
    const { isExperimentsEnabled, setExperimentsEnabled } = await import('./experimentsAccess');

    setExperimentsEnabled(true);
    expect(isExperimentsEnabled()).toBe(true);
    setExperimentsEnabled(false);
    expect(isExperimentsEnabled()).toBe(false);
  });

  it('stays shut in a production build even with the flag on — no lab chunk to open', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('PROD', true);
    const { isExperimentsEnabled, setExperimentsEnabled } = await import('./experimentsAccess');

    setExperimentsEnabled(true);
    expect(isExperimentsEnabled()).toBe(false);
  });
});
