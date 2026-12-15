import { describe, expect, it, vi } from 'vitest';
import { resolveServiceWorkerRegister } from './pwaRegisterModule';

describe('resolveServiceWorkerRegister', () => {
  it('returns null instead of throwing for missing or malformed modules', () => {
    expect(resolveServiceWorkerRegister(undefined)).toBeNull();
    expect(resolveServiceWorkerRegister(null)).toBeNull();
    expect(resolveServiceWorkerRegister({})).toBeNull();
    expect(resolveServiceWorkerRegister({ registerSW: 'invalid' })).toBeNull();
  });

  it('returns a valid registerSW export', () => {
    const registerSW = vi.fn(() => vi.fn(async () => undefined));
    expect(resolveServiceWorkerRegister({ registerSW })).toBe(registerSW);
  });
});
