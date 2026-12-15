const RETRY_GUARD_KEY = 'linear-pad:stale-chunk-reload';
const RETRY_HISTORY_STATE_KEY = '__linearPadStaleChunkReloadGuard';
// One soft attempt can legitimately spend 31.5s updating/installing/activating
// a service worker. Keep both recovery attempts in one cohort for much longer
// than that so the second page cannot mistake itself for a fresh first attempt.
const RETRY_GUARD_MS = 2 * 60_000;

/**
 * Workbox runtime caches that can hold a module script this build cannot run —
 * poisoned HTML-as-JS from an old SPA fallback, or an opaque error response an
 * earlier `statuses: [0, 200]` config stored.
 */
export const STALE_ASSET_CACHE_NAMES = ['linear-learn-lazy-assets-v2'] as const;

const STALE_CHUNK_PATTERNS = [
  /ChunkLoadError/i,
  /Loading chunk [^ ]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /The requested module ['"][^'"]+['"] does not provide an export named ['"][^'"]+['"]/i,
  /Importing binding name ['"][^'"]+['"] is not found/i,
  /Failed to load module script/i,
  /Expected a JavaScript-or-Wasm module script/i,
  /MIME type .+text\/html/i,
  /MIME type .+text\/plain/i,
  // React.lazy often surfaces a missing chunk as
  // `module.default` on an undefined namespace instead of the network error.
  /Cannot read properties of undefined \(reading 'default'\)/i,
  /Cannot read property 'default' of undefined/i,
  // A canceled Vite preload used to resolve the lazy CatalogProvider import as
  // undefined. Keep older/stale tabs recoverable while the fixed runtime takes over.
  /Cannot read properties of undefined \(reading 'CatalogProvider'\)/i,
  // A stale lazy chunk can resolve without its component export.
  /Element type is invalid\. Received a promise that resolves to:.*Lazy element type must resolve to a class or function/i,
  // Production React ships the same failure only as its error code.
  /Minified React error #306\b/i,
  // Vite's __vitePreload injects a <link rel="stylesheet"> for every CSS dep of
  // a lazy chunk and rejects on its `error` event with this exact message. Same
  // failure class as the JS-chunk patterns above (stale hash after a deploy, or
  // a dev-server restart mid dynamic-import) — without this pattern it falls
  // through to the raw ErrorBoundary card instead of the silent reload.
  /Unable to preload CSS for/i,
];

/**
 * Vite HMR can leave two React copies (or a null
 * `ReactCurrentDispatcher`) in the tab. Hooks then throw here — a hard reload
 * is the only reliable recovery; re-render keeps using the poisoned graph.
 */
const INVALID_REACT_DISPATCHER_PATTERNS = [
  /Invalid hook call/i,
  /Cannot read properties of null \(reading 'use[A-Za-z]+'\)/i,
  /Cannot read property 'use[A-Za-z]+' of null/i,
];

function matchesAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

/**
 * The text of an error and every `cause` beneath it. Each error is visited once:
 * a cause chain can loop through more than one link (A → B → A), and the boot
 * error path must not recurse forever on the error it was handed.
 */
function causeChainTexts(error: unknown): string[] {
  const texts: string[] = [];
  const seen = new Set<unknown>();
  let current = error;
  while (!seen.has(current)) {
    seen.add(current);
    if (typeof current === 'string') {
      texts.push(current);
      break;
    }
    if (!(current instanceof Error)) break;
    texts.push(`${current.name} ${current.message}`);
    current = current.cause;
  }
  return texts;
}

export function isStaleChunkError(error: unknown): boolean {
  return causeChainTexts(error).some((text) => matchesAny(text, STALE_CHUNK_PATTERNS));
}

export function isInvalidReactDispatcherError(error: unknown): boolean {
  return causeChainTexts(error).some((text) => matchesAny(text, INVALID_REACT_DISPATCHER_PATTERNS));
}

/** Deploy-stale chunks and HMR-poisoned React — both need a one-shot reload. */
export function isRecoverableBootError(error: unknown): boolean {
  return isStaleChunkError(error) || isInvalidReactDispatcherError(error);
}

/**
 * Drop the runtime asset caches that can hold a module this build cannot run.
 *
 * The Workbox precache is deliberately left alone. It is only ever written by a
 * service-worker `install`, so deleting it when no new build exists (captive
 * portal, CDN outage — both with `navigator.onLine === true`) leaves an
 * installed PWA with no offline shell and nothing to rebuild it. A real stale
 * deploy always ships a new sw.js, whose install/activate replaces the precache
 * for us.
 */
async function clearStaleAssetCaches(precacheScope?: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  const named = STALE_ASSET_CACHE_NAMES.map((name) => caches.delete(name).catch(() => false));
  let discovered: Promise<boolean>[] = [];
  try {
    const keys = await caches.keys();
    discovered = keys
      .filter(
        (name) =>
          /^linear-learn-lazy-assets(?:-|$)/.test(name) ||
          (precacheScope &&
            name.startsWith('workbox-precache-') &&
            name.endsWith(`-${precacheScope}`)),
      )
      .map((name) => caches.delete(name).catch(() => false));
  } catch {
    // caches.keys can throw in opaque private contexts — named deletes still run.
  }
  await Promise.all([...named, ...discovered]);
}

const SW_UPDATE_TIMEOUT_MS = 15_000;
const SW_INSTALL_TIMEOUT_MS = 15_000;
const SW_CONTROLLER_TIMEOUT_MS = 1_500;
const RECOVERY_RELOAD_DEADLINE_MS = 35_000;
const PAGE_SCHEDULED_KEY = '__linearPadStaleChunkReloadScheduled';

function waitForTimeout(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function waitForControllerChange(timeoutMs: number): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onChange);
      clearTimeout(timer);
      resolve();
    };
    const onChange = () => done();
    const timer = setTimeout(done, timeoutMs);
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
  });
}

function waitForWorkerInstalled(worker: ServiceWorker | null, timeoutMs: number): Promise<void> {
  if (!worker) return Promise.resolve();
  if (
    worker.state === 'installed' ||
    worker.state === 'activating' ||
    worker.state === 'activated' ||
    worker.state === 'redundant'
  ) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      worker.removeEventListener('statechange', onChange);
      clearTimeout(timer);
      resolve();
    };
    const onChange = () => {
      if (
        worker.state === 'installed' ||
        worker.state === 'activating' ||
        worker.state === 'activated' ||
        worker.state === 'redundant'
      ) {
        done();
      }
    };
    const timer = setTimeout(done, timeoutMs);
    worker.addEventListener('statechange', onChange);
    onChange();
  });
}

async function activateWaitingServiceWorker(scope: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    if (!registration) return;

    // Fetch a fresh sw.js first. Calling SKIP_WAITING before update() only
    // activates a worker that was already waiting — a brand-new install from
    // this update would otherwise stay waiting while we reload into the old
    // precached index.html (which still points at dead hashed chunks).
    if (registration.update) {
      await Promise.race([
        registration.update().catch(() => undefined),
        waitForTimeout(SW_UPDATE_TIMEOUT_MS),
      ]);
    }

    // update() can resolve while the new worker is still installing (precache
    // download). Reloading before it reaches `waiting` re-enters the old shell.
    if (registration.installing) {
      await waitForWorkerInstalled(registration.installing, SW_INSTALL_TIMEOUT_MS);
    }

    const waiting = registration.waiting;
    if (waiting) {
      const controllerChanged = waitForControllerChange(SW_CONTROLLER_TIMEOUT_MS);
      waiting.postMessage({ type: 'SKIP_WAITING' });
      await controllerChanged;
    }
  } catch {
    // Ignore — reload still helps once caches are cleared.
  }
}

async function unregisterAppServiceWorker(scope: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((registration) => registration.scope === scope)
        .map((registration) => registration.unregister().catch(() => false)),
    );
  } catch {
    // Ignore — reload still drops the controlled document.
  }
}

type RetryGuard = { at?: unknown; url?: unknown; attempt?: unknown };

function retryGuardFrom(value: unknown): RetryGuard | null {
  return typeof value === 'object' && value !== null ? (value as RetryGuard) : null;
}

function readRetryGuard(url: string): RetryGuard | null {
  let stored: RetryGuard | null = null;
  try {
    stored = retryGuardFrom(
      JSON.parse(window.sessionStorage.getItem(RETRY_GUARD_KEY) ?? 'null') as unknown,
    );
  } catch {
    // Private/sandboxed contexts may block sessionStorage entirely.
  }

  let historyGuard: RetryGuard | null = null;
  try {
    const state = retryGuardFrom(window.history.state);
    historyGuard = retryGuardFrom(
      state ? (state as Record<string, unknown>)[RETRY_HISTORY_STATE_KEY] : null,
    );
  } catch {
    // Some embedded browsers expose History but block its state store.
  }

  return (
    [stored, historyGuard]
      .filter((guard): guard is RetryGuard => guard?.url === url)
      .sort((left, right) => {
        const leftAt = typeof left.at === 'number' ? left.at : -Infinity;
        const rightAt = typeof right.at === 'number' ? right.at : -Infinity;
        if (leftAt !== rightAt) return rightAt - leftAt;
        const leftAttempt = typeof left.attempt === 'number' ? left.attempt : 0;
        const rightAttempt = typeof right.attempt === 'number' ? right.attempt : 0;
        return rightAttempt - leftAttempt;
      })[0] ?? null
  );
}

function writeRetryGuard(guard: RetryGuard): boolean {
  let persisted = false;
  try {
    window.sessionStorage.setItem(RETRY_GUARD_KEY, JSON.stringify(guard));
    persisted = true;
  } catch {
    // Fall through to history.state, which survives a same-entry reload.
  }
  try {
    const current = retryGuardFrom(window.history.state) ?? {};
    window.history.replaceState({ ...current, [RETRY_HISTORY_STATE_KEY]: guard }, '');
    persisted = true;
  } catch {
    // The caller refuses to reload when neither guard store is writable.
  }
  return persisted;
}

type ReloadPlan = 'soft' | 'hard' | false;

function recoverableErrorText(error: unknown): string {
  return causeChainTexts(error).join(' ');
}

function isSameOriginHashedAssetFailure(error: unknown): boolean {
  if (typeof window === 'undefined') return false;
  const match = recoverableErrorText(error).match(/https?:\/\/[^\s)'\"]+/i);
  if (!match) return false;
  try {
    const failed = new URL(match[0]);
    return (
      failed.origin === new URL(window.location.href).origin &&
      /\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(?:js|mjs|css)$/.test(failed.pathname)
    );
  } catch {
    return false;
  }
}

function wasScheduledThisPage(): boolean {
  return Boolean((window as unknown as Record<string, unknown>)[PAGE_SCHEDULED_KEY]);
}

/** True once this page has scheduled its stale-chunk reload. */
export function isStaleChunkReloadPending(): boolean {
  return typeof window !== 'undefined' && wasScheduledThisPage();
}

function markScheduledThisPage(): void {
  (window as unknown as Record<string, unknown>)[PAGE_SCHEDULED_KEY] = true;
}

function reloadWhenRecoverySettles(recover: Promise<unknown>): void {
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    clearTimeout(deadline);
    window.location.reload();
  };
  // CacheStorage and ServiceWorker promises have both been observed hanging in
  // Chromium. The recovery work is best-effort; it must never hold the tab on
  // the "Updating" boundary forever.
  const deadline = setTimeout(reload, RECOVERY_RELOAD_DEADLINE_MS);
  void recover.then(reload, reload);
}

/**
 * Same-page duplicate callers (vite:preloadError + ErrorBoundary) collapse.
 * After a reload, a still-stale graph means the old SW served the previous
 * index.html — drop every cache and unregister so the next load hits origin.
 */
function planReloadForUrl(url: string, hardFirst: boolean): ReloadPlan {
  if (wasScheduledThisPage()) return false;

  const now = Date.now();
  const previous = readRetryGuard(url);
  const recentSameUrl =
    previous?.url === url && typeof previous.at === 'number' && now - previous.at < RETRY_GUARD_MS;
  const previousAttempt =
    recentSameUrl && typeof previous.attempt === 'number'
      ? previous.attempt
      : recentSameUrl
        ? 1
        : 0;
  if (previousAttempt >= 2) return false;

  const attempt = previousAttempt + 1;
  if (!writeRetryGuard({ at: now, url, attempt })) return false;
  markScheduledThisPage();
  return attempt === 1 && !hardFirst ? 'soft' : 'hard';
}

/**
 * Clears poisoned asset caches and reloads once when a deploy leaves the tab
 * on a dead hashed module graph, or when Vite HMR leaves React's hook
 * dispatcher null. Returns true when a reload is scheduled or already pending
 * for this page so later error boundaries render recovery UI instead of filing
 * the same recovered failure as a crash.
 */
export function reloadOnceForStaleChunk(error: unknown): boolean {
  if (typeof window === 'undefined' || !isRecoverableBootError(error)) return false;
  // Offline, a plain import failure looks identical to a stale-deploy 404. It is
  // not one: dropping the cached lazy chunks takes away the only copy the
  // installed PWA has, and the reload lands on the browser's network-error page.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (wasScheduledThisPage()) return true;

  try {
    const plan = planReloadForUrl(window.location.href, isSameOriginHashedAssetFailure(error));
    if (!plan) return false;
    const scope = new URL('/', window.location.href).href;

    // Run independent cleanup concurrently. In particular, a wedged CacheStorage
    // operation must not prevent the worker update/unregister from starting.
    const recover =
      plan === 'hard'
        ? Promise.all([clearStaleAssetCaches(scope), unregisterAppServiceWorker(scope)])
        : Promise.all([clearStaleAssetCaches(), activateWaitingServiceWorker(scope)]);

    reloadWhenRecoverySettles(recover);
    return true;
  } catch {
    return false;
  }
}

/** Vite fires this on dynamic import / preload failures before React may catch them. */
export function installVitePreloadErrorRecovery(): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const onPreloadError = (event: Event) => {
    const payload = event as Event & { payload?: unknown };
    const error =
      payload.payload instanceof Error
        ? payload.payload
        : new TypeError('Failed to fetch dynamically imported module');
    // Vite turns a canceled preload error into a fulfilled `undefined` import;
    // keep the rejection intact while the asynchronous recovery prepares a reload.
    reloadOnceForStaleChunk(error);
  };

  window.addEventListener('vite:preloadError', onPreloadError);
  return () => window.removeEventListener('vite:preloadError', onPreloadError);
}
