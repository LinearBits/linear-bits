import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isPwaHashedMedia,
  isPwaLazyAsset,
  isPwaPublicMedia,
  isPwaSpaNavigation,
} from '../../../scripts/pwaNavigation.mts';

/**
 * Guards the service-worker contract declared in `linear-learn/vite.config.ts`.
 * It is a config file, so the assertions read the source: there is no runtime
 * seam that exposes the resolved VitePWA options.
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const source = readFileSync(path.join(repoRoot, 'vite.config.ts'), 'utf8');
const navSource = readFileSync(path.join(repoRoot, 'scripts/pwaNavigation.mts'), 'utf8');
const offlineSmoke = readFileSync(
  path.join(repoRoot, 'scripts/smoke/pwa-offline-smoke.mjs'),
  'utf8',
);

/** Reads back a regex literal declared in one of those sources. */
const readRegex = (from: string, pattern: RegExp, flags = '') => {
  const literal = from.match(pattern)?.[1] ?? '';
  expect(literal.startsWith('/') && literal.endsWith('/')).toBe(true);
  return new RegExp(literal.slice(1, -1), flags);
};

/** Reads back the `urlPattern` + `handler` of the runtime cache with this name. */
const runtimeCache = (cacheName: string) => {
  const upTo = source.indexOf(`cacheName: '${cacheName}'`);
  expect(upTo).toBeGreaterThan(0);
  const block = source.slice(0, upTo);
  // `\s*` rather than a single space — prettier wraps a long pattern onto its own line.
  const patterns = [...block.matchAll(/urlPattern:\s*(.+),$/gm)];
  const handlers = [...block.matchAll(/^\s*handler: '(.+)',$/gm)];
  const literal = patterns.at(-1)?.[1] ?? '';
  const handler = handlers.at(-1)?.[1] ?? '';
  // A pattern can also be a predicate imported from scripts/pwaNavigation.mts.
  const predicates: Record<string, typeof isPwaPublicMedia> = {
    isPwaLazyAsset,
    isPwaHashedMedia,
    isPwaPublicMedia,
  };
  if (literal in predicates) {
    const predicate = predicates[literal]!;
    return {
      matches: (url: string, sameOrigin = true) =>
        predicate({ url: new URL(url, 'https://linearbits.com'), sameOrigin }),
      handler,
    };
  }
  expect(literal.startsWith('/') && literal.endsWith('/')).toBe(true);
  return { matches: (url: string) => new RegExp(literal.slice(1, -1)).test(url), handler };
};

describe('vite-plugin-pwa service worker configuration', () => {
  it('leaves the update timing to main.tsx instead of reloading on activate', () => {
    // `autoUpdate` makes the virtual register module reload the tab the instant a
    // new SW activates, so the deferred update in src/main.tsx never runs.
    expect(source).toContain("registerType: 'prompt'");
    expect(source).not.toContain("registerType: 'autoUpdate'");
    expect(source).toContain('clientsClaim: true');
  });

  it('never skips waiting inside the worker, or the prompt path is dead', () => {
    // workbox-window only dispatches `waiting` when the worker is still in the
    // `installed` state 200 ms after install (workbox-window `_onStateChange`),
    // and vite-plugin-pwa's prompt-mode register calls `onNeedRefresh` — and
    // attaches its `controlling` → `onNeedReload` listener — only from that
    // `waiting` handler. An eager `self.skipWaiting()` moves the worker to
    // `activating` inside that window, so the discovering tab never hears about
    // the update and keeps its old module graph under a new controller. The
    // generated worker still handles SKIP_WAITING messages, which is what
    // `updateSW(true)` and staleChunkRecovery.ts use to activate it on demand.
    const workbox = source.slice(source.indexOf('workbox: {'), source.indexOf('runtimeCaching: ['));
    expect(workbox).not.toMatch(/^\s*skipWaiting: true,/m);
  });

  it('drops the vite preload graph from the precache seed', () => {
    // `modulePreload: true` emits the whole HTML graph; seeding the precache
    // from those tags would pull 150+ lazy files into every first visit.
    expect(source).toContain('modulePreload: true,');
    expect(source).toContain('.filter((tag) => !/rel="modulepreload"/.test(tag))');
    expect(source).toContain('if (manifest.length > MAX_PRECACHE_FILES)');
  });

  it('builds the precache from finalized bundle output without masking render failures', () => {
    const capture = source.indexOf("name: 'linear-learn-pwa-build-output'");
    const pwa = source.indexOf('VitePWA({');
    expect(capture).toBeGreaterThan(-1);
    expect(pwa).toBeGreaterThan(capture);
    expect(source).toContain("order: 'post'");
    expect(source).toContain("pwaBuildOutputText.get('index.html')");
    expect(source).not.toContain("readFileSync(path.join(distDir, 'index.html')");
    expect(source).toContain('manifest: []');
    expect(source).toContain('PWA generation skipped because the client bundle did not render');
  });

  it('resolves React without a federation host or prefix aliases', () => {
    // The animation packages build in-repo (packages/anim-*), so there is no
    // remote left to share React singletons with.
    expect(source).not.toContain('federation({');
    expect(source).not.toContain("from '@module-federation/vite'");
    expect(source).not.toContain("react: path.join(repoRoot, 'node_modules/react')");
    expect(source).not.toContain("'react-dom': path.join(repoRoot, 'node_modules/react-dom')");
  });

  it('keeps the precache file ceiling identical in the build and the post-build gate', () => {
    // scripts/gates/pwa-budget.mjs re-checks a built dist, so both read the
    // single shared ceiling in scripts/lib/pwaBudget.mjs.
    const budget = readFileSync(path.join(repoRoot, 'scripts/gates/pwa-budget.mjs'), 'utf8');
    const shared = readFileSync(path.join(repoRoot, 'scripts/lib/pwaBudget.mjs'), 'utf8');
    const ceiling = Number(shared.match(/MAX_PRECACHE_FILES = (\d+)/)?.[1] ?? 0);
    expect(ceiling).toBeGreaterThan(0);
    expect(source).toMatch(/MAX_PRECACHE_FILES.*from ['"]\.\/scripts\/lib\/pwaBudget\.mjs['"]/);
    expect(budget).toMatch(/MAX_PRECACHE_FILES.*from ['"]\.\.\/lib\/pwaBudget\.mjs['"]/);
  });

  it('inlines the workbox runtime instead of importScripts-ing a sibling file', () => {
    // A separate `workbox-<hash>.js` is served no-store just like sw.js
    // (productionServer isServiceWorkerScript), so inlining costs nothing per
    // update check. It buys the install a failure mode fewer: a 502 on that one
    // request made importScripts throw and took the whole SW install down,
    // leaving the session with no offline shell.
    expect(source).toContain('inlineWorkboxRuntime: true');
  });

  it('loads service worker setup from main on demand', () => {
    const main = readFileSync(path.join(repoRoot, 'src/main.tsx'), 'utf8');
    expect(main).toContain("import('@/lib/runtime/installServiceWorker')");
    expect(main).toContain("import('virtual:pwa-register')");
    expect(main).toContain("import('@/store/persistence/sync/syncSession')");
    expect(main).toContain('installServiceWorker(pwaModule,');
    expect(main).toContain('for (const engine of allSyncs()) engine.flush()');
    expect(main).not.toContain('.then(({ registerSW }) =>');
  });

  it('applies waiting workers immediately on marketing routes', () => {
    const setup = readFileSync(
      path.join(repoRoot, 'src/lib/runtime/installServiceWorker.ts'),
      'utf8',
    );
    expect(setup).toContain("applyOrWait('update')");
    expect(setup).toContain('registration.update()');
  });

  it('reports a malformed registration module without destructuring it', () => {
    const setup = readFileSync(
      path.join(repoRoot, 'src/lib/runtime/installServiceWorker.ts'),
      'utf8',
    );
    expect(setup).toContain('resolveServiceWorkerRegister(pwaModule)');
    expect(setup).toContain("new Error('Service worker registration module is unavailable')");
    expect(setup).toContain("reportCrash(error, { where: 'service-worker-register' })");
    expect(setup).not.toContain('.then(({ registerSW }) =>');
  });

  it('only CacheFirsts content-hashed media, not unhashed public files', () => {
    const hashed = runtimeCache('linear-learn-media-v2');
    expect(hashed.handler).toBe('CacheFirst');
    expect(hashed.matches('/assets/hash-map-B1c2D3e4.webp')).toBe(true);
    expect(hashed.matches('/assets/apple-touch-icon.png')).toBe(false);
  });

  it('does not mistake a public file with a hash-shaped tail for build output', () => {
    // public/assets/logo-icon-256.webp is copied verbatim: `icon-256` is eight
    // characters of the hash alphabet, and CacheFirst kept a replaced logo for
    // 60 days. It belongs to the revalidated public-media cache instead.
    const hashed = runtimeCache('linear-learn-media-v2');
    const publicMedia = runtimeCache('linear-learn-public-media-v1');
    for (const url of [
      '/assets/logo-icon-256.webp',
      '/assets/favicon-192.png',
      '/assets/share-og-image.png',
    ]) {
      expect(hashed.matches(url), url).toBe(false);
      expect(publicMedia.matches(url), url).toBe(true);
    }
    for (const url of [
      '/assets/hash-map-B1c2D3e4.webp',
      '/assets/plate-0axy_g2k.png',
      '/assets/plate--uw1j9nd.avif',
      '/assets/inter-latin-wght-normal-Dx4kXJAl.woff2',
    ]) {
      expect(hashed.matches(url), url).toBe(true);
    }
    // The server decides `immutable` with the same test; one lookahead, two files.
    const server = readFileSync(
      path.join(repoRoot, 'scripts/production-server/staticServing.mjs'),
      'utf8',
    );
    const lookahead = /\(\?!\(\?:\[a-z\]\+.*?\)\*\\\.\)/;
    const inConfig = navSource.match(lookahead)?.[0];
    expect(inConfig).toBeTruthy();
    expect(server.match(lookahead)?.[0]).toBe(inConfig);
  });

  it('CacheFirsts catalog CDN objects under /catalog/', () => {
    expect(source).toContain("cacheName: 'linear-learn-catalog-assets-v1'");
    expect(source).toContain('catalogAssetsPattern');
    const upTo = source.indexOf("cacheName: 'linear-learn-catalog-assets-v1'");
    const block = source.slice(Math.max(0, upTo - 400), upTo);
    expect(block).toContain('urlPattern: catalogAssetsPattern');
    expect(source).toContain('/catalog/');
  });

  it('leaves catalog video to the network, which can answer byte ranges', () => {
    // CacheFirst has no range support: it answers a <video> Range request with
    // the whole file at 200, and Safari will not play that.
    const declaration = source.match(
      /const catalogAssetsPattern = new RegExp\(\s*`(.+)`,\s*\);/,
    )?.[1];
    expect(declaration).toBeTruthy();
    expect(declaration).toContain('(?:png|jpg|jpeg|svg|webp|avif)$');
    expect(declaration).not.toMatch(/mp4|webm|mov/);
    // No later runtime cache picks video up either.
    const caching = source.slice(source.indexOf('runtimeCaching: ['));
    for (const [, literal] of caching.matchAll(/urlPattern:\s*(\/.+\/),$/gm)) {
      const pattern = new RegExp(literal!.slice(1, -1));
      expect(pattern.test('/catalog/memory-rooms/arrays/two-sum.8e670bbc0d0d.mp4'), literal).toBe(
        false,
      );
    }
  });

  it('revalidates unhashed same-origin chrome so replaced logos reach visitors', () => {
    const publicMedia = runtimeCache('linear-learn-public-media-v1');
    expect(publicMedia.handler).toBe('StaleWhileRevalidate');
    expect(publicMedia.matches('/assets/apple-touch-icon.png')).toBe(true);
    // API images are access-checked per request, so the worker never keeps them.
    expect(publicMedia.matches('/api/admin/youtube/screens/two-sum.png')).toBe(false);
  });
});

describe('pwa precache roots', () => {
  it('precaches the marketing shell without downloading Learn for every visitor', () => {
    const root = readRegex(source, /(\/\^assets\\\/\(\?:.+?\)\[-\.\]\/)/);
    expect(root.test('assets/LandingPage-PDLjrqf7.js')).toBe(true);
    expect(root.test('assets/LandingPage-PDLjrqf7.css')).toBe(true);
    expect(root.test('assets/CatalogProvider-DhaQ6MUr.js')).toBe(false);
    expect(root.test('assets/PlansPage-BHEh0Cb8.js')).toBe(false);
    expect(root.test('assets/WorkspaceRoot-C1x2Y3z4.js')).toBe(false);
    expect(root.test('assets/codemirror-BHOuI5o5.js')).toBe(false);
  });

  it('precaches the marketing CSS declared by the injected preload table', () => {
    const harvest = readRegex(source, /matchAll\((\/".+?\.css\)"\/)g\)/, 'g');
    const routeTable =
      '{"/":{"js":["/assets/LandingPage-PDLjrqf7.js"],"css":["/assets/LandingPage-CqVLqIv2.css"]}}';
    expect([...routeTable.matchAll(harvest)].map((match) => match[1])).toEqual([
      'assets/LandingPage-CqVLqIv2.css',
    ]);
  });
});

describe('pwa offline smoke service-worker assertions', () => {
  // The worker must wait for the page's SKIP_WAITING message; an eager
  // top-level skipWaiting() races workbox-window's `waiting` event away.
  const deferred =
    'define(["./workbox-x"],function(s){"use strict";self.addEventListener("message",s=>{s.data&&"SKIP_WAITING"===s.data.type&&self.skipWaiting()}),s.clientsClaim()})';
  const eager = deferred.replace('"use strict";', '"use strict";self.skipWaiting(),');
  const inlined =
    'self.addEventListener("message",t=>{t.data&&"SKIP_WAITING"===t.data.type&&self.skipWaiting()}),self.addEventListener("activate",()=>self.clients.claim())';

  it('flags eager skipWaiting and requires the SKIP_WAITING handler', () => {
    const eagerCheck = readRegex(offlineSmoke, /const EAGER_SKIP_WAITING = (\/.+\/);/);
    const messageCheck = readRegex(offlineSmoke, /const SKIP_WAITING_MESSAGE = (\/.+\/);/);

    expect(eagerCheck.test(deferred)).toBe(false);
    expect(eagerCheck.test(inlined)).toBe(false);
    expect(eagerCheck.test(eager)).toBe(true);
    expect(messageCheck.test(deferred)).toBe(true);
    expect(messageCheck.test(inlined)).toBe(true);
    expect(messageCheck.test(eager.replace(/self\.addEventListener\("message".*?\}\),/, ''))).toBe(
      false,
    );
  });
});

describe('pwa offline smoke build-shape assertions', () => {
  // `inlineWorkboxRuntime` decides whether dist/sw.js keeps workbox's exported
  // names or bundles the runtime and minifies them away. The gate is meant to
  // pin behaviour, not one of the two spellings, so every regex it uses has to
  // match both — matching names alone is what made switching the option on turn
  // check:pwa-offline red while the worker itself was fine.
  const OFF =
    'define(["./workbox-x"],function(s){"use strict";' +
    'self.skipWaiting(),' +
    's.clientsClaim(),s.cleanupOutdatedCaches(),' +
    's.registerRoute(({request,url})=>request.mode==="navigate"&&!/^\\/(?:api|assets|downloads)/.test(url.pathname),' +
    'new s.NetworkOnly({plugins:[new s.PrecacheFallbackPlugin({fallbackURL:"/index.html"})]})),' +
    's.registerRoute(/x/,new s.NetworkFirst({cacheName:"linear-learn-lazy-assets-v2",networkTimeoutSeconds:12}))})';
  // Excerpted from a real inlined dist/sw.js.
  const ON =
    'self.skipWaiting(),self.addEventListener("activate",()=>self.clients.claim()),' +
    'self.addEventListener("activate",t=>{t.waitUntil((async(t,e="-precache-")=>{})(w()))}),' +
    'c(function({request:t,url:e}){return"navigate"===t.mode&&!/^\\/(?:api|assets|downloads)/.test(e.pathname)},' +
    'new class extends E{}({plugins:[new class{}({fallbackURL:"/index.html"})]})),' +
    'c(/x/,new class extends G{}({cacheName:"linear-learn-lazy-assets-v2",networkTimeoutSeconds:12}))';
  const ABSENT = 'define(["./workbox-x"],function(s){"use strict";s.precacheAndRoute([])})';

  const cases = [
    ['CLIENTS_CLAIM', /const CLIENTS_CLAIM =\s*(\/.+\/);/],
    ['CLEANUP_OUTDATED_CACHES', /const CLEANUP_OUTDATED_CACHES =\s*(\/.+\/);/],
    ['OFFLINE_NAVIGATION_FALLBACK', /const OFFLINE_NAVIGATION_FALLBACK =\s*(\/.+\/);/],
    ['SPA_NAVIGATION_MATCHER', /const SPA_NAVIGATION_MATCHER =\s*(\/.+\/);/],
    ['LAZY_NETWORK_FIRST', /const LAZY_NETWORK_FIRST =\s*(\/.+\/);/],
  ] as const;

  it.each(cases)('%s holds for both emitted shapes and still fails when absent', (_name, read) => {
    const check = readRegex(offlineSmoke, read);
    expect(check.test(OFF)).toBe(true);
    expect(check.test(ON)).toBe(true);
    expect(check.test(ABSENT)).toBe(false);
  });

  it('rejects the old cache-first navigation route', () => {
    const check = readRegex(offlineSmoke, /const CACHED_NAVIGATION_FALLBACK =\s*(\/.+\/);/);
    expect(check.test(OFF)).toBe(false);
    expect(check.test(ON)).toBe(false);
    expect(check.test('s.createHandlerBoundToURL("index.html")')).toBe(true);
  });
});

describe('pwa navigation recovery', () => {
  it('fetches online documents and keeps a precached offline shell', () => {
    expect(source).toContain('urlPattern: isPwaSpaNavigation');
    expect(source).toContain("handler: 'NetworkOnly'");
    expect(source).toContain("precacheFallback: { fallbackURL: '/index.html' }");
    expect(source).toContain('navigateFallback: null');
  });
  const denied = (pathAndSearch: string) =>
    !isPwaSpaNavigation({
      request: { mode: 'navigate' },
      url: new URL(pathAndSearch, 'https://linearbits.com'),
    });

  it('keeps the cached shell off API, hashed assets and the admin console', () => {
    expect(denied('/api/learning/progress')).toBe(true);
    expect(denied('/assets/LandingPage-PDLjrqf7.js')).toBe(true);
    expect(denied('/admin')).toBe(true);
    expect(denied('/admin?tab=config')).toBe(true);
    expect(denied('/admin/pages')).toBe(true);
  });

  it('keeps it off the health routes, which must never render the app', () => {
    // A `/healthz` that answers with the SPA shell reads as healthy from a
    // browser regardless of what the origin is doing.
    expect(denied('/healthz')).toBe(true);
    expect(denied('/readyz')).toBe(true);
  });

  it('keeps it off root files that are served rather than routed', () => {
    // None of these are precached — globPatterns covers neither .txt nor .xml —
    // so without the rule a controlled tab got the SPA shell for each.
    for (const file of [
      '/robots.txt',
      '/sitemap.xml',
      '/llms.txt',
      '/llms-full.txt',
      '/og-image.png',
      '/favicon.ico',
      '/brand-mark.svg',
      '/sw.js',
    ]) {
      expect(denied(file)).toBe(true);
    }
  });

  it('still serves the shell for every real SPA route', () => {
    for (const route of [
      '/',
      '/about',
      '/pricing',
      '/start',
      '/learn',
      '/learn/studio/two-sum-sorted',
      '/learn/map',
      '/pages/terms',
      '/interview?room=ABC123',
      '/credentials/verify/abc',
    ]) {
      expect(denied(route)).toBe(false);
    }
  });
});
