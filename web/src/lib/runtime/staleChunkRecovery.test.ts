/** @vitest-environment happy-dom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STALE_ASSET_CACHE_NAMES,
  installVitePreloadErrorRecovery,
  isInvalidReactDispatcherError,
  isRecoverableBootError,
  isStaleChunkError,
  reloadOnceForStaleChunk,
} from './staleChunkRecovery';

describe('isStaleChunkError', () => {
  it.each([
    new TypeError('Failed to fetch dynamically imported module: /assets/route-old.js'),
    new Error('Loading chunk 42 failed'),
    Object.assign(new Error('request failed'), { name: 'ChunkLoadError' }),
    new Error('Importing a module script failed'),
    new TypeError('error loading dynamically imported module'),
    new SyntaxError(
      "The requested module './progress-DacL-0ZA.js' does not provide an export named 'D'",
    ),
    new SyntaxError("Importing binding name 'a' is not found."),
    new Error(
      'Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html"',
    ),
    'Failed to load module script: MIME type of "text/html"',
    // Missing /assets/* 404s as text/plain from the production static proxy.
    new Error(
      'Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/plain"',
    ),
    'Failed to load module script: MIME type of "text/plain"',
    // Lazy/MF often wrap a missing chunk as module.default on undefined.
    new TypeError("Cannot read properties of undefined (reading 'default')"),
    new TypeError("Cannot read property 'default' of undefined"),
    new TypeError("Cannot read properties of undefined (reading 'CatalogProvider')"),
    new Error(
      'Element type is invalid. Received a promise that resolves to: undefined. Lazy element type must resolve to a class or function.',
    ),
    new Error(
      'Minified React error #306; visit https://reactjs.org/docs/error-decoder.html for the full message or use the non-minified dev environment for full errors and additional helpful warnings.',
    ),
    // Vite's __vitePreload <link rel="stylesheet"> failing for a lazy chunk's CSS.
    new Error('Unable to preload CSS for /assets/LandingSiteFooter-B_MJdIgY.css'),
  ])('recognizes deploy-time module failures', (error) => {
    expect(isStaleChunkError(error)).toBe(true);
  });

  it('recognizes a stale chunk error nested as the cause', () => {
    expect(
      isStaleChunkError(
        new Error('route render failed', {
          cause: new TypeError('Failed to fetch dynamically imported module'),
        }),
      ),
    ).toBe(true);
  });

  it('terminates on a cause chain that loops through more than one error', () => {
    const a = new Error('outer');
    const b = new Error('inner', { cause: a });
    (a as Error & { cause?: unknown }).cause = b;
    expect(isStaleChunkError(a)).toBe(false);
    expect(isInvalidReactDispatcherError(a)).toBe(false);
  });

  it('does not reload for ordinary application errors', () => {
    expect(isStaleChunkError(new Error('Invalid lesson data'))).toBe(false);
    expect(
      isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'map')")),
    ).toBe(false);
  });
});

describe('isInvalidReactDispatcherError', () => {
  it.each([
    new TypeError("Cannot read properties of null (reading 'useCallback')"),
    new TypeError("Cannot read properties of null (reading 'useState')"),
    new TypeError("Cannot read property 'useEffect' of null"),
    new Error(
      'Invalid hook call. Hooks can only be called inside of the body of a function component.',
    ),
  ])('recognizes a poisoned React dispatcher', (error) => {
    expect(isInvalidReactDispatcherError(error)).toBe(true);
    expect(isRecoverableBootError(error)).toBe(true);
  });

  it('does not treat ordinary null-property errors as dispatcher failures', () => {
    expect(
      isInvalidReactDispatcherError(
        new TypeError("Cannot read properties of null (reading 'map')"),
      ),
    ).toBe(false);
    expect(isInvalidReactDispatcherError(new Error('Invalid lesson data'))).toBe(false);
  });
});

describe('reloadOnceForStaleChunk', () => {
  const deleteCache = vi.fn(async () => true);
  let reload: ReturnType<typeof vi.fn>;
  let postMessage: ReturnType<typeof vi.fn>;
  let addEventListener: ReturnType<typeof vi.fn>;
  let removeEventListener: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    deleteCache.mockClear();
    reload = vi.fn();
    const controllerListeners = new Set<EventListener>();
    addEventListener = vi.fn((type: string, listener: EventListener) => {
      if (type === 'controllerchange') controllerListeners.add(listener);
    });
    removeEventListener = vi.fn((type: string, listener: EventListener) => {
      if (type === 'controllerchange') controllerListeners.delete(listener);
    });
    postMessage = vi.fn(() => {
      for (const listener of controllerListeners) listener(new Event('controllerchange'));
    });

    vi.stubGlobal('caches', {
      delete: deleteCache,
      keys: vi.fn(async () => [] as string[]),
    });
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        href: 'https://linearpad.linearbits.com/learn',
        reload,
      },
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => ({
          waiting: { postMessage },
          update: vi.fn(async () => undefined),
        })),
        addEventListener,
        removeEventListener,
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.history.replaceState(null, '');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  it('clears runtime asset caches but never the precache, and reloads once', async () => {
    const update = vi.fn(async () => undefined);
    const getRegistration = vi.fn(async () => ({
      waiting: { postMessage },
      update,
    }));
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration, addEventListener, removeEventListener },
    });
    vi.stubGlobal('caches', {
      delete: deleteCache,
      keys: vi.fn(async () => [
        'workbox-precache-v2-https://linearpad.linearbits.com/',
        'linear-learn-lazy-assets-v2',
      ]),
    });

    const error = new TypeError(
      'Failed to fetch dynamically imported module: /assets/FeedbackHost-old.js',
    );
    expect(reloadOnceForStaleChunk(error)).toBe(true);

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });

    for (const name of STALE_ASSET_CACHE_NAMES) {
      expect(deleteCache).toHaveBeenCalledWith(name);
    }
    expect(deleteCache).toHaveBeenCalledWith('linear-learn-lazy-assets-v2');
    // Online but unfetchable (captive portal, CDN outage) reaches here too, and
    // nothing rewrites the precache except a service-worker install — deleting it
    // would leave the installed PWA with no offline shell at all.
    expect(deleteCache).not.toHaveBeenCalledWith(
      'workbox-precache-v2-https://linearpad.linearbits.com/',
    );
    // Fresh sw.js must be pulled before SKIP_WAITING, or a just-installed worker
    // stays waiting while reload re-enters the old precached shell.
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(
      postMessage.mock.invocationCallOrder[0]!,
    );
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(update).toHaveBeenCalledTimes(1);
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('hard-recovers a confirmed same-origin hashed asset miss on the first reload', async () => {
    const unregister = vi.fn(async () => true);
    const unregisterOtherApp = vi.fn(async () => true);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => null),
        getRegistrations: vi.fn(async () => [
          { scope: 'https://linearpad.linearbits.com/', unregister },
          { scope: 'https://linearpad.linearbits.com/other-app/', unregister: unregisterOtherApp },
        ]),
        addEventListener,
        removeEventListener,
      },
    });
    vi.stubGlobal('caches', {
      delete: deleteCache,
      keys: vi.fn(async () => [
        'workbox-precache-v2-https://linearpad.linearbits.com/',
        'linear-learn-lazy-assets-v2',
        'workbox-precache-v2-https://linearpad.linearbits.com/other-app/',
        'other-app-offline-documents',
      ]),
    });

    const error = new TypeError(
      'Failed to fetch dynamically imported module: https://linearpad.linearbits.com/assets/CatalogProvider-BRQKMSDg.js',
    );
    expect(reloadOnceForStaleChunk(error)).toBe(true);

    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(unregisterOtherApp).not.toHaveBeenCalled();
    expect(deleteCache).toHaveBeenCalledWith(
      'workbox-precache-v2-https://linearpad.linearbits.com/',
    );
    expect(deleteCache).not.toHaveBeenCalledWith(
      'workbox-precache-v2-https://linearpad.linearbits.com/other-app/',
    );
    expect(deleteCache).not.toHaveBeenCalledWith('other-app-offline-documents');
  });

  it('hard-recovers a same-origin CSS preload failure on a lazy landing chunk', async () => {
    const unregister = vi.fn(async () => true);
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: 'http://localhost:4403/', reload },
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => null),
        getRegistrations: vi.fn(async () => [{ scope: 'http://localhost:4403/', unregister }]),
        addEventListener,
        removeEventListener,
      },
    });
    vi.stubGlobal('caches', {
      delete: deleteCache,
      keys: vi.fn(async () => ['workbox-precache-v2-http://localhost:4403/']),
    });

    // The __vitePreload <link rel="stylesheet"> failure surfaced when a lazy
    // route's CSS chunk 404s — e.g. LandingPage pulling in LandingSiteFooter.
    const error = new Error(
      'Unable to preload CSS for http://localhost:4403/assets/LandingSiteFooter-B_MJdIgY.css',
    );
    expect(reloadOnceForStaleChunk(error)).toBe(true);

    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(deleteCache).toHaveBeenCalledWith('workbox-precache-v2-http://localhost:4403/');
  });

  it('waits for an installing worker to finish before skipWaiting', async () => {
    const listeners = new Set<EventListener>();
    const installing = {
      state: 'installing' as ServiceWorkerState,
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        if (type === 'statechange') listeners.add(listener);
      }),
      removeEventListener: vi.fn((_type: string, listener: EventListener) => {
        listeners.delete(listener);
      }),
    };
    const waiting = { postMessage };
    const registration = {
      installing,
      get waiting() {
        return installing.state === 'installed' ? waiting : null;
      },
      update: vi.fn(async () => undefined),
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => registration),
        addEventListener,
        removeEventListener,
      },
    });

    const error = new TypeError(
      'Failed to fetch dynamically imported module: /assets/CanvasStage-old.js',
    );
    expect(reloadOnceForStaleChunk(error)).toBe(true);

    await Promise.resolve();
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();
    expect(postMessage).not.toHaveBeenCalled();

    installing.state = 'installed';
    for (const listener of listeners) listener(new Event('statechange'));

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('unregisters the service worker after a reload that still has a dead chunk', async () => {
    const unregister = vi.fn(async () => true);
    const getRegistrations = vi.fn(async () => [
      { scope: 'https://linearpad.linearbits.com/', unregister },
    ]);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => ({
          waiting: { postMessage },
          update: vi.fn(async () => undefined),
        })),
        getRegistrations,
        addEventListener,
        removeEventListener,
      },
    });
    vi.stubGlobal('caches', {
      delete: deleteCache,
      keys: vi.fn(async () => [
        'workbox-precache-v2-https://linearpad.linearbits.com/',
        'linear-learn-lazy-assets-v2',
      ]),
    });

    const error = new TypeError(
      'Failed to fetch dynamically imported module: /assets/CanvasStage-old.js',
    );
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
    expect(unregister).not.toHaveBeenCalled();
    expect(deleteCache).not.toHaveBeenCalledWith(
      'workbox-precache-v2-https://linearpad.linearbits.com/',
    );

    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(2);
    });
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(deleteCache).toHaveBeenCalledWith(
      'workbox-precache-v2-https://linearpad.linearbits.com/',
    );
    expect(deleteCache).toHaveBeenCalledWith('linear-learn-lazy-assets-v2');

    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    expect(reloadOnceForStaleChunk(error)).toBe(false);
  });

  it('keeps a slow soft recovery in one cohort, then hard-recovers and stops', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-08T12:00:00Z'));
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: 'https://linearpad.linearbits.com/admin', reload },
    });
    const unregister = vi.fn(async () => true);
    const installing = {
      state: 'installing' as ServiceWorkerState,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => ({
          installing,
          waiting: null,
          update: vi.fn(() => new Promise<void>(() => undefined)),
        })),
        getRegistrations: vi.fn(async () => [
          { scope: 'https://linearpad.linearbits.com/', unregister },
        ]),
        addEventListener,
        removeEventListener,
      },
    });

    const error = new TypeError("Cannot read properties of undefined (reading 'default')");
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(reload).toHaveBeenCalledTimes(1);

    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).toHaveBeenCalledTimes(2);
    expect(unregister).toHaveBeenCalledTimes(1);

    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    expect(reloadOnceForStaleChunk(error)).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('reloads by the deadline when Chromium leaves cache cleanup pending', async () => {
    vi.useFakeTimers();
    let resolveKeys: (names: string[]) => void = () => undefined;
    vi.stubGlobal('caches', {
      delete: deleteCache,
      keys: vi.fn(
        () =>
          new Promise<string[]>((resolve) => {
            resolveKeys = resolve;
          }),
      ),
    });

    const error = new TypeError(
      'Failed to fetch dynamically imported module: /assets/route-old.js',
    );
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.advanceTimersByTimeAsync(34_999);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
    resolveKeys([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('uses reload-surviving history state when session storage is blocked', async () => {
    window.history.replaceState({ keep: 'app-state' }, '');
    vi.spyOn(window.sessionStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(window.sessionStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const error = new TypeError("Cannot read properties of undefined (reading 'default')");

    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(window.history.state).toMatchObject({
      keep: 'app-state',
      __linearPadStaleChunkReloadGuard: { attempt: 1 },
    });

    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(2));

    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    expect(reloadOnceForStaleChunk(error)).toBe(false);
    expect(window.history.state).toMatchObject({
      keep: 'app-state',
      __linearPadStaleChunkReloadGuard: { attempt: 2 },
    });
  });

  it('refuses automatic recovery when no reload guard can persist', () => {
    vi.spyOn(window.sessionStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(window.sessionStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    expect(
      reloadOnceForStaleChunk(
        new TypeError('Failed to fetch dynamically imported module: /assets/route-old.js'),
      ),
    ).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads once when Vite HMR leaves React's hook dispatcher null", async () => {
    const error = new TypeError("Cannot read properties of null (reading 'useCallback')");
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
    expect(reloadOnceForStaleChunk(error)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads for lazy default-interop failures after a missing chunk', async () => {
    const getRegistration = vi.fn(async () => ({
      waiting: null,
      update: vi.fn(async () => undefined),
    }));
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration,
        addEventListener,
        removeEventListener,
      },
    });

    expect(
      reloadOnceForStaleChunk(
        new TypeError("Cannot read properties of undefined (reading 'default')"),
      ),
    ).toBe(true);

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
  });

  it('leaves the precache alone when the device is offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });

    expect(
      reloadOnceForStaleChunk(
        new TypeError('Failed to fetch dynamically imported module: /assets/CatalogProvider-x.js'),
      ),
    ).toBe(false);

    await Promise.resolve();
    expect(deleteCache).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('ignores non-chunk errors', () => {
    expect(reloadOnceForStaleChunk(new Error('Invalid lesson data'))).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('installVitePreloadErrorRecovery', () => {
  let reload: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    delete (window as unknown as Record<string, unknown>).__linearPadStaleChunkReloadScheduled;
    reload = vi.fn();
    vi.stubGlobal('caches', {
      delete: vi.fn(async () => true),
      keys: vi.fn(async () => [] as string[]),
    });
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        href: 'https://linearpad.linearbits.com/',
        reload,
      },
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => ({
          waiting: null,
          update: vi.fn(async () => undefined),
        })),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reloads without turning a failed Vite import into undefined', async () => {
    const dispose = installVitePreloadErrorRecovery();
    const error = new TypeError('Failed to fetch dynamically imported module');
    const importPromise = Promise.reject(error).catch((reason: unknown) => {
      const event = new Event('vite:preloadError', { cancelable: true });
      Object.assign(event, { payload: reason });
      window.dispatchEvent(event);
      if (!event.defaultPrevented) throw reason;
    });

    await expect(importPromise).rejects.toBe(error);
    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
    dispose();
  });
});
