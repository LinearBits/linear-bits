/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./themes/index.css', () => ({}));
vi.mock('./theme.css', () => ({}));

describe('ensureThemeCss', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('caches pack and shell loaders (idempotent)', async () => {
    const mod = await import('./ensureThemeCss');
    expect(mod.ensureThemePacksCssLoaded()).toBe(mod.ensureThemePacksCssLoaded());
    expect(mod.ensureThemeShellCssLoaded()).toBe(mod.ensureThemeShellCssLoaded());
    await expect(mod.ensureDeferredThemeCssLoaded()).resolves.toHaveLength(2);
  });
});
