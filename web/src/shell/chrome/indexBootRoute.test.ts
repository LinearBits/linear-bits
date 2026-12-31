// @vitest-environment happy-dom

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { DEFAULTS_KEY } from '@/store/workspace/workspaceConstants';

const indexHtml = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../../index.html'),
  'utf8',
);
const bootScript = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((match) => match[1] ?? '')
  .find((body) => body.includes('data-boot-route'));

function bootAt(path: string) {
  window.history.replaceState(null, '', path);
  document.documentElement.removeAttribute('data-boot-route');
  for (const link of document.head.querySelectorAll('link[rel="preload"]')) link.remove();
  new Function(bootScript ?? '')();
  return {
    route: document.documentElement.getAttribute('data-boot-route'),
    heroPreloaded: document.head.querySelector('link[rel="preload"][as="image"]') != null,
  };
}

describe('index.html boot route', () => {
  afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    document.documentElement.classList.remove('dark', 'cb');
  });

  it('reads the same key the app writes for the signed-in hint', () => {
    expect(bootScript).toContain(`'${STORAGE_KEYS.AUTH_SIGNED_IN_HINT}'`);
  });

  it.each([
    { stored: null, search: '', expected: 'dark' },
    { stored: '{"theme":"dark"}', search: '', expected: 'dark' },
    { stored: '{"theme":"light"}', search: '', expected: 'light' },
    { stored: '{"theme":"dark"}', search: '?theme=light', expected: 'light' },
    { stored: 'invalid JSON', search: '', expected: 'dark' },
  ])(
    'paints $expected on Jobs with stored theme $stored and query "$search"',
    ({ stored, search, expected }) => {
      if (stored !== null) localStorage.setItem(DEFAULTS_KEY, stored);
      expect(bootAt(`/jobs${search}`).route).toBe('app');
      expect(document.documentElement.classList.contains('dark')).toBe(expected === 'dark');
    },
  );

  it('paints the Learn hero with its room preload on /', () => {
    expect(bootAt('/')).toEqual({ route: 'home', heroPreloaded: true });
  });

  it('paints the neutral skeleton on / for a returning account', () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    expect(bootAt('/')).toEqual({ route: 'app', heroPreloaded: false });
  });

  it('keeps the Learn hero on / when storage cannot be read', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      expect(bootAt('/')).toEqual({ route: 'home', heroPreloaded: true });
    } finally {
      getItem.mockRestore();
    }
  });

  it('keeps the shared dark palette when browser storage is unavailable', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      expect(bootAt('/learn?theme=dark&palette=cb').route).toBe('learn');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.documentElement.classList.contains('cb')).toBe(true);
    } finally {
      getItem.mockRestore();
    }
  });

  it('uses the same boot frame for the legacy Learn alias', () => {
    expect(bootAt('/home')).toEqual({ route: 'home', heroPreloaded: true });
    expect(bootAt('/home/')).toEqual({ route: 'home', heroPreloaded: true });
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    expect(bootAt('/home')).toEqual({ route: 'app', heroPreloaded: false });
  });

  it('keeps the route-specific sections and paints nothing on other routes', () => {
    expect(bootAt('/learn')).toEqual({ route: 'learn', heroPreloaded: false });
    expect(bootAt('/learn/memory/grammar/search-and-order')).toEqual({
      route: 'memory-chapter',
      heroPreloaded: false,
    });
    expect(bootAt('/company')).toEqual({ route: 'platform', heroPreloaded: false });
    expect(bootAt('/pricing')).toEqual({ route: 'app', heroPreloaded: false });
  });

  it('gives every boot route the script can pick a section, except the neutral app skeleton', () => {
    for (const route of ['platform', 'home', 'learn', 'memory-chapter']) {
      expect(indexHtml, route).toContain(`<section class="boot-route boot-route--${route}">`);
      expect(indexHtml, route).toContain(`html[data-boot-route='${route}'] .boot-route--${route}`);
    }
    expect(indexHtml).not.toContain('boot-route--app');
  });
});
