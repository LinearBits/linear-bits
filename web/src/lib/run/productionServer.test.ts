import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  RUNNER_POLICY,
  cacheControlFor,
  clientIp,
  codeRunnerEndpoint,
  contentSecurityPolicy,
  createCodeRunnerHandler,
  mintRunnerToken,
  createRateLimiter,
  isServeDirectoryListing,
  isServiceWorkerScript,
  isSpaShellCleanUrlPath,
  normalizeExecutionRequest,
  proxyStaticRequest,
  readLimitedResponse,
  runnerAllowedOrigins,
  shouldSpaFallback,
  spaFallbackStatus,
} from '../../../scripts/productionServer.mjs';
import {
  APP_PAGES,
  LEGACY_TOP_LEVEL_PATHS,
  MOVED_PATH_PREFIXES,
  NESTED_PAGE_FAMILIES,
  pagePath,
  type AppPage,
} from '@/lib/navigation/appRoute';

/** The same route allowlist productionServer.mjs loads at startup. */
function sitemapPaths(): string[] {
  const xml = readFileSync(new URL('../../../public/sitemap.xml', import.meta.url), 'utf8');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]!).pathname);
}

const servers: ReturnType<typeof createServer>[] = [];

async function listen(handler: ReturnType<typeof createCodeRunnerHandler>) {
  const server = createServer((request, response) => void handler(request, response));
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

async function listenPort(handler: (request: IncomingMessage, response: ServerResponse) => void) {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

afterEach(async () => {
  await Promise.all(
    servers
      .splice(0)
      .map((server) => new Promise<void>((resolve) => server.close(() => resolve()))),
  );
});

/**
 * The proxy is same-origin-only by default, so every legitimate request in
 * these tests carries the Origin the app would send.
 */
const RUNNER_HMAC = 'runner-hmac';

function sameOrigin(baseUrl: string) {
  return { 'Content-Type': 'application/json', Origin: baseUrl };
}

function runnerProxyEnv(extra: Record<string, string> = {}) {
  return {
    CODE_RUNNER_URL: 'https://runner.example/api/v2',
    CODE_RUNNER_AUTH_TOKEN: 'secret',
    RUNNER_SESSION_SECRET: RUNNER_HMAC,
    ...extra,
  };
}

function authorized(baseUrl: string, extra: Record<string, string> = {}) {
  return {
    ...sameOrigin(baseUrl),
    'X-Run-Token': mintRunnerToken(RUNNER_HMAC).token,
    ...extra,
  };
}

describe('shouldSpaFallback', () => {
  it('rewrites app routes but never hashed assets or static files', () => {
    expect(shouldSpaFallback('/')).toBe(true);
    expect(shouldSpaFallback('/learn/dojo')).toBe(true);
    expect(shouldSpaFallback('/learn/studio')).toBe(true);
    expect(shouldSpaFallback('/pricing')).toBe(true);
    expect(shouldSpaFallback('/assets/FeedbackHost-BU98GnZJ.js')).toBe(false);
    expect(shouldSpaFallback('/assets/LandingPage-PDLjrqf7.css')).toBe(false);
    expect(shouldSpaFallback('/sw.js')).toBe(false);
    expect(shouldSpaFallback('/manifest.webmanifest')).toBe(false);
    expect(shouldSpaFallback('/favicon.svg')).toBe(false);
  });

  it('never rewrites /api/* so a misconfigured API base fails visibly', () => {
    // Returning the SPA shell with 200 turned every API call into
    // fake-successful empty data instead of an error the client can see.
    expect(shouldSpaFallback('/api/learning/progress')).toBe(false);
    expect(shouldSpaFallback('/api')).toBe(false);
    expect(shouldSpaFallback('/__runner/judge/v1')).toBe(false);
    expect(shouldSpaFallback('/__runner/api/v2/execute')).toBe(false);
  });
});

describe('static response headers', () => {
  it('ships a CSP that pins the app origin and forbids framing', () => {
    const policy = contentSecurityPolicy({});
    expect(policy).toMatch(/frame-ancestors 'none'/);
    expect(policy).toMatch(/base-uri 'self'/);
    expect(policy).toMatch(/object-src 'none'/);
    // QuickJS WASM sandbox replaces AsyncFunction, so script-src requires only
    // 'wasm-unsafe-eval' and never permits 'unsafe-eval'.
    expect(policy).toMatch(/script-src [^;]*'wasm-unsafe-eval'/);
    expect(policy).not.toMatch(/'unsafe-eval'/);
    // index.html boots the theme and Google Tag Manager from inline scripts;
    // dropping 'unsafe-inline' would blank the page instead of hardening it.
    expect(policy).toMatch(/script-src [^;]*'unsafe-inline'/);
    // GTM is a cross-origin script whose host is a build-time value this image
    // never sees.
    expect(policy).toMatch(/script-src [^;]*https:/);
    // Fonts are self-hosted under /fonts; no Google Fonts origin is allowed.
    expect(policy).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    expect(policy).toMatch(/font-src [^;]*'self'/);
    // Local productionServer preview (:4455) dials the pad API / Hocuspocus over
    // plain http/ws — https:/wss: alone would block those and slow lesson loads.
    expect(policy).toMatch(/connect-src [^;]*http:\/\/127\.0\.0\.1:8070/);
    expect(policy).toMatch(/connect-src [^;]*ws:\/\/127\.0\.0\.1:8070/);
    expect(policy).toMatch(/connect-src [^;]*ws:\/\/127\.0\.0\.1:1234/);
    // The in-browser JS runner builds a Worker from a blob: URL.
    expect(policy).toMatch(/worker-src [^;]*blob:/);
  });

  it('lets a deploy narrow script-src/connect-src without rewriting the server', () => {
    const policy = contentSecurityPolicy({
      CSP_CONNECT_SRC: "'self' https://api.example",
      CSP_SCRIPT_SRC: "'self' https://cdn.example",
    });
    expect(policy).toMatch(/connect-src 'self' https:\/\/api\.example/);
    expect(policy).toMatch(/script-src 'self' https:\/\/cdn\.example/);
  });

  // Railway exposes service variables to the container, not only to the build,
  // so the origins the bundle was built against are usually readable here. A
  // `https:` wildcard in script-src permits any HTTPS host to serve script,
  // which is precisely what the directive exists to prevent.
  it('names the real origins instead of a wildcard when the VITE_* vars are present', () => {
    const policy = contentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_API_SERVER_URL: 'https://linearbits.com',
      VITE_HOCUSPOCUS_URL: 'wss://hocuspocus.up.railway.app',
    });

    const scriptSrc = /script-src ([^;]*)/.exec(policy)?.[1] ?? '';
    expect(scriptSrc).not.toMatch(/\bhttps:(?!\/\/)/);
    expect(scriptSrc).toContain('https://www.googletagmanager.com');
    expect(scriptSrc).not.toContain('animations.up.railway.app');
    expect(scriptSrc).toContain('https://js.stripe.com');

    const connectSrc = /connect-src ([^;]*)/.exec(policy)?.[1] ?? '';
    expect(connectSrc).not.toMatch(/\bhttps:(?!\/\/)/);
    expect(connectSrc).not.toMatch(/\bwss:(?!\/\/)/);
    expect(connectSrc).toContain('https://linearbits.com');
    expect(connectSrc).toContain('wss://hocuspocus.up.railway.app');
    expect(connectSrc).toContain('https://api.stripe.com');
    expect(connectSrc).toContain('https://checkout.stripe.com');
    // Loopback is a local-preview affordance and has no business in a deployed policy.
    expect(connectSrc).not.toContain('localhost');
    expect(connectSrc).not.toContain('127.0.0.1');
  });

  it('keeps the permissive fallback when the origins are unknown', () => {
    // Guessing wrong blanks the app, which is worse than a broad policy — so an
    // image with no VITE_* variables must not narrow itself into breakage.
    const policy = contentSecurityPolicy({ NODE_ENV: 'production' });
    expect(policy).toMatch(/script-src [^;]*https:/);
    expect(policy).toMatch(/connect-src [^;]*https:/);
  });
});

describe('cacheControlFor', () => {
  it('caches content-hashed bundles immutably', () => {
    expect(cacheControlFor('/assets/FeedbackHost-BU98GnZJ.js')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(cacheControlFor('/assets/LandingPage-PDLjrqf7.css')).toBe(
      'public, max-age=31536000, immutable',
    );
  });

  it('never immutably caches the shell or the service worker', () => {
    expect(cacheControlFor('/')).toBe('no-cache');
    expect(cacheControlFor('/index.html')).toBe('no-cache');
    expect(cacheControlFor('/sw.js')).toBe('no-store, no-cache, must-revalidate');
    expect(cacheControlFor('/registerSW.js')).toBe('no-store, no-cache, must-revalidate');
    expect(cacheControlFor('/workbox-73ae4fa0.js')).toBe('no-store, no-cache, must-revalidate');
    expect(cacheControlFor('/manifest.webmanifest')).toBe('no-cache');
  });

  it('identifies service-worker scripts for CDN bypass headers', () => {
    expect(isServiceWorkerScript('/sw.js')).toBe(true);
    expect(isServiceWorkerScript('/registerSW.js')).toBe(true);
    expect(isServiceWorkerScript('/workbox-73ae4fa0.js')).toBe(true);
    expect(isServiceWorkerScript('/assets/FeedbackHost-BU98GnZJ.js')).toBe(false);
    expect(isServiceWorkerScript('/manifest.webmanifest')).toBe(false);
  });

  it('keeps kebab-case public/ files out of the immutable bucket', () => {
    // These are copied verbatim from public/assets — their name never changes
    // when the bytes do, so a year-long immutable cache can never be evicted.
    for (const path of [
      '/assets/mobile-swipe-deck.svg',
      '/assets/bg-notice-dark.svg',
      '/assets/apple-touch-icon.png',
    ]) {
      expect(cacheControlFor(path)).not.toMatch(/immutable/);
    }
  });
});

describe('proxyStaticRequest SPA vs asset 404', () => {
  it('returns plain 404 for missing /assets/* and index.html for app routes', async () => {
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/index.html' || pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<html>shell</html>');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });

    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    const missingAsset = await fetch(`http://127.0.0.1:${proxyPort}/assets/FeedbackHost-gone.js`);
    expect(missingAsset.status).toBe(404);
    expect(missingAsset.headers.get('content-type')).toMatch(/text\/plain/);
    await expect(missingAsset.text()).resolves.toBe('Asset not found.');

    const spaRoute = await fetch(`http://127.0.0.1:${proxyPort}/learn/dojo`);
    expect(spaRoute.status).toBe(200);
    expect(spaRoute.headers.get('content-type')).toMatch(/text\/html/);
    await expect(spaRoute.text()).resolves.toBe('<html>shell</html>');
  });

  it('recovers a stale shell whose hashed boot module was removed', async () => {
    const staticPort = await listenPort((request, response) => {
      if (request.url === '/remoteEntry-Live1234.js') {
        response.writeHead(200, { 'Content-Type': 'text/javascript' });
        response.end('export const live = true;');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/html' });
      response.end('<html>missing</html>');
    });
    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    for (const path of ['/remoteEntry-DpaNUPEj.js', '/assets/index-AbCd1234.js']) {
      const recovered = await fetch(`http://127.0.0.1:${proxyPort}${path}`);
      expect(recovered.status).toBe(200);
      expect(recovered.headers.get('content-type')).toMatch(/text\/javascript/);
      expect(recovered.headers.get('cache-control')).toBe('no-store');
      expect(recovered.headers.get('cdn-cache-control')).toBe('no-store');
      const script = await recovered.text();
      expect(script).toContain('navigator.serviceWorker.getRegistration()');
      expect(script).toContain("name.startsWith('workbox-')");
      expect(script).toContain('location.reload()');
      expect(script).toContain('export function init()');
    }

    const head = await fetch(`http://127.0.0.1:${proxyPort}/remoteEntry-DpaNUPEj.js`, {
      method: 'HEAD',
    });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');

    const live = await fetch(`http://127.0.0.1:${proxyPort}/remoteEntry-Live1234.js`);
    expect(await live.text()).toBe('export const live = true;');
    const missingCss = await fetch(`http://127.0.0.1:${proxyPort}/assets/Page-AbCd1234.css`);
    expect(missingCss.status).toBe(404);
    expect(await missingCss.text()).toBe('Asset not found.');
  });

  it('keeps deep-link URLs when serve cleanUrls would redirect /index.html', async () => {
    // vercel `serve` cleanUrls: /index.html → 301 /index → 301 /. Fetching the
    // shell via /index.html used to forward Location and dump the browser on /.
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/index.html') {
        response.writeHead(301, { Location: '/index' });
        response.end();
        return;
      }
      if (pathname === '/index') {
        response.writeHead(301, { Location: '/' });
        response.end();
        return;
      }
      if (pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<html>shell</html>');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });

    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    const deep = await fetch(`http://127.0.0.1:${proxyPort}/learn/studio?item=two-sum-sorted`, {
      redirect: 'manual',
    });
    expect(deep.status).toBe(200);
    expect(deep.headers.get('location')).toBeNull();
    expect(deep.headers.get('content-type')).toMatch(/text\/html/);
    // fetch advertises gzip, so the buffered shell is recompressed to match;
    // content-length must describe the encoded body, and the text round-trips.
    expect(deep.headers.get('content-encoding')).toBe('gzip');
    expect(deep.headers.get('vary')).toBe('Accept-Encoding');
    await expect(deep.text()).resolves.toBe('<html>shell</html>');
  });

  it('serves /index.html as a non-redirected 200 for Workbox precache/navigateFallback', async () => {
    // Live bug: SW NavigationRoute → createHandlerBoundToURL("index.html") fetched
    // a 301 chain; respondWith then failed for navigate (redirect mode "manual").
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/index.html') {
        response.writeHead(301, { Location: '/index' });
        response.end();
        return;
      }
      if (pathname === '/index') {
        response.writeHead(301, { Location: '/' });
        response.end();
        return;
      }
      if (pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<html>shell</html>');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });

    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    for (const path of ['/index.html', '/index']) {
      const shell = await fetch(`http://127.0.0.1:${proxyPort}${path}`, {
        redirect: 'manual',
      });
      expect(shell.status, path).toBe(200);
      expect(shell.headers.get('location'), path).toBeNull();
      expect(shell.headers.get('content-type'), path).toMatch(/text\/html/);
      await expect(shell.text(), path).resolves.toBe('<html>shell</html>');
    }
  });

  it('answers 200 for every page the app can route to', () => {
    // Live bug (2026-08-26): /learn/memory-rooms existed in the router but not
    // in the server's hand-kept path list or the sitemap, so a cold load or a
    // shared deep link got the shell at HTTP 404. The server now reads the list
    // from public/spa-routes.json, generated from the route table; this walks
    // every page against the committed file.
    for (const page of APP_PAGES) {
      const path = pagePath(page);
      // Experiments Lab and the animation hub are unavailable in production.
      // The Articles hub is an app page now (served noindex, outside the sitemap).
      if (path === '/experiments' || path === '/learn/animation-hub') {
        expect(spaFallbackStatus(path)).toBe(404);
        continue;
      }
      expect(
        spaFallbackStatus(path),
        `${page} (${path}) answers 404 — run \`npm run build-seo-assets\` to refresh ` +
          'public/spa-routes.json (a stale web/dist/ copy shadows it: rebuild or remove dist)',
      ).toBe(200);
    }
  });

  it('answers 200 for the deep links of every nested page family', () => {
    // Same drift as the page list above, one level down: every family that
    // ships answers its deep links by prefix (`nestedFamilies` in
    // public/spa-routes.json), whatever else the ledger says about it.
    //
    // `structural` — nothing enumerates the child ids (per-invitee links,
    //   credential slugs, admin sub-routes), so only a prefix can answer them.
    // `sitemap` — the build also writes every known child into sitemap.xml;
    //   the prefix keeps a child published after the last build reachable.
    // `redirected` — the server answers the whole family with a 302 before any
    //   static handling (`sendLaunchDisabledEntryRedirect`), so its shell
    //   status is never consulted.
    // `unindexed` — admin-preview children cold-load but stay off the sitemap.
    // `dev-only` — stripped from production builds.
    const CHILD_POLICY: Partial<
      Record<AppPage, 'structural' | 'sitemap' | 'unindexed' | 'redirected' | 'dev-only'>
    > = {
      book: 'structural',
      manage: 'structural',
      verify: 'structural',
      admin: 'structural',
      jobs: 'structural',
      erp: 'structural',
      course: 'sitemap',
      'learn-memory': 'sitemap',
      articles: 'unindexed',
      tech: 'redirected',
      experiments: 'dev-only',
      help: 'structural',
      extension: 'structural',
      company: 'unindexed',
      dojo: 'sitemap',
      interviews: 'unindexed',
      games: 'structural',
      pro: 'unindexed',
    };

    for (const page of NESTED_PAGE_FAMILIES) {
      const policy = CHILD_POLICY[page];
      expect(
        policy,
        `nested family "${page}" has no child-status policy — decide whether its ` +
          'children belong in the sitemap',
      ).toBeDefined();
      const deepLink = `${pagePath(page)}/any-runtime-id`;
      expect(
        spaFallbackStatus(deepLink),
        `${page} deep link (${deepLink}) — run \`npm run build-seo-assets\` to refresh ` +
          'public/spa-routes.json',
      ).toBe(policy === 'dev-only' ? 404 : 200);
      if (policy === 'unindexed') {
        expect(sitemapPaths().filter((entry) => entry.startsWith(`${pagePath(page)}/`))).toEqual(
          [],
        );
        continue;
      }
      if (policy !== 'sitemap') continue;
      // The other half of the contract: the build writes these families'
      // children into sitemap.xml, which the server reads at startup. A
      // generator that stopped emitting them would drop every board and
      // chapter link from the index with nothing else failing.
      const children = sitemapPaths().filter((path) => path.startsWith(`${pagePath(page)}/`));
      expect(
        children.length,
        `${page} is sitemap-backed but sitemap.xml lists no children for it`,
      ).toBeGreaterThan(0);
      for (const path of children) expect(spaFallbackStatus(path), path).toBe(200);
    }
  });

  it('answers 200 for the paths only the client can redirect', () => {
    // These render nothing themselves — the app rewrites them after boot (the
    // ones the server can redirect are handled upstream by
    // sendLoginEntryRedirect / sendLaunchDisabledEntryRedirect). A 404 shell
    // means the redirect never runs for a crawler, an uptime check, or a cold
    // service-worker navigation.
    for (const path of ['/vim', '/games', '/puzzle', '/experiments/mind-map-atlas']) {
      expect(spaFallbackStatus(path), path).toBe(200);
    }
    // The route table's own aliases: a legacy path is one exact URL, a moved
    // sub-tree carries its trailing segments over.
    for (const path of LEGACY_TOP_LEVEL_PATHS) {
      expect(spaFallbackStatus(path), path).toBe(200);
      expect(spaFallbackStatus(`${path}/any-runtime-id`), path).toBe(404);
    }
    for (const from of Object.keys(MOVED_PATH_PREFIXES)) {
      expect(spaFallbackStatus(`/${from}`), from).toBe(200);
      expect(spaFallbackStatus(`/${from}/any-runtime-id`), from).toBe(200);
    }
  });

  it('treats shell cleanUrls paths as cacheable 200 statuses', () => {
    expect(isSpaShellCleanUrlPath('/index.html')).toBe(true);
    expect(isSpaShellCleanUrlPath('/index')).toBe(true);
    expect(isSpaShellCleanUrlPath('/learn/dojo')).toBe(false);
    expect(spaFallbackStatus('/index.html')).toBe(200);
    expect(spaFallbackStatus('/index')).toBe(200);
  });

  it('loads the shell via /index.html even when / is a serve directory listing', async () => {
    // Live bug (2026-08-09): serve.static.json set cleanUrls:false without a `/`
    // rewrite, so vercel serve returned a 200 "Files within dist/" page for `/`.
    // fetchSpaShell preferred that 200 and shipped the listing as the app.
    const listing =
      '<!DOCTYPE html><html><head><title>Files within dist/</title></head>' +
      '<body><h1>Index of dist/</h1></body></html>';
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(listing);
        return;
      }
      if (pathname === '/index.html') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<html>real-shell</html>');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });

    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    expect(isServeDirectoryListing(Buffer.from(listing))).toBe(true);

    for (const path of ['/', '/index.html', '/learn/studio']) {
      const page = await fetch(`http://127.0.0.1:${proxyPort}${path}`, {
        redirect: 'manual',
      });
      expect(page.status, path).toBe(200);
      expect(page.headers.get('location'), path).toBeNull();
      const expected =
        path === '/' ? '<html data-lcp-image-shell>real-shell</html>' : '<html>real-shell</html>';
      await expect(page.text(), path).resolves.toBe(expected);
    }
  });

  it('follows cleanUrls redirects from /index.html without exposing Location', async () => {
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/') {
        response.writeHead(404, { 'Content-Type': 'text/plain' });
        response.end('missing');
        return;
      }
      if (pathname === '/index.html') {
        response.writeHead(301, { Location: '/index' });
        response.end();
        return;
      }
      if (pathname === '/index') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<html>alt-shell</html>');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });

    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    const deep = await fetch(`http://127.0.0.1:${proxyPort}/learn/studio?item=two-sum`, {
      redirect: 'manual',
    });
    expect(deep.status).toBe(200);
    expect(deep.headers.get('location')).toBeNull();
    await expect(deep.text()).resolves.toBe('<html>alt-shell</html>');
  });

  it('answers HEAD deep links with shell headers and no body', async () => {
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<html>shell</html>');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });

    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    const head = await fetch(`http://127.0.0.1:${proxyPort}/learn/studio?item=two-sum`, {
      method: 'HEAD',
      redirect: 'manual',
    });
    expect(head.status).toBe(200);
    expect(head.headers.get('location')).toBeNull();
    expect(head.headers.get('content-type')).toMatch(/text\/html/);
    // HEAD carries the same negotiated-encoding headers a GET would, no body.
    expect(head.headers.get('content-encoding')).toBe('gzip');
    expect(Number(head.headers.get('content-length'))).toBeGreaterThan(0);
    await expect(head.text()).resolves.toBe('');
  });

  it('404s an unmatched /api path instead of serving the SPA shell', async () => {
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/index.html' || pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<html>shell</html>');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });
    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    const apiCall = await fetch(`http://127.0.0.1:${proxyPort}/api/learning/progress`);
    expect(apiCall.status).toBe(404);
    expect(apiCall.headers.get('content-type')).toMatch(/text\/plain/);
  });

  it('sends security and cache headers on the shell and on hashed assets', async () => {
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/index.html' || pathname === '/') {
        response.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0',
        });
        response.end('<html>shell</html>');
        return;
      }
      if (pathname === '/assets/LandingPage-PDLjrqf7.js') {
        response.writeHead(200, {
          'Content-Type': 'text/javascript',
          'Cache-Control': 'public, max-age=0',
        });
        response.end('export default 1;');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });
    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    // The SPA shell arrives through the fallback branch...
    const shell = await fetch(`http://127.0.0.1:${proxyPort}/learn/dojo`);
    expect(shell.headers.get('content-security-policy')).toMatch(/frame-ancestors 'none'/);
    expect(shell.headers.get('x-frame-options')).toBe('DENY');
    expect(shell.headers.get('x-content-type-options')).toBe('nosniff');
    expect(shell.headers.get('strict-transport-security')).toMatch(/max-age=/);
    expect(shell.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(shell.headers.get('cache-control')).toBe('no-cache');

    // ...and a hashed asset through the pass-through branch. Both must be covered.
    const asset = await fetch(`http://127.0.0.1:${proxyPort}/assets/LandingPage-PDLjrqf7.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('content-security-policy')).toMatch(/frame-ancestors 'none'/);
    expect(asset.headers.get('x-frame-options')).toBe('DENY');
    expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('forces no-store and CDN bypass headers on service-worker scripts', async () => {
    const staticPort = await listenPort((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/sw.js' || pathname === '/workbox-73ae4fa0.js') {
        response.writeHead(200, {
          'Content-Type': 'application/javascript',
          // Upstream `serve` default — must be overwritten by the proxy.
          'Cache-Control': 'max-age=14400',
        });
        response.end('/* sw */');
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('missing');
    });
    const proxyPort = await listenPort((request, response) => {
      proxyStaticRequest(request, response, staticPort);
    });

    for (const path of ['/sw.js', '/workbox-73ae4fa0.js']) {
      const response = await fetch(`http://127.0.0.1:${proxyPort}${path}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate');
      expect(response.headers.get('cdn-cache-control')).toBe('no-store');
      expect(response.headers.get('cloudflare-cdn-cache-control')).toBe('no-store');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    }
  });
});

describe('production code runner policy', () => {
  it('requires a configured HTTPS sandbox endpoint', () => {
    expect(() => codeRunnerEndpoint({})).toThrow(/CODE_RUNNER_URL/);
    expect(() => codeRunnerEndpoint({ CODE_RUNNER_URL: 'http://runner.example/api/v2' })).toThrow(
      /HTTPS/,
    );
    expect(() => codeRunnerEndpoint({ CODE_RUNNER_URL: 'https://runner.example/api/v2/' })).toThrow(
      /CODE_RUNNER_AUTH_TOKEN/,
    );
    expect(
      codeRunnerEndpoint({
        CODE_RUNNER_URL: 'https://runner.example/api/v2/',
        CODE_RUNNER_AUTH_TOKEN: 'secret',
      }).href,
    ).toBe('https://runner.example/api/v2/execute');
  });

  it('normalizes Go requests and forces execution limits', () => {
    const request = normalizeExecutionRequest({
      language: 'golang',
      version: 'hostile',
      files: [{ name: '../../bad.go', content: 'package main\nfunc main() {}' }],
      stdin: 'input',
      run_timeout: 999_999,
      run_memory_limit: -1,
    });

    expect(request).toMatchObject({
      language: 'go',
      // The runtime runtime-versions.env pins, never whatever "*" resolves to.
      version: '1.16.2',
      files: [{ name: 'main.go', content: 'package main\nfunc main() {}' }],
      stdin: 'input',
      args: [],
      compile_timeout: RUNNER_POLICY.compileTimeoutMs,
      compile_cpu_time: RUNNER_POLICY.compileTimeoutMs,
      run_timeout: RUNNER_POLICY.runTimeoutMs,
      run_cpu_time: RUNNER_POLICY.runTimeoutMs,
      compile_memory_limit: RUNNER_POLICY.compileMemoryBytes,
      run_memory_limit: RUNNER_POLICY.runMemoryBytes,
    });
  });

  it('normalizes Python and Java source names without trusting paths', () => {
    expect(
      normalizeExecutionRequest({
        language: 'python3',
        files: [{ name: '../../attempt.py', content: 'print(1)' }],
      }),
    ).toMatchObject({ language: 'python', files: [{ name: 'main.py', content: 'print(1)' }] });
    expect(
      normalizeExecutionRequest({
        language: 'java',
        files: [{ name: '../../bad.java', content: 'public class Solution {}' }],
      }),
    ).toMatchObject({
      language: 'java',
      files: [{ name: 'Solution.java', content: 'public class Solution {}' }],
    });
  });

  it('rejects unsupported languages and oversized code', () => {
    expect(() =>
      normalizeExecutionRequest({ language: 'ruby', files: [{ content: 'puts 1' }] }),
    ).toThrow(/Supported runner languages/);
    expect(() =>
      normalizeExecutionRequest({
        language: 'go',
        files: [{ content: 'x'.repeat(RUNNER_POLICY.codeBytes + 1) }],
      }),
    ).toThrow(/limit/);
  });

  it('caps the upstream response before buffering it', async () => {
    await expect(readLimitedResponse(new Response('x'.repeat(20)), 10)).rejects.toThrow(
      /output limit/,
    );
  });
});

describe('production code runner proxy', () => {
  it('fails clearly when the sandbox endpoint is missing', async () => {
    const baseUrl = await listen(createCodeRunnerHandler({ env: {} }));
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: sameOrigin(baseUrl),
      body: JSON.stringify({
        language: 'go',
        files: [{ content: 'package main\nfunc main() {}' }],
      }),
    });

    expect(response.status).toBe(503);
    await expect(response.text()).resolves.toMatch(/CODE_RUNNER_URL/);
  });

  it('forwards a bounded Python request and optional runner credential', async () => {
    const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) => {
      return new Response(JSON.stringify({ run: { stdout: 'ready\n', stderr: '', code: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: runnerProxyEnv(),
        fetchImpl,
      }),
    );
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: authorized(baseUrl),
      body: JSON.stringify({
        language: 'python',
        files: [{ content: 'print("ready")' }],
      }),
    });

    expect(response.status).toBe(200);
    const [, init] = fetchImpl.mock.calls[0] ?? [];
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer secret' });
    expect(JSON.parse(String(init?.body))).toMatchObject({
      language: 'python',
      run_timeout: RUNNER_POLICY.runTimeoutMs,
      run_memory_limit: RUNNER_POLICY.runMemoryBytes,
    });
  });

  it('cancels the upstream sandbox and releases capacity when the browser stops a run', async () => {
    let markStarted!: () => void;
    let markAborted!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const aborted = new Promise<void>((resolve) => {
      markAborted = resolve;
    });
    const abortError = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce((_url: URL | RequestInfo, init?: RequestInit) => {
        markStarted();
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              markAborted();
              reject(abortError);
            },
            { once: true },
          );
        });
      })
      .mockResolvedValue(new Response('{"run":{"stdout":"ok\\n","stderr":"","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: runnerProxyEnv({ CODE_RUNNER_MAX_CONCURRENT: '1' }),
        fetchImpl,
      }),
    );
    const controller = new AbortController();
    const first = fetch(baseUrl, {
      method: 'POST',
      headers: authorized(baseUrl),
      body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
      signal: controller.signal,
    });

    await started;
    controller.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await aborted;
    // Allow the handler's finally block to release the one configured slot.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const retry = await fetch(baseUrl, {
      method: 'POST',
      headers: authorized(baseUrl),
      body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
    });
    expect(retry.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('rate-limits a single client IP independent of the global concurrency cap', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: runnerProxyEnv({
          CODE_RUNNER_MAX_CONCURRENT: '32',
          CODE_RUNNER_RATE_LIMIT_MAX: '2',
          CODE_RUNNER_RATE_LIMIT_WINDOW_MS: '60000',
        }),
        fetchImpl,
      }),
    );
    const body = JSON.stringify({ language: 'go', files: [{ content: 'package main' }] });
    // A token is spent on first use, so each run needs its own — reusing one
    // object across all three would test the replay guard, not the rate limiter.
    const run = () => fetch(baseUrl, { method: 'POST', headers: authorized(baseUrl), body });

    expect((await run()).status).toBe(200);
    expect((await run()).status).toBe(200);
    const limited = await run();
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
    await expect(limited.text()).resolves.toMatch(/Too many run requests/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not spend the token on a run it then refuses', async () => {
    // The API charged a learn token to mint this. Burning it on a 429 would
    // take payment for a run this server declined to make, and the retry the
    // 429 asks for would have to be paid for all over again.
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    // A gate that is busy exactly once, so the refusal and the retry can be
    // driven deterministically against ONE server — the token has to survive
    // the first and work on the second.
    let busy = true;
    const concurrencyGate = {
      tryAcquire: () => {
        if (busy) {
          busy = false;
          return null;
        }
        return () => {};
      },
    };
    const baseUrl = await listen(
      createCodeRunnerHandler({ env: runnerProxyEnv({}), fetchImpl, concurrencyGate }),
    );
    const body = JSON.stringify({ language: 'go', files: [{ content: 'package main' }] });
    const headers = authorized(baseUrl);

    const refused = await fetch(baseUrl, { method: 'POST', headers, body });
    expect(refused.status).toBe(429);
    expect(fetchImpl).not.toHaveBeenCalled();

    // The very same token, unspent, now that the sandbox has room.
    const retried = await fetch(baseUrl, { method: 'POST', headers, body });
    expect(retried.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('hands the token back when the sandbox itself fails', async () => {
    // The token must be spent BEFORE the upstream call — two requests holding
    // one must not both reach the sandbox — which means an upstream 5xx burns
    // something the API already charged for. Releasing it is the only honest
    // answer when the failure was ours.
    let upstreamFails = true;
    const fetchImpl = vi.fn(async () => {
      if (upstreamFails) {
        upstreamFails = false;
        return new Response('boom', { status: 500 });
      }
      return new Response('{"run":{"stdout":"ok","code":0}}');
    });
    const baseUrl = await listen(createCodeRunnerHandler({ env: runnerProxyEnv({}), fetchImpl }));
    const body = JSON.stringify({ language: 'go', files: [{ content: 'package main' }] });
    const headers = authorized(baseUrl);

    expect((await fetch(baseUrl, { method: 'POST', headers, body })).status).toBe(500);
    // Same token, and it still works: the learner is not billed twice for our
    // sandbox having a bad minute.
    expect((await fetch(baseUrl, { method: 'POST', headers, body })).status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('hands the token back when the sandbox is unreachable', async () => {
    let unreachable = true;
    const fetchImpl = vi.fn(async () => {
      if (unreachable) {
        unreachable = false;
        throw new Error('ECONNREFUSED');
      }
      return new Response('{"run":{"stdout":"ok","code":0}}');
    });
    const baseUrl = await listen(createCodeRunnerHandler({ env: runnerProxyEnv({}), fetchImpl }));
    const body = JSON.stringify({ language: 'go', files: [{ content: 'package main' }] });
    const headers = authorized(baseUrl);

    expect((await fetch(baseUrl, { method: 'POST', headers, body })).status).toBe(502);
    expect((await fetch(baseUrl, { method: 'POST', headers, body })).status).toBe(200);
  });

  it('spends a run token once, so one purchase cannot buy a burst of runs', async () => {
    // The wallet charges per execution and the token carries a five-minute TTL.
    // Without single use, one token bought every run a learner could click
    // inside that window — which is the meter, gone.
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const baseUrl = await listen(createCodeRunnerHandler({ env: runnerProxyEnv({}), fetchImpl }));
    const body = JSON.stringify({ language: 'go', files: [{ content: 'package main' }] });
    const headers = authorized(baseUrl);

    expect((await fetch(baseUrl, { method: 'POST', headers, body })).status).toBe(200);
    const replayed = await fetch(baseUrl, { method: 'POST', headers, body });
    // 409, not 401: the signature is perfectly good, the token is simply spent.
    expect(replayed.status).toBe(409);
    await expect(replayed.text()).resolves.toMatch(/already used/i);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses cross-origin requests by default, not only on Railway', async () => {
    // The old default derived same-origin enforcement from RAILWAY_ENVIRONMENT /
    // NODE_ENV, so the identical image served an open proxy to a privileged
    // sandbox anywhere else. An empty env must still enforce it.
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: { CODE_RUNNER_URL: 'https://runner.example/api/v2' },
        fetchImpl,
      }),
    );
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
    });

    expect(response.status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('still allows an operator to opt out explicitly', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: runnerProxyEnv({ RUNNER_REQUIRE_SAME_ORIGIN: 'false' }),
        fetchImpl,
      }),
    );
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Run-Token': mintRunnerToken(RUNNER_HMAC).token,
      },
      body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
    });

    expect(response.status).toBe(200);
  });

  it('accepts the public app origin when Cloudflare rewrites Host to Railway', async () => {
    // Production: browser Origin is https://linearpad.linearbits.com but the
    // Node Host is often learning-hub-*.up.railway.app behind the CDN.
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"1\\n","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: runnerProxyEnv({ VITE_PUBLIC_APP_URL: 'https://linearpad.linearbits.com' }),
        fetchImpl,
      }),
    );
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://linearpad.linearbits.com',
        'Sec-Fetch-Site': 'same-origin',
        'X-Run-Token': mintRunnerToken(RUNNER_HMAC).token,
      },
      body: JSON.stringify({ language: 'python', files: [{ content: 'print(1)' }] }),
    });

    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('keeps Host matching additive when an allowlist is configured', async () => {
    // Old exclusive allowlist broke *.up.railway.app Origin==Host once
    // RUNNER_ALLOWED_ORIGINS listed only the custom domain.
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: runnerProxyEnv({ RUNNER_ALLOWED_ORIGINS: 'https://linearpad.linearbits.com' }),
        fetchImpl,
      }),
    );
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: authorized(baseUrl),
      body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
    });
    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('still refuses foreign origins when the public app URL is allowlisted', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: {
          CODE_RUNNER_URL: 'https://runner.example/api/v2',
          VITE_PUBLIC_APP_URL: 'https://linearpad.linearbits.com',
          RUNNER_ALLOWED_ORIGINS: 'https://linearpad.linearbits.com',
        },
        fetchImpl,
      }),
    );
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
        'Sec-Fetch-Site': 'same-origin',
      },
      body: JSON.stringify({ language: 'python', files: [{ content: 'print(1)' }] }),
    });
    expect(response.status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('requires a minted run token whenever the runner proxy is armed', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const env = runnerProxyEnv();
    const baseUrl = await listen(createCodeRunnerHandler({ env, fetchImpl }));
    const rejected = await fetch(baseUrl, {
      method: 'POST',
      headers: sameOrigin(baseUrl),
      body: JSON.stringify({ language: 'python', files: [{ content: 'print(1)' }] }),
    });
    expect(rejected.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();

    const accepted = await fetch(baseUrl, {
      method: 'POST',
      headers: authorized(baseUrl),
      body: JSON.stringify({ language: 'python', files: [{ content: 'print(1)' }] }),
    });
    expect(accepted.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('does not treat CODE_RUNNER_AUTH_TOKEN as the run-token HMAC', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"run":{"stdout":"","code":0}}'));
    const baseUrl = await listen(
      createCodeRunnerHandler({
        env: {
          CODE_RUNNER_URL: 'https://runner.example/api/v2',
          CODE_RUNNER_AUTH_TOKEN: 'piston-bearer',
        },
        fetchImpl,
      }),
    );
    const forged = mintRunnerToken('piston-bearer');
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { ...sameOrigin(baseUrl), 'X-Run-Token': forged.token },
      body: JSON.stringify({ language: 'python', files: [{ content: 'print(1)' }] }),
    });
    expect(response.status).toBe(503);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('runnerAllowedOrigins', () => {
  it('merges RUNNER_ALLOWED_ORIGINS with VITE_PUBLIC_APP_URL', () => {
    expect(
      [
        ...runnerAllowedOrigins({
          RUNNER_ALLOWED_ORIGINS: 'https://a.example, https://b.example/',
          VITE_PUBLIC_APP_URL: 'https://linearpad.linearbits.com',
        }),
      ].sort(),
    ).toEqual(['https://a.example', 'https://b.example', 'https://linearpad.linearbits.com']);
  });
});

describe('runner rate limiter', () => {
  it('ignores X-Forwarded-For entirely unless TRUST_PROXY_HEADERS is set', () => {
    // The header is attacker-controlled. Trusting it by default let one request
    // header pick a fresh rate-limit bucket per call on a privileged sandbox.
    const spoofed = {
      headers: { 'x-forwarded-for': '203.0.113.9' },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(clientIp(spoofed, {})).toBe('10.0.0.1');
  });

  it('takes the rightmost X-Forwarded-For hop when the proxy is trusted', () => {
    // Railway appends the connecting client as the last hop; everything to its
    // left was supplied by the caller and must never key the limiter.
    const chain = {
      headers: { 'x-forwarded-for': '198.51.100.7, 203.0.113.9' },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(clientIp(chain, { TRUST_PROXY_HEADERS: 'true' })).toBe('203.0.113.9');
  });

  it('prefers CF-Connecting-IP over the rightmost X-Forwarded-For hop', () => {
    // Production chains two appending proxies (a Cloudflare Worker fetch, then
    // Railway's own ingress), so the rightmost XFF hop is the Worker's own
    // egress address (198.51.100.7 below), not the real client.
    const chain = {
      headers: {
        'x-forwarded-for': '9.9.9.9, 198.51.100.7',
        'cf-connecting-ip': '203.0.113.55',
        'x-linearbits-edge-secret': 'edge-secret',
      },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(clientIp(chain, { TRUST_PROXY_HEADERS: 'true', EDGE_PROXY_SECRET: 'edge-secret' })).toBe(
      '203.0.113.55',
    );
  });

  it('rejects a spoofed CF-Connecting-IP on the public Railway origin', () => {
    const spoofed = {
      headers: {
        'x-forwarded-for': '9.9.9.9, 198.51.100.7',
        'cf-connecting-ip': '203.0.113.55',
        'x-linearbits-edge-secret': 'wrong-secret',
      },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(
      clientIp(spoofed, { TRUST_PROXY_HEADERS: 'true', EDGE_PROXY_SECRET: 'edge-secret' }),
    ).toBe('198.51.100.7');
  });

  it('falls back to the rightmost X-Forwarded-For hop when CF-Connecting-IP is absent or invalid', () => {
    const noCf = {
      headers: { 'x-forwarded-for': '198.51.100.7, 203.0.113.9' },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(clientIp(noCf, { TRUST_PROXY_HEADERS: 'true' })).toBe('203.0.113.9');

    const badCf = {
      headers: { 'x-forwarded-for': '198.51.100.7, 203.0.113.9', 'cf-connecting-ip': 'not-an-ip' },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(clientIp(badCf, { TRUST_PROXY_HEADERS: 'true' })).toBe('203.0.113.9');
  });

  it('ignores CF-Connecting-IP entirely unless TRUST_PROXY_HEADERS is set', () => {
    const spoofed = {
      headers: { 'cf-connecting-ip': '203.0.113.55' },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(clientIp(spoofed, {})).toBe('10.0.0.1');
  });

  it('skips non-IP hops and falls back to the socket address', () => {
    const junk = {
      headers: { 'x-forwarded-for': '203.0.113.9, not-an-ip' },
      socket: { remoteAddress: '10.0.0.1' },
    } as unknown as IncomingMessage;
    expect(clientIp(junk, { TRUST_PROXY_HEADERS: 'true' })).toBe('10.0.0.1');
    expect(
      clientIp(
        {
          headers: { 'x-forwarded-for': 'nope' },
          socket: { remoteAddress: '10.0.0.2' },
        } as unknown as IncomingMessage,
        { TRUST_PROXY_HEADERS: 'true' },
      ),
    ).toBe('10.0.0.2');
  });

  it('normalises IPv4-mapped IPv6 socket addresses to one bucket', () => {
    expect(
      clientIp(
        { headers: {}, socket: { remoteAddress: '::ffff:10.0.0.2' } } as unknown as IncomingMessage,
        {},
      ),
    ).toBe('10.0.0.2');
  });

  it('allows up to max requests per window, then blocks until it resets', () => {
    let now = 1_000;
    const realNow = Date.now;
    Date.now = () => now;
    try {
      const limit = createRateLimiter({ windowMs: 1_000, max: 2 });
      expect(limit('a').limited).toBe(false);
      expect(limit('a').limited).toBe(false);
      expect(limit('a').limited).toBe(true);
      // A different key has its own independent budget.
      expect(limit('b').limited).toBe(false);
      now += 1_001;
      expect(limit('a').limited).toBe(false);
    } finally {
      Date.now = realNow;
    }
  });

  it('evicts expired buckets so one IP per request cannot grow the map forever', () => {
    let now = 1_000;
    const realNow = Date.now;
    Date.now = () => now;
    try {
      const limit = createRateLimiter({ windowMs: 1_000, max: 5 });
      for (let i = 0; i < 500; i += 1) limit(`ip-${i}`);
      expect(limit.size).toBe(500);
      // Every one of those windows has closed; nothing will ever read them again.
      now += 5_000;
      limit('ip-fresh');
      expect(limit.size).toBe(1);
    } finally {
      Date.now = realNow;
    }
  });
});
