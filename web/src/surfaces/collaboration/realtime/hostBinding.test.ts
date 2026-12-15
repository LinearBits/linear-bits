import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiServerHttpBase, hasConfiguredServer } from './index';

describe('realtime host binding', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('routes LinearBits retired hosts through @linearbits/shared/api', () => {
    vi.stubEnv('VITE_API_SERVER_URL', '');
    vi.stubGlobal('location', new URL('https://linearpad.linearbits.com/learn'));
    expect(apiServerHttpBase()).toBe('https://linearbits.com');
    expect(hasConfiguredServer()).toBe(false);
  });
});
