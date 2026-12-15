/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

async function freshView() {
  vi.resetModules();
  return import('./typeAlongViewHelpers');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('prefersReducedMotion', () => {
  it('creates one MediaQueryList and reads it live', async () => {
    const list = { matches: false } as MediaQueryList;
    const matchMedia = vi.fn(() => list);
    vi.stubGlobal('matchMedia', matchMedia);
    const { prefersReducedMotion } = await freshView();

    expect(prefersReducedMotion()).toBe(false);
    (list as { matches: boolean }).matches = true;
    expect(prefersReducedMotion()).toBe(true);
    expect(prefersReducedMotion()).toBe(true);

    expect(matchMedia).toHaveBeenCalledTimes(1);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  it('is false, and keeps asking, while matchMedia is unavailable', async () => {
    vi.stubGlobal('matchMedia', undefined);
    const { prefersReducedMotion } = await freshView();
    expect(prefersReducedMotion()).toBe(false);

    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }) as MediaQueryList),
    );
    expect(prefersReducedMotion()).toBe(true);
  });
});
