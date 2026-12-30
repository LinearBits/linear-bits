import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createServer, request as httpRequest } from 'node:http';
import { connect as netConnect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  createRunTokenConsumer,
  applySeoRouteShell,
  assertProductionDeploymentSource,
  cacheControlFor,
  isEmailArt,
  closePublicServer,
  createPublicServer,
  createShutdown,
  FAILURE_SHUTDOWN_GRACE_MS,
  HASHED_ASSET,
  isPadApiUpgradePath,
  PAD_API_UPSTREAM_IDLE_MS,
  PUBLIC_SERVER_TIMEOUTS,
  SHUTDOWN_GRACE_MS,
  injectOriginHints,
  originHints,
  canonicalRedirect,
  clientIpTrustWarnings,
  codeRunnerConfigStatus,
  codeRunnerEndpoint,
  contentSecurityPolicy,
  createCodeRunnerHandler,
  createPublicRequestHandler,
  isPadApiProxyPath,
  isCatalogProxyPath,
  catalogResponseNeedsSandbox,
  catalogUpstreamOrigin,
  createPadApiUpgradeAdmission,
  isServeDirectoryListing,
  padApiUpstreamPath,
  padApiUpstreamOrigin,
  padApiUpstreamRejection,
  loginEntryRedirect,
  mintRunnerToken,
  pathRedirect,
  negotiateShellEncoding,
  normalizeExecutionRequest,
  productionHealthState,
  productionDeploymentSourceAllowed,
  productionReleaseIdentity,
  productionReadinessState,
  proxyCatalogRequest,
  proxyPadApiRequest,
  proxyStaticRequest,
  spaFallbackStatus,
  spaRouteAllowlist,
  staticSecurityHeaders,
  staticServerArgs,
  verifyRunnerToken,
} from './productionServer.mjs';
import { isIndexingDisabled } from './production-server/staticServing.mjs';
import { shellVariantKey } from './production-server/spaShell.mjs';

const canonicalEnv = { VITE_PUBLIC_APP_URL: 'https://linearpad.linearbits.com' };

/** An upstream that sends the start of a body and then dies, as a restarting API does. */
function resettingUpstream() {
  return createServer((_request, response) => {
    response.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': '100000',
    });
    response.write('partial');
    setTimeout(() => response.socket?.destroy(), 25);
  });
}

/** The proxy must cut the client off too; a response left open reads as a timeout here. */
async function assertTruncatedNotHung(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(2_500) });
  assert.equal(response.status, 200);
  await assert.rejects(response.arrayBuffer(), (error) => {
    assert.notEqual(error.name, 'TimeoutError', 'the client response was left open');
    return true;
  });
}

function within(promise, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), 2_000);
    }),
  ]).finally(() => clearTimeout(timer));
}

describe('route-specific SEO shell', () => {
  const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const routes = JSON.parse(
    readFileSync(new URL('../public/seo-route-shells.json', import.meta.url), 'utf8'),
  );

  it('serves Memory House & Grammar hub content before hydration', () => {
    const html = applySeoRouteShell(shell, '/learn/memory/rooms', routes);
    const routeHtml = routes['/learn/memory/rooms'].html;
    assert.match(html, /<title>Memory House &amp; Scenes · LinearBits<\/title>/i);
    assert.match(html, /rel="canonical" href="https:\/\/linearbits\.com\/learn\/memory\/rooms"/);
    assert.match(html, /data-page-seo/);
    assert.match(html, /Two Sum II - Input Array Is Sorted/);
    assert.equal((routeHtml.match(/<img\b/g) ?? []).length, 1);

    const hubHtml = applySeoRouteShell(shell, '/learn/memory', routes);
    assert.match(hubHtml, /<title>Memory system · LinearBits<\/title>/i);
    assert.match(hubHtml, /keepers-and-first-signs/);
  });

  it('serves chapter-specific headings and visible picture prompts', () => {
    const html = applySeoRouteShell(shell, '/learn/memory/grammar/search-and-order', routes);
    assert.match(html, /<h1>Tell the searches apart<\/h1>/);
    assert.match(html, /Picture path/);
    assert.match(html, /LearningResource/);
    const inferenceHtml = applySeoRouteShell(
      shell,
      '/learn/memory/grammar/read-between-the-clues',
      routes,
    );
    assert.match(inferenceHtml, /<h1>Read between the clues<\/h1>/);
    assert.match(inferenceHtml, /Picture path/);
    assert.match(inferenceHtml, /LearningResource/);
    assert.match(inferenceHtml, /inference\/aged-wait-sheet\.webp/);
  });

  it('prioritizes the prerendered image on image-backed routes', () => {
    const withModulePreload = shell.replace(
      '<script type="module"',
      '<link rel="modulepreload" crossorigin href="/assets/react.js"><script type="module"',
    );
    for (const path of ['/learn/memory/rooms', '/learn/memory/grammar/search-and-order']) {
      const html = applySeoRouteShell(withModulePreload, path, routes);
      assert.match(html, /<html data-lcp-image-shell\b/, path);
      if (path.startsWith('/learn/memory/grammar/')) {
        assert.match(html, /<html[^>]*data-lcp-chapter-shell\b/, path);
      } else {
        assert.doesNotMatch(html, /<html[^>]*data-lcp-chapter-shell\b/, path);
      }
      assert.match(html, /<img[^>]*fetchpriority="high"/, path);
      assert.match(html, /<script type="module"[^>]*fetchpriority="low"/, path);
      assert.match(html, /<link rel="modulepreload"[^>]*fetchpriority="low"/, path);
    }
    const legalHtml = applySeoRouteShell(withModulePreload, '/pages/refunds', routes);
    assert.doesNotMatch(legalHtml, /data-lcp-image-shell/);
    assert.doesNotMatch(legalHtml, /<html[^>]*data-lcp-chapter-shell\b/);
    assert.doesNotMatch(legalHtml, /<script type="module"[^>]*fetchpriority=/);
    assert.doesNotMatch(legalHtml, /<link rel="modulepreload"[^>]*fetchpriority=/);
  });

  it('serves one responsive lead room inside a clickable gallery shell', () => {
    const gallery = applySeoRouteShell(shell, '/learn/memory/rooms', routes);
    assert.match(
      gallery,
      /<a href="\/learn\/memory\/rooms#p\/two-sum-sorted"><picture><source media="\(max-width: 540px\)" srcset="[^"]+\.w800\.avif" type="image\/avif" \/><img[^>]*srcset="[^"]+\.w800\.webp 800w,[^"]+"[^>]*fetchpriority="high"/,
    );
  });

  it('ships the exact acquisition shell set with self-canonicals and JSON-LD', () => {
    // Head-only entries (a title and noindex for private app routes) are not pages.
    const paths = Object.keys(routes).filter((path) => !routes[path].robots);
    const chapterPaths = paths.filter((path) => path.startsWith('/learn/memory/grammar/'));
    assert.equal(paths.length, 95);
    assert.equal(chapterPaths.length, 15);
    assert.ok(paths.includes('/mcp'));
    assert.ok(paths.includes('/enterprise'));
    assert.ok(paths.includes('/pro'));
    assert.ok(paths.includes('/learn/memory'));
    assert.ok(paths.includes('/learn/memory/rooms'));
    assert.ok(paths.includes('/learn/memory/worlds'));
    assert.ok(paths.includes('/learn/memory/worlds/algorithms-house'));
    assert.ok(paths.includes('/learn/memory/worlds/big-o-city'));
    assert.ok(paths.includes('/learn/memory/recall'));
    assert.ok(!paths.includes('/learn/memory/code-to-pattern'));
    assert.ok(paths.includes('/learn/dojo/duel'));
    assert.ok(paths.includes('/learn/dojo/quiz'));
    assert.ok(paths.includes('/learn/map/algorithms'));
    assert.ok(paths.includes('/learn/map/data-structures'));
    assert.ok(paths.includes('/learn/map/pointer-memory-class'));
    assert.ok(paths.every((path) => !path.startsWith('/learn/articles')));
    assert.ok(chapterPaths.includes('/learn/memory/grammar/read-between-the-clues'));
    for (const path of paths) {
      assert.equal(new URL(routes[path].canonical).pathname, path, path);
      assert.doesNotThrow(() => JSON.parse(routes[path].jsonLd), path);
      assert.ok(routes[path].html.includes('<h1>'), path);
    }
    const roomsShell = routes['/learn/memory/rooms'];
    assert.equal((roomsShell.html.match(/<img\b/g) ?? []).length, 1, '/learn/memory/rooms');
    assert.match(roomsShell.html, /<img[^>]*fetchpriority="high"/, '/learn/memory/rooms');
    const imgSrcSet = roomsShell.html.match(/<img[^>]*srcset="([^"]+)"/)?.[1] ?? '';
    assert.match(imgSrcSet, /\.w800\.webp 800w, .* 1376w$/, '/learn/memory/rooms');
    const mobileAvif = imgSrcSet.split(' ')[0].replace(/\.webp$/, '.avif');
    assert.ok(
      roomsShell.html.includes(
        `<source media="(max-width: 540px)" srcset="${mobileAvif}" type="image/avif" />`,
      ),
      '/learn/memory/rooms',
    );
    assert.ok(
      statSync(new URL(`../public${mobileAvif}`, import.meta.url)).size < 45_000,
      '/learn/memory/rooms',
    );
  });

  it('marks non-public app routes noindex before hydration', () => {
    const html = applySeoRouteShell(shell, '/learn/studio', routes);
    assert.match(html, /<meta name="robots" content="noindex,nofollow" \/>/);
    assert.doesNotMatch(html, /<link\s+rel="canonical"/i);
  });

  it('gives private app routes their own title instead of the landing page’s', () => {
    for (const [path, title] of [
      ['/start', 'Get started · LinearBits'],
      ['/learn/plans', 'Practice · LinearBits'],
      ['/interviews', 'Collaboration · LinearBits'],
    ]) {
      const html = applySeoRouteShell(shell, path, routes);
      assert.match(html, new RegExp(`<title>${title}</title>`), path);
      assert.match(html, /<meta name="robots" content="noindex,nofollow" \/>/, path);
      assert.doesNotMatch(html, /<link\s+rel="canonical"/i, path);
      // The body stays the boot shell the app renders over.
      assert.match(html, /<div id="root">/, path);
    }
  });

  it('serves the legal pages’ policy text and a route-table title before hydration', () => {
    const html = applySeoRouteShell(shell, '/pages/refunds', routes);
    assert.match(html, /<title>Refund and cancellation policy · LinearBits<\/title>/);
    assert.match(html, /rel="canonical" href="https:\/\/linearbits\.com\/pages\/refunds"/);
    const body = html.slice(html.indexOf('<div id="root">'));
    assert.doesNotMatch(body, /boot-route--platform/);
    assert.match(body, /<main class="boot-shell seo-prerender-shell"/);
    assert.match(body, /<h1>Refund and cancellation policy<\/h1>/);
    assert.ok(routes['/pages/refunds'].html.length > 2000);
    assert.ok(body.includes(routes['/pages/refunds'].html), 'refund policy body is in the HTML');
    assert.match(
      applySeoRouteShell(shell, '/pages/subprocessors', routes),
      /<h1>Sub-processors<\/h1>/,
    );
  });

  it('does not noindex sitemap routes that do not need a generated shell', () => {
    const html = applySeoRouteShell(shell, '/', routes);
    assert.equal(html, shell);
    // The home page's canonical ships in the raw HTML, not only after JS runs.
    assert.match(html, /<link rel="canonical" href="[^"]+\/" \/>/);
  });

  it('serves Learn’s landing at /home with its own head, hero and graph', () => {
    const html = applySeoRouteShell(shell, '/home', routes);
    assert.match(
      html,
      /<title>LinearBits Learn — Coding interview practice with Memory Rooms<\/title>/,
    );
    assert.match(html, /rel="canonical" href="https:\/\/linearbits\.com\/home"/);
    assert.match(html, /property="og:url" content="https:\/\/linearbits\.com\/home"/);
    assert.match(html, /<section class="boot-route boot-route--home">/);
    assert.match(html, /<a class="boot-route__cta" href="\/start#room">/);
    assert.match(html, /<img class="boot-room-preview"[^>]*fetchpriority="high"/);
    const body = html.slice(html.indexOf('<div id="root">'));
    assert.doesNotMatch(body, /boot-route--platform/);
    assert.match(body, /<main class="boot-shell seo-prerender-shell"/);
    const graph = JSON.parse(routes['/home'].jsonLd)['@graph'];
    const types = graph.map((node) => node['@type']);
    for (const type of ['WebPage', 'SoftwareApplication', 'FAQPage', 'ItemList']) {
      assert.ok(types.includes(type), type);
    }
  });

  it('inserts generated content literally, whatever `$` sequences it holds', () => {
    // A statement like re.match('^[a-z]+$') puts `$'` ("the rest of the document")
    // into the generated HTML; as a string replacement it swallowed the shell's
    // module <script> into <main>. `$&`, `$\``, `$$` and `$1` are live there too.
    const minimalShell = [
      '<!doctype html><html><head><title>t</title><link rel="canonical" href="x" /></head><body>',
      '<div id="root"><div class="boot"></div></div>',
      '    <noscript>enable js</noscript>',
      '<script type="module" src="/assets/index-AAAAAAAA.js"></script></body></html>',
    ].join('\n');
    const dollars = "$& $' $` $$ $1";
    const escaped = "$&amp; $' $` $$ $1";
    const route = {
      title: `Regex ${dollars}`,
      description: `Describes ${dollars}`,
      canonical: "https://linearbits.com/learn/problems/regex?q=$'",
      image: 'https://linearbits.com/og.webp',
      imageAlt: `Alt ${dollars}`,
      jsonLd: JSON.stringify({ '@type': 'LearningResource', name: dollars }),
      html: `<h1>Regex</h1><p>Use <code>re.match('^[a-z]+$')</code> then ${dollars}</p>`,
    };
    const html = applySeoRouteShell(minimalShell, '/learn/problems/regex', {
      '/learn/problems/regex': route,
    });

    assert.deepEqual(html.match(/<title>.*?<\/title>/gs), [`<title>Regex ${escaped}</title>`]);
    assert.ok(html.includes(`<meta name="description" content="Describes ${escaped}" />`));
    assert.ok(html.includes(`<meta property="og:image:alt" content="Alt ${escaped}" />`));
    assert.ok(
      html.includes(
        `<link rel="canonical" href="https://linearbits.com/learn/problems/regex?q=$'" />`,
      ),
    );
    assert.equal(
      html.match(/<script type="application\/ld\+json" data-page-seo>(.*?)<\/script>/s)?.[1],
      route.jsonLd,
    );
    assert.equal(
      html.slice(html.indexOf('<main'), html.indexOf('</main>') + '</main>'.length),
      `<main class="boot-shell seo-prerender-shell" aria-label="Regex ${escaped}">${route.html}</main>`,
    );
    // The document around the insertions is untouched and unrepeated.
    assert.equal(html.match(/<script type="module"/g)?.length, 1);
    assert.equal(html.match(/<noscript>/g)?.length, 1);
    assert.equal(html.match(/<\/head>/g)?.length, 1);
    assert.ok(html.endsWith('</script></body></html>'));
  });

  it('never stamps the root canonical onto a non-root route or when forceNoindex is set', () => {
    const missingNonRoot = applySeoRouteShell(shell, '/learn/map/missing-example', {
      ...routes,
    });
    assert.match(missingNonRoot, /<meta name="robots" content="noindex,nofollow" \/>/);
    assert.doesNotMatch(missingNonRoot, /<link\s+rel="canonical"/i);

    const forcedHome = applySeoRouteShell(shell, '/home', routes, { forceNoindex: true });
    assert.match(forcedHome, /<meta name="robots" content="noindex,nofollow" \/>/);
    assert.doesNotMatch(forcedHome, /<link\s+rel="canonical"/i);

    const forcedRoot = applySeoRouteShell(shell, '/', routes, { forceNoindex: true });
    assert.match(forcedRoot, /<meta name="robots" content="noindex,nofollow" \/>/);
    assert.doesNotMatch(forcedRoot, /<link\s+rel="canonical"/i);
  });

  it('keeps distinct shell cache keys for 404, 200 noindex, root, and forceNoindex routes', () => {
    assert.equal(shellVariantKey('/'), '\u0000verbatim');
    assert.equal(shellVariantKey('/', true), '\u0000noindex\u0000forceNoindex');
    assert.equal(shellVariantKey('/learn'), '\u0000noindex');
    assert.equal(shellVariantKey('/does-not-exist'), '\u0000notFound');
    assert.equal(shellVariantKey('/does-not-exist', true), '\u0000notFound\u0000forceNoindex');
    assert.notEqual(shellVariantKey('/learn'), shellVariantKey('/does-not-exist'));
    assert.notEqual(shellVariantKey('/'), shellVariantKey('/', true));
    assert.equal(shellVariantKey('/home'), '/home');
    assert.equal(shellVariantKey('/home', true), '/home\u0000forceNoindex');
  });

  it('never poisons 404 or 200 noindex titles across cached responses over HTTP', async () => {
    const landingTitle = 'LinearBits — Cache Test Landing';
    const html = [
      '<!doctype html><html><head>',
      `<title>${landingTitle}</title>`,
      '<link rel="canonical" href="https://linearbits.com/" />',
      '</head><body><div id="root"></div></body></html>',
    ].join('');
    const staticUpstream = createServer((request, response) => {
      if (request.url === '/index.html') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(html);
        return;
      }
      response.writeHead(404);
      response.end();
    });
    staticUpstream.listen(0, '127.0.0.1');
    await once(staticUpstream, 'listening');
    const staticPort = staticUpstream.address().port;
    const prodEnv = {
      RAILWAY_ENVIRONMENT_NAME: 'production',
      PUBLIC_CANONICAL_ORIGIN: 'https://linearbits.com',
    };
    const hub = createServer((request, response) => {
      proxyStaticRequest(request, response, staticPort, prodEnv);
    });
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    const base = `http://127.0.0.1:${hub.address().port}`;
    try {
      // Order 1: 200 noindex first, then 404.
      const learnRes = await fetch(`${base}/learn`);
      assert.equal(learnRes.status, 200);
      assert.match(await learnRes.text(), new RegExp(`<title>${landingTitle}</title>`));

      const missingRes = await fetch(`${base}/does-not-exist-cache-check-a`);
      assert.equal(missingRes.status, 404);
      assert.match(await missingRes.text(), /<title>Page not found · LinearBits<\/title>/);

      // Order 2: 404 first, then 200 noindex.
      const missingRes2 = await fetch(`${base}/does-not-exist-cache-check-b`);
      assert.equal(missingRes2.status, 404);
      assert.match(await missingRes2.text(), /<title>Page not found · LinearBits<\/title>/);

      const profileRes = await fetch(`${base}/profile`);
      assert.equal(profileRes.status, 200);
      assert.match(await profileRes.text(), new RegExp(`<title>${landingTitle}</title>`));
    } finally {
      hub.close();
      staticUpstream.close();
    }
  });
});

describe('non-canonical and non-production indexing guard', () => {
  it('disables indexing for non-production environments, dev origins, and preview hosts', () => {
    assert.equal(
      isIndexingDisabled(
        { headers: { host: 'linearbits.com' } },
        {
          RAILWAY_ENVIRONMENT_NAME: 'production',
          PUBLIC_CANONICAL_ORIGIN: 'https://linearbits.com',
        },
      ),
      false,
    );
    assert.equal(
      isIndexingDisabled(
        { headers: { host: 'linearbits.com' } },
        { RAILWAY_ENVIRONMENT_NAME: 'development' },
      ),
      true,
    );
    assert.equal(
      isIndexingDisabled(
        { headers: { host: 'learn-dev.linearbits.com' } },
        {
          RAILWAY_ENVIRONMENT_NAME: 'production',
          PUBLIC_CANONICAL_ORIGIN: 'https://learn-dev.linearbits.com',
        },
      ),
      true,
    );
    assert.equal(
      isIndexingDisabled(
        {
          headers: {
            host: 'app.railway.internal',
            'x-forwarded-host': 'linear-pad-learning-hub-development.up.railway.app',
          },
        },
        {
          RAILWAY_ENVIRONMENT_NAME: 'production',
          PUBLIC_CANONICAL_ORIGIN: 'https://linearbits.com',
          TRUST_PROXY_HEADERS: 'true',
        },
      ),
      true,
    );
  });

  it('serves X-Robots-Tag noindex, nofollow and strips canonical/sitemap on non-production hosts', async () => {
    const shell = [
      '<!doctype html><html><head>',
      '<title>LinearBits</title>',
      '<link rel="canonical" href="https://linearbits.com/" />',
      '</head><body><div id="root"></div></body></html>',
    ].join('');
    const staticUpstream = createServer((request, response) => {
      if (request.url === '/index.html') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(shell);
        return;
      }
      response.writeHead(404);
      response.end();
    });
    staticUpstream.listen(0, '127.0.0.1');
    await once(staticUpstream, 'listening');
    const staticPort = staticUpstream.address().port;
    const devEnv = {
      RAILWAY_ENVIRONMENT_NAME: 'development',
      PUBLIC_CANONICAL_ORIGIN: 'https://learn-dev.linearbits.com',
    };
    const hub = createServer((request, response) => {
      proxyStaticRequest(request, response, staticPort, devEnv);
    });
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    try {
      const origin = `http://127.0.0.1:${hub.address().port}`;
      const homeRes = await fetch(`${origin}/home`);
      assert.equal(homeRes.status, 200);
      assert.equal(homeRes.headers.get('x-robots-tag'), 'noindex, nofollow');
      const homeHtml = await homeRes.text();
      assert.match(homeHtml, /<meta name="robots" content="noindex,nofollow" \/>/);
      assert.doesNotMatch(homeHtml, /<link\s+rel="canonical"/i);

      const robotsRes = await fetch(`${origin}/robots.txt`);
      assert.equal(robotsRes.status, 200);
      assert.equal(robotsRes.headers.get('x-robots-tag'), 'noindex, nofollow');
      const robotsTxt = await robotsRes.text();
      assert.match(robotsTxt, /User-agent: \*/);
      assert.doesNotMatch(robotsTxt, /Sitemap:/i);
    } finally {
      hub.closeAllConnections();
      staticUpstream.closeAllConnections();
      hub.close();
      staticUpstream.close();
      await Promise.all([once(hub, 'close'), once(staticUpstream, 'close')]);
    }
  });
});

describe('production health state', () => {
  it('keeps liveness independent while readiness requires the trusted judge', () => {
    const readyJudge = { configured: true, status: 'ok', problemCount: 5 };
    const readyRunner = {
      configured: true,
      status: 'ok',
      hasAuthToken: true,
      hasSessionSecret: true,
    };
    assert.deepEqual(productionHealthState(true, readyJudge, 'release-1'), {
      ok: true,
      release: 'release-1',
      judge: readyJudge,
    });
    assert.equal(productionHealthState(false, readyJudge).ok, false);
    const readyPadApi = { configured: true };
    assert.equal(
      productionReadinessState(true, readyJudge, null, true, readyRunner, readyPadApi).ok,
      true,
    );
    // Shell up, judge and runner wired, but no API behind /api: not ready.
    const noPadApi = productionReadinessState(true, readyJudge, null, true, readyRunner, {
      configured: false,
    });
    assert.deepEqual(noPadApi.padApi, { configured: false });
    assert.equal(noPadApi.ok, false);
    assert.equal(
      productionReadinessState(true, readyJudge, null, true, readyRunner).ok,
      false,
      'an omitted pad API status is not a configured one',
    );
    assert.deepEqual(
      productionHealthState(true, {
        configured: false,
        status: 'key-config-invalid',
        problemCount: 5,
      }),
      {
        ok: true,
        release: null,
        judge: { configured: false, status: 'key-config-invalid', problemCount: 5 },
      },
    );
    assert.equal(
      productionReadinessState(
        true,
        {
          configured: false,
          status: 'key-config-invalid',
          problemCount: 5,
        },
        null,
        true,
        readyRunner,
        readyPadApi,
      ).ok,
      false,
    );
    assert.equal(
      productionReadinessState(
        true,
        readyJudge,
        null,
        true,
        {
          configured: false,
          status: 'missing-session-secret',
          hasAuthToken: true,
          hasSessionSecret: false,
        },
        readyPadApi,
      ).ok,
      false,
    );
  });

  it('prefers and caches the baked image identity over stale runtime variables', (context) => {
    const releaseDirectory = mkdtempSync(join(tmpdir(), 'linear-learn-release-'));
    const releaseIdentityFile = join(releaseDirectory, 'release-id');
    context.after(() => rmSync(releaseDirectory, { recursive: true, force: true }));
    writeFileSync(releaseIdentityFile, '2ca84e34aabbccdd\n');

    assert.equal(
      productionReleaseIdentity(
        {
          RAILWAY_GIT_COMMIT_SHA: '953e28e9aabbccdd',
          SHIP_BUILD_ID: '953e28e9aabbccdd',
          VITE_BUILD_ID: '953e28e9-dirty',
        },
        releaseIdentityFile,
      ),
      '2ca84e34aabbccdd',
    );
    writeFileSync(releaseIdentityFile, '953e28e9aabbccdd\n');
    assert.equal(productionReleaseIdentity({}, releaseIdentityFile), '2ca84e34aabbccdd');
  });

  it('falls back to validated runtime identities when the baked file is absent', () => {
    const missingReleaseIdentityFile = join(
      tmpdir(),
      `missing-linear-learn-release-${process.pid}-${Date.now()}`,
    );
    assert.equal(
      productionReleaseIdentity(
        {
          RAILWAY_GIT_COMMIT_SHA: '2ca84e34aabbccdd',
          SHIP_BUILD_ID: '953e28e9aabbccdd',
          VITE_BUILD_ID: '953e28e9-dirty',
        },
        missingReleaseIdentityFile,
      ),
      '2ca84e34aabbccdd',
    );
    assert.equal(
      productionReleaseIdentity(
        {
          SHIP_BUILD_ID: '2ca84e34aabbccdd',
          VITE_BUILD_ID: '953e28e9-dirty',
        },
        missingReleaseIdentityFile,
      ),
      '2ca84e34aabbccdd',
    );
    assert.equal(
      productionReleaseIdentity(
        {
          SHIP_BUILD_ID: 'service-variable',
          VITE_BUILD_ID: '953e28e9-dirty',
        },
        missingReleaseIdentityFile,
      ),
      '953e28e9-dirty',
    );
    assert.equal(productionReleaseIdentity({ VITE_BUILD_ID: '953e28e9-dirty' }), '953e28e9-dirty');
    assert.equal(productionReleaseIdentity({ VITE_BUILD_ID: 'service-variable' }), null);
  });

  it('rejects every Git-triggered production start and allows explicit CLI promotion', () => {
    const sourceDirectory = mkdtempSync(join(tmpdir(), 'linear-learn-source-'));
    const sourceFile = join(sourceDirectory, 'release-source');
    try {
      writeFileSync(sourceFile, 'git\n');
      assert.equal(
        productionDeploymentSourceAllowed({ RAILWAY_ENVIRONMENT_NAME: 'production' }, sourceFile),
        false,
      );
      writeFileSync(sourceFile, 'upload\n');
      assert.equal(
        productionDeploymentSourceAllowed({ RAILWAY_ENVIRONMENT_NAME: 'production' }, sourceFile),
        true,
      );
      assert.equal(
        productionDeploymentSourceAllowed(
          { RAILWAY_ENVIRONMENT_NAME: 'production', RAILWAY_GIT_BRANCH: 'development' },
          sourceFile,
        ),
        false,
      );
      writeFileSync(sourceFile, 'unknown\n');
      assert.equal(
        productionDeploymentSourceAllowed({ RAILWAY_ENVIRONMENT_NAME: 'production' }, sourceFile),
        false,
      );
    } finally {
      rmSync(sourceDirectory, { recursive: true, force: true });
    }
    for (const branch of ['development', 'main', 'refs/heads/release']) {
      const forbidden = {
        RAILWAY_ENVIRONMENT_NAME: 'production',
        RAILWAY_GIT_BRANCH: branch,
      };
      assert.equal(productionDeploymentSourceAllowed(forbidden), false);
      assert.throws(() => assertProductionDeploymentSource(forbidden), /Refusing to start/);
    }
    assert.equal(
      productionReadinessState(
        true,
        { configured: true, status: 'ok', problemCount: 5 },
        'sha',
        false,
        { configured: true, status: 'ok', hasAuthToken: true, hasSessionSecret: true },
      ).ok,
      false,
    );
    assert.equal(
      productionDeploymentSourceAllowed({
        RAILWAY_ENVIRONMENT_NAME: 'production',
        VITE_BUILD_ID: '2ca84e34',
      }),
      false,
    );
  });

  it('bakes the release identity and uses liveness for container restarts', () => {
    const dockerfile = readFileSync(new URL('../../Dockerfile', import.meta.url), 'utf8');
    assert.match(dockerfile, /ARG RAILWAY_GIT_COMMIT_SHA/);
    assert.match(
      dockerfile,
      /release_id="\$\{SHIP_BUILD_ID:-\$\{RAILWAY_GIT_COMMIT_SHA:-\$\{VITE_BUILD_ID:-\$BUILD_SHA\}\}\}"/,
    );
    assert.match(dockerfile, /printf '%s\\n' "\$release_id" > \/app\/web\/release-id/);
    assert.match(dockerfile, /printf 'upload\\n' > \/app\/web\/release-source/);
    assert.match(dockerfile, /VITE_BUILD_ID="\$release_id"/);
    const runtimeStage = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
    assert.match(
      runtimeStage,
      /COPY --from=learn-build --chown=root:root --chmod=0444 \/app\/web\/release-id \.\/release-id/,
    );
    assert.doesNotMatch(runtimeStage, /ENV (?:RAILWAY_GIT_COMMIT_SHA|SHIP_BUILD_ID|VITE_BUILD_ID)/);
    const healthcheck = dockerfile.match(/HEALTHCHECK[\s\S]*?\n\n/)?.[0] ?? '';
    assert.match(healthcheck, /\/healthz/);
  });

  it('executes the image identity selection and rejects a stale Railway Git commit', () => {
    const dockerfile = readFileSync(new URL('../../Dockerfile', import.meta.url), 'utf8');
    const selection = dockerfile
      .match(/RUN (release_id=[\s\S]*?) && printf '%s\\n' "\$release_id"/)?.[1]
      .replace(/\\\n/g, '');
    assert.ok(selection);
    const select = (env) =>
      spawnSync('sh', ['-ec', `${selection}; printf '%s' "$release_id"`], {
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH,
          SHIP_BUILD_ID: '',
          RAILWAY_GIT_COMMIT_SHA: '',
          VITE_BUILD_ID: '',
          BUILD_SHA: '',
          ...env,
        },
      });
    const full = '81282d6887a470c5e27126b7259d58245334aad9';
    for (const [ship, git] of [
      [full, full],
      [full.slice(0, 9), full],
      [full, full.slice(0, 9)],
    ]) {
      const result = select({ SHIP_BUILD_ID: ship, RAILWAY_GIT_COMMIT_SHA: git });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, ship);
    }
    const mismatch = select({
      SHIP_BUILD_ID: full,
      RAILWAY_GIT_COMMIT_SHA: '7fc453a13c9bd1ec038462e913adfbf1fa4ada3d',
    });
    assert.notEqual(mismatch.status, 0);
    assert.match(mismatch.stderr, /Release identity mismatch/);
    assert.equal(mismatch.stdout, '');
    assert.equal(select({ SHIP_BUILD_ID: full }).stdout, full);
  });

  it('names each runner endpoint problem with its own status and fix', () => {
    const status = (env) => codeRunnerConfigStatus(env);
    assert.equal(status({}).status, 'missing-url');
    assert.match(status({}).detail, /Set CODE_RUNNER_URL/);
    assert.equal(status({ CODE_RUNNER_URL: 'not a url' }).status, 'invalid-url');
    assert.equal(
      status({ CODE_RUNNER_URL: 'http://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 't' })
        .status,
      'insecure-url',
    );
    assert.equal(
      codeRunnerEndpoint({
        CODE_RUNNER_URL: 'https://runner.example/api/v2/execute/?x=1#y',
        CODE_RUNNER_AUTH_TOKEN: 't',
      }).href,
      'https://runner.example/api/v2/execute',
    );
  });

  it('requires runner authentication and a session secret before reporting configured', () => {
    assert.equal(
      codeRunnerConfigStatus({
        NODE_ENV: 'production',
        CODE_RUNNER_URL: 'http://127.0.0.1:2000/api/v2',
      }).status,
      'missing-auth-token',
    );
    assert.equal(
      codeRunnerConfigStatus({ CODE_RUNNER_URL: 'https://runner.example/api/v2' }).status,
      'missing-auth-token',
    );
    assert.equal(
      codeRunnerConfigStatus({ CODE_RUNNER_URL: 'http://127.0.0.1:2000/api/v2' }).configured,
      false,
    );
    assert.equal(
      codeRunnerConfigStatus({ CODE_RUNNER_URL: 'http://[::1]:2000/api/v2' }).status,
      'missing-session-secret',
    );
    assert.equal(
      codeRunnerConfigStatus({ CODE_RUNNER_URL: 'http://127.0.0.1:2000/api/v2' }).status,
      'missing-session-secret',
    );
    assert.equal(
      codeRunnerConfigStatus({
        NODE_ENV: 'production',
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'secret',
        RUNNER_SESSION_SECRET: 'session-secret',
      }).configured,
      true,
    );
    const provisioning = readFileSync(
      new URL('../../linear-services/piston/scripts/linode-deploy.sh', import.meta.url),
      'utf8',
    );
    const normalizedProvisioning = provisioning.replace(/\s+/g, ' ');
    assert.match(provisioning, /variables set RUNNER_SESSION_SECRET --stdin/);
    assert.match(provisioning, /--project linear-pad-learn/);
    assert.match(provisioning, /PISTON_RAILWAY_ENVIRONMENT:-production/);
    assert.match(
      normalizedProvisioning,
      /variables set RUNNER_SESSION_SECRET --stdin .*? --skip-deploys/,
    );
    assert.match(provisioning, /RUNNER_SESSION_SECRET=\$LOCAL_SESSION_SECRET/);
    assert.doesNotMatch(provisioning, /RUNNER_SESSION_SECRET=\$SESSION_SECRET/);
  });

  it('fails public readiness and runner status closed when the session secret is missing', async () => {
    const shellServer = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    shellServer.listen(0, '127.0.0.1');
    await once(shellServer, 'listening');
    const shellAddress = shellServer.address();
    assert.ok(shellAddress && typeof shellAddress === 'object');

    const env = {
      NODE_ENV: 'production',
      RAILWAY_ENVIRONMENT_NAME: 'production',
      RAILWAY_GIT_COMMIT_SHA: 'abc12345',
      CODE_RUNNER_URL: 'https://runner.example/api/v2',
      CODE_RUNNER_AUTH_TOKEN: 'secret',
    };
    const trustedJudge = Object.assign(() => {}, {
      configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 5 }),
    });
    const appServer = createServer(
      createPublicRequestHandler({
        env,
        staticPort: shellAddress.port,
        codeRunner: () => {},
        trustedJudge,
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    const appAddress = appServer.address();
    assert.ok(appAddress && typeof appAddress === 'object');
    const origin = `http://127.0.0.1:${appAddress.port}`;

    try {
      const [statusResponse, readinessResponse] = await Promise.all([
        fetch(`${origin}/__runner/status`),
        fetch(`${origin}/readyz`),
      ]);
      assert.equal(statusResponse.status, 503);
      assert.equal(statusResponse.headers.get('x-runner-status'), 'missing-session-secret');
      for (const probe of [statusResponse, readinessResponse]) {
        assert.ok(probe.headers.get('content-security-policy'), 'status JSON carries the CSP');
        assert.equal(probe.headers.get('x-frame-options'), 'DENY');
        assert.equal(probe.headers.get('x-content-type-options'), 'nosniff');
      }
      assert.deepEqual(await statusResponse.json(), {
        configured: false,
        status: 'missing-session-secret',
        hasAuthToken: true,
        hasSessionSecret: false,
        detail: 'RUNNER_SESSION_SECRET is required when the code runner proxy is armed.',
      });
      assert.equal(readinessResponse.status, 503);
      assert.deepEqual((await readinessResponse.json()).runner, {
        configured: false,
        status: 'missing-session-secret',
        hasAuthToken: true,
        hasSessionSecret: false,
      });
    } finally {
      appServer.close();
      shellServer.close();
      await Promise.all([once(appServer, 'close'), once(shellServer, 'close')]);
    }
  });

  it('reports the sandbox runtimes probe in readiness without gating it', async (t) => {
    const shell = createServer((_req, res) => res.end('<div id="root"></div>'));
    shell.listen(0, '127.0.0.1');
    await once(shell, 'listening');
    t.after(() => shell.close());
    let probes = 0;
    const app = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          CODE_RUNNER_URL: 'https://runner.example/api/v2',
          CODE_RUNNER_AUTH_TOKEN: 'secret',
          RUNNER_SESSION_SECRET: 's'.repeat(32),
        },
        staticPort: shell.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 5 }),
        }),
        probeSandbox: async (env) => {
          probes += 1;
          assert.equal(env.CODE_RUNNER_AUTH_TOKEN, 'secret');
          return { reachable: true, status: 'runtime-missing', missing: ['java@15.0.2'] };
        },
      }),
    );
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    t.after(() => app.close());
    const origin = `http://127.0.0.1:${app.address().port}`;
    const first = await (await fetch(`${origin}/readyz`)).json();
    const second = await (await fetch(`${origin}/readyz`)).json();
    assert.deepEqual(first.runner.sandbox, {
      reachable: true,
      status: 'runtime-missing',
      missing: ['java@15.0.2'],
    });
    assert.deepEqual(second.runner.sandbox, first.runner.sandbox);
    assert.equal(probes, 1, 'the probe result is cached between readiness polls');
  });

  it('serves a ready hub with the remote runner explicitly disabled', async (t) => {
    const shell = createServer((_req, res) => res.end('<div id="root"></div>'));
    shell.listen(0, '127.0.0.1');
    await once(shell, 'listening');
    t.after(() => shell.close());
    const app = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          CODE_RUNNER_DISABLED: 'true',
          PAD_API_UPSTREAM: 'http://127.0.0.1:8070',
        },
        staticPort: shell.address().port,
        codeRunner: () => assert.fail('disabled remote execution was called'),
        runnerToken: () => assert.fail('disabled token mint was called'),
        trustedJudge: () => assert.fail('disabled judge was called'),
      }),
    );
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    t.after(() => app.close());
    const origin = `http://127.0.0.1:${app.address().port}`;
    const ready = await fetch(`${origin}/readyz`);
    assert.equal(ready.status, 200);
    const state = await ready.json();
    assert.equal(state.runner.status, 'disabled');
    assert.equal(state.judge.status, 'disabled');
    const status = await fetch(`${origin}/__runner/status`);
    assert.equal(status.headers.get('x-runner-status'), 'disabled');
    assert.equal(status.status, 503);
    await status.text();
    for (const path of ['/__runner/api/v2/execute', '/__runner/token', '/__runner/judge/v1']) {
      const response = await fetch(`${origin}${path}`, { method: 'POST' });
      assert.equal(response.status, 503, path);
      await response.text();
    }
  });
});

describe('runner request validation', () => {
  const run = (language) => normalizeExecutionRequest({ language, files: [{ content: 'x' }] });

  it('maps the listed language names and aliases to the runner language', () => {
    assert.equal(run('go').language, 'go');
    assert.equal(run(' Golang ').language, 'go');
    assert.equal(run('PY').language, 'python');
    assert.equal(run('python3').language, 'python');
    assert.equal(run('java').language, 'java');
    assert.equal(run('TS').language, 'typescript');
  });

  it('refuses names that only exist on Object.prototype before a paid token is spent', () => {
    // `LANGUAGE_ALIASES['constructor']` is the inherited Object function, which a plain
    // truthiness check accepted; JSON.stringify then dropped `language` and Piston's 400
    // consumed the learner's single-use run token.
    for (const language of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
      assert.throws(() => run(language), /Supported runner languages/, language);
    }
    for (const language of ['rust', '', 42, null]) {
      assert.throws(() => run(language), /Supported runner languages/, String(language));
    }
  });

  it('leaves the run token unspent when the language is refused', async () => {
    const spent = [];
    const sandboxBodies = [];
    const handler = createCodeRunnerHandler({
      env: {
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'runner-token',
        RUNNER_SESSION_SECRET: 'session-secret',
        RUNNER_REQUIRE_SAME_ORIGIN: 'false',
      },
      fetchImpl: async (_url, init) => {
        sandboxBodies.push(init.body);
        return Response.json({ run: { stdout: 'ok', code: 0 } });
      },
      consumeRunToken: (nonce) => {
        spent.push(nonce);
        return true;
      },
    });
    const server = createServer((request, response) => void handler(request, response));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { token } = mintRunnerToken('session-secret');
    const send = (language) =>
      fetch(`http://127.0.0.1:${server.address().port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Run-Token': token },
        body: JSON.stringify({ language, files: [{ content: 'x' }] }),
      });
    try {
      const refused = await send('constructor');
      assert.equal(refused.status, 400);
      assert.deepEqual(spent, []);
      assert.deepEqual(sandboxBodies, []);

      const run = await send('go');
      assert.equal(run.status, 200);
      assert.equal(spent.length, 1);
    } finally {
      server.close();
      await once(server, 'close');
    }
  });
});

describe('privileged runner image pin', () => {
  it('keeps every Piston runtime path on the canonical immutable digest', () => {
    const pin = readFileSync(
      new URL('../../linear-services/piston/upstream-image.txt', import.meta.url),
      'utf8',
    ).trim();
    assert.match(pin, /^ghcr\.io\/engineer-man\/piston@sha256:[a-f0-9]{64}$/);

    const dockerfile = readFileSync(
      new URL('../../linear-services/piston/Dockerfile', import.meta.url),
      'utf8',
    );
    const compose = readFileSync(new URL('../../docker-compose.yml', import.meta.url), 'utf8');
    const deploy = readFileSync(
      new URL('../../linear-services/piston/scripts/linode-deploy.sh', import.meta.url),
      'utf8',
    );
    assert.ok(dockerfile.split('\n').includes(`FROM ${pin}`));
    assert.ok(compose.includes(`image: ${pin}`));
    assert.match(deploy, /PISTON_IMAGE_FILE="\$ROOT\/upstream-image\.txt"/);
    for (const source of [dockerfile, compose, deploy]) {
      assert.doesNotMatch(source, /ghcr\.io\/engineer-man\/piston(?::latest)?(?:\s|["'])/);
    }
  });

  it('publishes the local Piston runner on loopback unless told otherwise', () => {
    const compose = readFileSync(new URL('../../docker-compose.yml', import.meta.url), 'utf8');
    const piston = compose.slice(compose.indexOf('\n  piston:'));
    assert.match(piston, /^\s+privileged: true$/m);
    const published = [...piston.matchAll(/^\s+- '([^']*:2000)'$/gm)].map((match) => match[1]);
    assert.deepEqual(published, ['${PISTON_BIND:-127.0.0.1}:${PISTON_PORT:-2000}:2000']);
  });
});

describe('canonical redirects', () => {
  it('redirects public HTTP to the same HTTPS path and query', () => {
    assert.deepEqual(
      canonicalRedirect(
        {
          url: '/learn/studio?item=two-sum',
          headers: { host: 'linearpad.linearbits.com', 'x-forwarded-proto': 'http' },
        },
        canonicalEnv,
      ),
      {
        status: 308,
        location: 'https://linearpad.linearbits.com/learn/studio?item=two-sum',
      },
    );
  });

  it('uses Cloudflare visitor scheme only when authenticated by EDGE_PROXY_SECRET', () => {
    const edgeEnv = { ...canonicalEnv, EDGE_PROXY_SECRET: 'edge-secret' };
    assert.equal(
      canonicalRedirect(
        {
          url: '/learn/dashboard',
          headers: {
            host: 'linearpad.linearbits.com',
            'x-forwarded-proto': 'https',
            'cf-visitor': '{"scheme":"http"}',
          },
        },
        canonicalEnv,
      ),
      null,
    );
    assert.deepEqual(
      canonicalRedirect(
        {
          url: '/learn/dashboard',
          headers: {
            host: 'linearpad.linearbits.com',
            'x-forwarded-proto': 'https',
            'cf-visitor': '{"scheme":"http"}',
            'x-linearbits-edge-secret': 'edge-secret',
          },
        },
        edgeEnv,
      ),
      {
        status: 308,
        location: 'https://linearpad.linearbits.com/learn/dashboard',
      },
    );
  });

  it('uses Cloudflare visitor scheme when the origin host is rewritten', () => {
    const edgeEnv = { ...canonicalEnv, EDGE_PROXY_SECRET: 'edge-secret' };
    assert.deepEqual(
      canonicalRedirect(
        {
          url: '/learn/dashboard?source=edge',
          headers: {
            host: 'learning-hub-production-3554.up.railway.app',
            'x-forwarded-proto': 'https',
            'cf-visitor': '{"scheme":"http"}',
            'x-linearbits-edge-secret': 'edge-secret',
          },
        },
        edgeEnv,
      ),
      {
        status: 308,
        location: 'https://linearpad.linearbits.com/learn/dashboard?source=edge',
      },
    );
  });

  it('redirects the www alias without trusting it as the destination', () => {
    assert.deepEqual(
      canonicalRedirect(
        {
          url: '/pricing?from=www',
          headers: { host: 'www.linearpad.linearbits.com', 'x-forwarded-proto': 'https' },
        },
        canonicalEnv,
      ),
      {
        status: 308,
        location: 'https://linearpad.linearbits.com/pricing?from=www',
      },
    );
  });

  it('does not redirect a Railway host that may represent a canonical visitor', () => {
    assert.equal(
      canonicalRedirect(
        {
          url: '/learn/library?tab=all',
          headers: {
            host: 'learning-hub-production-3554.up.railway.app',
            'x-forwarded-proto': 'https',
          },
        },
        canonicalEnv,
      ),
      null,
    );
    assert.equal(
      canonicalRedirect(
        {
          url: '/learn/library?tab=all',
          headers: {
            host: 'learning-hub-production-3554.up.railway.app',
            'x-forwarded-proto': 'https',
            'cf-visitor': '{"scheme":"https"}',
          },
        },
        canonicalEnv,
      ),
      null,
    );
    // Railway's own health check dials the public alias too, with no scheme
    // header; a redirect there would fail every deploy.
    for (const probe of ['/healthz', '/readyz', '/readyz?deep=1']) {
      assert.equal(
        canonicalRedirect(
          { url: probe, headers: { host: 'learning-hub-production-3554.up.railway.app' } },
          canonicalEnv,
        ),
        null,
        probe,
      );
    }
    for (const host of [
      'linear-pad-learning-hub.railway.internal',
      '127.0.0.1:4455',
      'localhost',
    ]) {
      assert.equal(
        canonicalRedirect({ url: '/learn/library', headers: { host } }, canonicalEnv),
        null,
        host,
      );
    }
    assert.equal(
      canonicalRedirect(
        { url: '/learn/library', headers: { host: 'learning-hub-production-3554.up.railway.app' } },
        {},
      ),
      null,
      'no canonical origin configured, nothing to redirect to',
    );
  });

  it('does not redirect canonical HTTPS or Railway health-check hosts', () => {
    assert.equal(
      canonicalRedirect(
        {
          url: '/',
          headers: { host: 'linearpad.linearbits.com', 'x-forwarded-proto': 'https' },
        },
        canonicalEnv,
      ),
      null,
    );
    assert.equal(
      canonicalRedirect(
        {
          url: '/',
          headers: { host: 'linear-pad-learning-hub.railway.internal' },
        },
        canonicalEnv,
      ),
      null,
    );
  });
});

describe('login deep-link redirect', () => {
  it('redirects GET and HEAD /login to the auth modal URL without losing query state', () => {
    assert.equal(
      loginEntryRedirect({ method: 'GET', url: '/login?next=%2Flearn' }),
      '/?next=%2Flearn&auth=login',
    );
    assert.equal(loginEntryRedirect({ method: 'HEAD', url: '/login/' }), '/?auth=login');
  });

  it('does not redirect look-alike paths or non-navigation methods', () => {
    assert.equal(loginEntryRedirect({ method: 'GET', url: '/login-help' }), null);
    assert.equal(loginEntryRedirect({ method: 'POST', url: '/login' }), null);
  });
});

/**
 * A problem whose item id reads badly is published under a clean slug
 * (src/content/publicProblemSlugs.ts); its old id URL answers 301, so a bookmark
 * or an indexed link carries over. Learner records keep the id.
 */
describe('moved problem URLs', () => {
  const redirects = JSON.parse(
    readFileSync(new URL('../public/seo-redirects.json', import.meta.url), 'utf8'),
  );
  const shells = JSON.parse(
    readFileSync(new URL('../public/seo-route-shells.json', import.meta.url), 'utf8'),
  );
  const OLD = '/learn/problems/imp-79-partition-array-into-two-arrays-to-minimize-sum-';
  const NEW =
    '/learn/studio?item=imp-79-partition-array-into-two-arrays-to-minimize-sum-&focus=problem';

  it('moves each old id or consolidated legacy URL onto a served page', () => {
    assert.equal(redirects[OLD], NEW);
    assert.ok(Object.keys(redirects).length > 0);
    for (const [from, to] of Object.entries(redirects)) {
      assert.equal(shells[from], undefined, `${from} still has its own shell`);
      const targetUrl = new URL(to, 'https://linearbits.com');
      const targetShell = shells[targetUrl.pathname];
      if (targetShell?.canonical) {
        assert.equal(new URL(targetShell.canonical).pathname, targetUrl.pathname, to);
      } else {
        assert.ok(
          targetUrl.pathname === '/learn/studio' ||
            targetUrl.pathname === '/learn/plans' ||
            targetUrl.pathname.startsWith('/learn/dojo/') ||
            targetUrl.pathname.startsWith('/learn/memory'),
          to,
        );
      }
      assert.equal(to.endsWith('-'), false, to);
    }
  });

  it('redirects GET and HEAD with the query, and nothing else', () => {
    const redirectMap = new Map(Object.entries(redirects));
    assert.equal(pathRedirect({ method: 'GET', url: OLD }, redirectMap), NEW);
    assert.equal(
      pathRedirect({ method: 'HEAD', url: `${OLD}/?ref=x` }, redirectMap),
      `${NEW}&ref=x`,
    );
    assert.equal(pathRedirect({ method: 'POST', url: OLD }, redirectMap), null);
    assert.equal(pathRedirect({ method: 'GET', url: NEW }, redirectMap), null);
    assert.equal(
      pathRedirect({ method: 'GET', url: '/learn/problems/two-sum-sorted' }, redirectMap),
      '/learn/memory/rooms#p/two-sum-sorted',
    );
    assert.equal(
      pathRedirect(
        { method: 'GET', url: '/learn/problems/prep-strings-is-palindrome' },
        redirectMap,
      ),
      '/learn/memory/rooms#p/valid-palindrome-core',
    );
    assert.equal(
      pathRedirect({ method: 'GET', url: '/learn/problems/prep-sorting-3sum' }, redirectMap),
      '/learn/memory/rooms#p/three-sum-core',
    );
    assert.equal(pathRedirect({ method: 'GET', url: '/pages/terms' }, redirectMap), '/terms');
    assert.equal(pathRedirect({ method: 'GET', url: '/pages/privacy' }, redirectMap), '/privacy');
    assert.equal(pathRedirect({ method: 'GET', url: '/pages/help' }, redirectMap), '/help');
    assert.equal(pathRedirect({ method: 'GET', url: '/store' }, redirectMap), '/pricing');
    assert.equal(pathRedirect({ method: 'GET', url: '/dojo' }, redirectMap), '/learn/dojo');
    assert.equal(
      pathRedirect({ method: 'GET', url: '/company-prep' }, redirectMap),
      '/learn/plans',
    );
    assert.equal(
      pathRedirect({ method: 'GET', url: '/dojo/duel/?ref=x' }, redirectMap),
      '/learn/dojo/duel?ref=x',
    );
    assert.equal(
      pathRedirect({ method: 'GET', url: '/blindspot-test' }, redirectMap),
      '/learn/dojo/quiz',
    );
    assert.equal(
      pathRedirect({ method: 'GET', url: '/code-to-pattern' }, redirectMap),
      '/learn/memory',
    );
    assert.equal(
      pathRedirect({ method: 'GET', url: '/learn/memory/code-to-pattern?ref=old' }, redirectMap),
      '/learn/memory?ref=old',
    );
    assert.equal(pathRedirect({ method: 'GET', url: '/why-you-forget' }, redirectMap), '/home');
    assert.equal(pathRedirect({ method: 'GET', url: '/spaced-repetition' }, redirectMap), '/home');
    assert.equal(
      pathRedirect({ method: 'GET', url: '/anki-vs-memory-room' }, redirectMap),
      '/home',
    );
    assert.equal(pathRedirect({ method: 'GET', url: '/why-you-blank' }, redirectMap), '/home');
    assert.equal(pathRedirect({ method: 'GET', url: '/vs-coding-drills' }, redirectMap), '/home');
  });

  it('serves /home, Learn’s landing, instead of moving it to the platform root', () => {
    assert.equal(pathRedirect({ method: 'GET', url: '/home' }), null);
    assert.equal(pathRedirect({ method: 'HEAD', url: '/home/?ref=x' }), null);
    assert.equal(pathRedirect({ method: 'GET', url: '/home?utm_source=x', headers: {} }), null);
    assert.equal(
      pathRedirect({
        method: 'GET',
        url: '/home',
        headers: { cookie: 'theme=dark; linear_pad_session=abc123' },
      }),
      null,
    );
    assert.equal(spaFallbackStatus('/home'), 200);
    assert.equal(pathRedirect({ method: 'GET', url: '/Home/?ref=x' }), '/home?ref=x');
    assert.equal(pathRedirect({ method: 'GET', url: '/HOME?utm_source=x' }), '/home?utm_source=x');
    assert.equal(pathRedirect({ method: 'GET', url: '/homepage' }), null);
  });

  it('answers 301 from the composed pipeline before the static proxy', async () => {
    const staticServer = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    staticServer.listen(0, '127.0.0.1');
    await once(staticServer, 'listening');
    const pipelineServer = createServer(
      createPublicRequestHandler({
        env: { NODE_ENV: 'production' },
        staticPort: staticServer.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, { configurationStatus: () => 'configured' }),
      }),
    );
    pipelineServer.listen(0, '127.0.0.1');
    await once(pipelineServer, 'listening');
    try {
      const origin = `http://127.0.0.1:${pipelineServer.address().port}`;
      const moved = await fetch(`${origin}${OLD}?utm_source=x`, { redirect: 'manual' });
      assert.equal(moved.status, 301);
      assert.equal(moved.headers.get('location'), `${NEW}&utm_source=x`);
      // /home is Learn's landing, not a move: it reaches the static proxy.
      const home = await fetch(`${origin}/home?ref=x`, { redirect: 'manual' });
      assert.equal(home.status, 200);
      assert.equal(home.headers.get('location'), null);
      const page = await fetch(`${origin}${NEW}`, { redirect: 'manual' });
      assert.equal(page.status, 200);
      assert.equal(page.headers.get('location'), null);
    } finally {
      pipelineServer.close();
      staticServer.close();
      await Promise.all([once(pipelineServer, 'close'), once(staticServer, 'close')]);
    }
  });
});

/**
 * A redirect that removes a route from this origin lives in the COMPOSED request
 * pipeline (`createPublicRequestHandler`), not in `proxyStaticRequest` — that is
 * exactly where the deleted `sendLaunchDisabledEntryRedirect` sat, ahead of the
 * static proxy. So this block mounts the real pipeline over a stub static origin
 * and drives real HTTP at it. A grep for the removed function's name would pass
 * against a byte-identical redirect under any other name; this will not.
 *
 * Why the redirect had to go: it was keyed on a hardcoded path with no flag
 * input, so an operator who switched `tech` ON in /admin/flags still could not
 * load the page on a cold request — the console toggle was inert. The gate
 * belongs in the SPA (`ROUTES.tech` has `requiredFlags` plus a
 * `disabledRedirect`), which reads the LIVE flag value.
 *
 * Reachable is not advertised: /learn/tech stays out of sitemap.xml, so the
 * shell it receives must still be stamped noindex,nofollow.
 */
describe('flag-dark route reachability', () => {
  const STUB_SHELL =
    '<!doctype html><html><head><title>Linear Bits</title></head>' +
    '<body><div id="root"></div></body></html>';
  let staticServer;
  let pipelineServer;
  let origin;

  before(async () => {
    staticServer = createServer((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/' || pathname === '/index.html') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(STUB_SHELL);
        return;
      }
      // Everything else is a real 404 upstream, as `serve` answers for a route
      // with no file on disk — the SPA fallback has to come from our pipeline.
      response.writeHead(404);
      response.end('missing');
    });
    staticServer.listen(0, '127.0.0.1');
    await once(staticServer, 'listening');
    const staticAddress = staticServer.address();
    assert.ok(staticAddress && typeof staticAddress === 'object');

    // The same handler `startProductionServer` mounts, with the runner/judge
    // stubbed: canonical redirect, login redirect, probes, then the proxy.
    pipelineServer = createServer(
      createPublicRequestHandler({
        env: { NODE_ENV: 'production' },
        staticPort: staticAddress.port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, { configurationStatus: () => 'configured' }),
      }),
    );
    pipelineServer.listen(0, '127.0.0.1');
    await once(pipelineServer, 'listening');
    const pipelineAddress = pipelineServer.address();
    assert.ok(pipelineAddress && typeof pipelineAddress === 'object');
    origin = `http://127.0.0.1:${pipelineAddress.port}`;
  });

  after(async () => {
    pipelineServer.close();
    staticServer.close();
    await Promise.all([once(pipelineServer, 'close'), once(staticServer, 'close')]);
  });

  /**
   * Anti-vacuity: prove this harness can SEE a redirect issued from the pipeline
   * before trusting it to report the absence of one. /login is redirected here
   * by `sendLoginEntryRedirect`, in the same chain, ahead of the static proxy.
   */
  it('observes a redirect issued from the pipeline', async () => {
    const login = await fetch(`${origin}/login`, { redirect: 'manual' });
    assert.equal(login.status, 302);
    assert.equal(login.headers.get('location'), '/?auth=login');
  });

  it('answers the encyclopedia hub with the SPA shell, not a redirect', async () => {
    const hub = await fetch(`${origin}/learn/tech`, { redirect: 'manual' });
    assert.equal(
      hub.status,
      200,
      `expected the SPA shell at /learn/tech, got ${hub.status} -> ${hub.headers.get('location')}`,
    );
    assert.equal(hub.headers.get('location'), null);
    assert.match(await hub.text(), /id="root"/);
  });

  it('answers skill deep links and their nested paths with the SPA shell', async () => {
    const [skill, nested] = await Promise.all([
      fetch(`${origin}/learn/tech/postgres`, { redirect: 'manual' }),
      fetch(`${origin}/learn/tech/postgres/indexes`, { redirect: 'manual' }),
    ]);
    assert.equal(
      skill.status,
      200,
      `expected the SPA shell at /learn/tech/postgres, got ${skill.status} -> ${skill.headers.get('location')}`,
    );
    assert.equal(skill.headers.get('location'), null);
    assert.equal(
      nested.status,
      200,
      `the /learn/tech/ nested prefix stopped resolving: ${nested.status}`,
    );
    assert.equal(nested.headers.get('location'), null);
    assert.match(await skill.text(), /id="root"/);
    assert.match(await nested.text(), /id="root"/);
  });

  it('still stamps the encyclopedia shell noindex,nofollow', async () => {
    const hub = await fetch(`${origin}/learn/tech`, { redirect: 'manual' });
    assert.match(await hub.text(), /<meta name="robots" content="noindex,nofollow" \/>/);
  });

  it('still keeps the encyclopedia out of the advertised surface', () => {
    const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
    assert.equal(
      /\/learn\/tech/.test(sitemap),
      false,
      'the flag-dark encyclopedia leaked into sitemap.xml',
    );
    const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
    assert.equal(
      /\/learn\/tech/.test(robots),
      false,
      'robots.txt re-allows the flag-dark encyclopedia out of Disallow: /learn',
    );
  });
});

describe('SPA transport status', () => {
  it('keeps known and dynamic application routes successful', () => {
    for (const path of [
      '/',
      '/index.html',
      '/index',
      '/learn',
      '/learn/studio',
      '/learn/scratch',
      // The Articles hub and an article deep link (the hub once answered 404).
      '/learn/articles',
      '/learn/articles/the-spatial-mind',
      '/learn/map/arrays',
      // Tech encyclopedia is flag-dark by default and therefore not in the
      // sitemap, but the transport still has to hand its shell over so the SPA
      // can apply the live flag — see 'flag-dark route reachability' above.
      '/learn/tech',
      '/learn/tech/postgres',
      '/learn/certifications',
      '/learn/memory',
      '/learn/memory/rooms',
      '/learn/memory/worlds',
      '/learn/memory/recall',
      '/verify',
      '/verify/customer-credential',
      // Onboarding is disallowed for crawlers, so only this list keeps it 200.
      '/start',
      '/pages/terms',
      '/admin/billing',
      '/book/token',
      '/experiments/mind-map-atlas/graphs',
      // Old ideas-board links; the client forwards them to /interview.
      '/ideas',
      '/board',
      // The retired Resume Studio; the client forwards the whole sub-tree to /jobs/resumes.
      '/resume',
      '/resume/any-runtime-id',
    ]) {
      assert.equal(spaFallbackStatus(path), 200, path);
    }
  });

  it('builds the allowlist from the generated route table plus the server-only paths', () => {
    const routes = JSON.parse(
      readFileSync(new URL('../public/spa-routes.json', import.meta.url), 'utf8'),
    );
    const { exact, prefixes } = spaRouteAllowlist(routes);
    const generated = new Set([...routes.pages, ...routes.legacy, ...routes.moved]);
    assert.deepEqual(
      [...exact].filter((path) => !generated.has(path)),
      ['/', '/vim', '/puzzle'],
    );
    const families = new Set([...routes.nestedFamilies, ...routes.moved].map((path) => `${path}/`));
    assert.deepEqual(
      prefixes.filter((prefix) => !families.has(prefix)),
      ['/pages/', '/vim/', '/puzzle/'],
    );
    for (const path of routes.developmentOnly) assert.equal(exact.has(path), false, path);
  });

  it('refuses a route table of the wrong shape instead of answering 404 everywhere', () => {
    const valid = { pages: ['/learn'], nestedFamilies: [], legacy: [], moved: [] };
    assert.ok(spaRouteAllowlist(valid).exact.has('/learn'));
    for (const broken of [
      null,
      {},
      [],
      { ...valid, pages: [] },
      { ...valid, pages: undefined },
      { ...valid, nestedFamilies: 'learn' },
      { ...valid, legacy: [42] },
      { ...valid, moved: ['resume'] },
    ]) {
      assert.throws(() => spaRouteAllowlist(broken), /spa-routes\.json/, JSON.stringify(broken));
    }
  });

  it('keeps every generated sitemap URL successful at the transport layer', () => {
    const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => new URL(match[1]).pathname,
    );
    // SEO surface is the shipped indexable set (map courses, Memory System, and core pages).
    // Flag-dark routes such as /learn/tech are intentionally absent.
    assert.equal(paths.length, 97);
    assert.ok(paths.includes('/home'));
    assert.ok(paths.includes('/enterprise'));
    assert.ok(paths.includes('/pro'));
    assert.ok(paths.includes('/capture-extension.html'));
    assert.ok(paths.includes('/learn/map/algorithms'));
    assert.ok(paths.includes('/learn/map/data-structures'));
    assert.ok(paths.includes('/learn/map/pointer-memory-class'));
    for (const hubPath of [
      '/learn/memory',
      '/learn/memory/rooms',
      '/learn/memory/worlds',
      '/learn/memory/worlds/algorithms-house',
      '/learn/memory/worlds/big-o-city',
      '/learn/memory/recall',
      '/learn/dojo/duel',
      '/learn/dojo/quiz',
    ]) {
      assert.ok(paths.includes(hubPath), hubPath);
    }
    assert.ok(paths.includes('/learn/memory/grammar/read-between-the-clues'));
    assert.ok(!paths.includes('/learn/memory/code-to-pattern'));
    for (const path of paths) assert.equal(spaFallbackStatus(path), 200, path);
  });

  it('marks unknown and production experiment routes as transport 404s', () => {
    for (const path of [
      '/__codex_qa_missing_route_20260807__',
      '/missing/nested',
      '/learn/unknown',
      // No '/learn/tech/*', '/learn/map/*', '/learn/problems/*' or
      // '/learn/memory-language/*' rows here: course/problem/chapter slugs can
      // exist in the live catalog before a rebuild refreshes the committed
      // sitemap snapshot, so an unrecognized slug under those prefixes gets
      // the shell and React renders its own accessible 404 rather than a hard
      // transport 404 — the same deal as /book/* and /admin/*. See Learn infra
      // flaw audit item 7 (a stale or partial sitemap must not 404 a route the
      // SPA still owns).
      '/pages/',
      '/experiments',
      '/experiments/memory-hub',
    ]) {
      assert.equal(spaFallbackStatus(path), 404, path);
    }
  });

  it('keeps a course/problem/chapter slug missing from a stale sitemap reachable', () => {
    // These are not (yet) individual sitemap rows in this fixture, and the
    // static server has no live-catalog check to tell "not yet published" from
    // "will never exist" — so it defers to the SPA rather than hard-404ing a
    // route the live catalog may already serve. See Learn infra flaw audit
    // item 7.
    for (const path of [
      '/learn/map/a-course-not-yet-in-the-sitemap',
      '/learn/memory/grammar/a-chapter-not-yet-in-the-sitemap',
      '/learn/memory/recall/a-topic-not-yet-in-the-sitemap',
      // An article published from the composer after the last build.
      '/learn/articles/an-article-published-after-the-build',
    ]) {
      assert.equal(spaFallbackStatus(path), 200, path);
    }
  });

  describe('proxy integration', () => {
    let staticServer;
    let proxyServer;
    let origin;

    before(async () => {
      staticServer = createServer((request, response) => {
        const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
        // Mimic serve cleanUrls: /index.html → 301 /index → 301 /.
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
          response.end('<!doctype html><main>SPA shell</main>');
          return;
        }
        response.writeHead(404);
        response.end('missing');
      });
      staticServer.listen(0, '127.0.0.1');
      await once(staticServer, 'listening');
      const staticAddress = staticServer.address();
      assert.ok(staticAddress && typeof staticAddress === 'object');

      proxyServer = createServer((request, response) =>
        proxyStaticRequest(request, response, staticAddress.port),
      );
      proxyServer.listen(0, '127.0.0.1');
      await once(proxyServer, 'listening');
      const proxyAddress = proxyServer.address();
      assert.ok(proxyAddress && typeof proxyAddress === 'object');
      origin = `http://127.0.0.1:${proxyAddress.port}`;
    });

    after(async () => {
      proxyServer.close();
      staticServer.close();
      await Promise.all([once(proxyServer, 'close'), once(staticServer, 'close')]);
    });

    it('releases the static upstream when a visitor aborts mid-body', async () => {
      const closed = Promise.withResolvers();
      const streamingServer = createServer((_request, response) => {
        response.once('close', closed.resolve);
        response.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        response.write('start');
      });
      streamingServer.listen(0, '127.0.0.1');
      await once(streamingServer, 'listening');
      const streamProxy = createServer((request, response) =>
        proxyStaticRequest(request, response, streamingServer.address().port),
      );
      streamProxy.listen(0, '127.0.0.1');
      await once(streamProxy, 'listening');

      try {
        const controller = new AbortController();
        const response = await fetch(`http://127.0.0.1:${streamProxy.address().port}/large.bin`, {
          signal: controller.signal,
        });
        assert.equal(response.status, 200);
        const first = await response.body.getReader().read();
        assert.equal(new TextDecoder().decode(first.value), 'start');
        controller.abort();
        await within(closed.promise, 'static upstream stayed open after visitor abort');
      } finally {
        streamProxy.closeAllConnections();
        streamingServer.closeAllConnections();
        streamProxy.close();
        streamingServer.close();
        await Promise.all([once(streamProxy, 'close'), once(streamingServer, 'close')]);
      }
    });

    it('answers a shell request once when the static server resets mid-body', async () => {
      // A reset fires `error` on both the loopback request and its response.
      const resetting = createServer((_request, response) => {
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Length': '5000' });
        response.write('<!doctype html><div id="root">');
        setTimeout(() => response.socket?.resetAndDestroy(), 20);
      });
      resetting.listen(0, '127.0.0.1');
      await once(resetting, 'listening');
      const shellProxy = createServer((request, response) =>
        proxyStaticRequest(request, response, resetting.address().port),
      );
      shellProxy.listen(0, '127.0.0.1');
      await once(shellProxy, 'listening');
      try {
        const response = await fetch(`http://127.0.0.1:${shellProxy.address().port}/`, {
          signal: AbortSignal.timeout(2_500),
        });
        assert.equal(response.status, 503);
        await response.text();
        await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        shellProxy.closeAllConnections();
        resetting.closeAllConnections();
        shellProxy.close();
        resetting.close();
        await Promise.all([once(shellProxy, 'close'), once(resetting, 'close')]);
      }
    });

    it('never forwards a GET body framing that strands the next visitor on the upstream socket', async () => {
      // `serve` answers without reading a body; a Content-Length on a body-less
      // forward left it waiting, and the next request on that kept-alive
      // socket was swallowed as those bytes (a 503 for a different visitor).
      const seen = [];
      const files = createServer((request, response) => {
        seen.push(`${request.method} ${request.url}`);
        response.writeHead(200, { 'Content-Type': 'text/plain' });
        response.end(request.url);
      });
      files.listen(0, '127.0.0.1');
      await once(files, 'listening');
      const hub = createServer((request, response) =>
        proxyStaticRequest(request, response, files.address().port),
      );
      hub.listen(0, '127.0.0.1');
      await once(hub, 'listening');
      const statusLine = (payload) =>
        new Promise((resolve) => {
          const socket = netConnect(hub.address().port, '127.0.0.1', () => socket.write(payload));
          let out = '';
          socket.on('data', (chunk) => {
            out += chunk;
            if (out.includes('\r\n')) {
              socket.destroy();
              resolve(out.split('\r\n')[0]);
            }
          });
          socket.setTimeout(3_000, () => {
            socket.destroy();
            resolve('(no response)');
          });
        });
      try {
        const smuggled = await statusLine(
          `GET /favicon.ico HTTP/1.1\r\nHost: x\r\nContent-Length: 40\r\n\r\n${'a'.repeat(40)}`,
        );
        const next = await statusLine(
          'GET /robots.txt HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n',
        );
        assert.equal(smuggled, 'HTTP/1.1 200 OK');
        assert.equal(next, 'HTTP/1.1 200 OK');
        assert.deepEqual(seen, ['GET /favicon.ico', 'GET /robots.txt']);
      } finally {
        hub.closeAllConnections();
        files.closeAllConnections();
        hub.close();
        files.close();
        await Promise.all([once(hub, 'close'), once(files, 'close')]);
      }
    });

    it('serves the same hydrated shell with 200 for known routes and 404 for unknown routes', async () => {
      const [known, credential, unknown, staleMapSlug, techSkill] = await Promise.all([
        fetch(`${origin}/learn/studio`),
        fetch(`${origin}/verify/customer-credential`),
        fetch(`${origin}/__codex_qa_missing_route_20260807__`),
        // Not a hard 404: a course/problem/chapter slug can exist in the live
        // catalog before a rebuild refreshes the committed sitemap snapshot —
        // same reachability-not-indexing deal as tech below. See item 7.
        fetch(`${origin}/learn/map/a-course-not-yet-in-the-sitemap`),
        // `redirect: 'manual'` on purpose: the flag-dark encyclopedia used to be
        // 302'd off this origin entirely, and a followed redirect would have
        // reported the destination's 200 as a pass.
        fetch(`${origin}/learn/tech/postgres`, { redirect: 'manual' }),
      ]);
      assert.equal(known.status, 200);
      assert.equal(credential.status, 200);
      assert.equal(unknown.status, 404);
      assert.equal(staleMapSlug.status, 200);
      assert.equal(techSkill.status, 200);
      assert.equal(techSkill.headers.get('location'), null);
      assert.equal(await known.text(), '<!doctype html><main>SPA shell</main>');
      assert.equal(await credential.text(), '<!doctype html><main>SPA shell</main>');
      assert.equal(await unknown.text(), '<!doctype html><main>SPA shell</main>');
      assert.equal(await staleMapSlug.text(), '<!doctype html><main>SPA shell</main>');
      assert.equal(await techSkill.text(), '<!doctype html><main>SPA shell</main>');
    });

    it('revalidates 200 shells by ETag, the root included, and never tags a 404', async () => {
      for (const path of ['/', '/learn/studio']) {
        const first = await fetch(`${origin}${path}`);
        const etag = first.headers.get('etag');
        assert.match(etag ?? '', /^W\/"/, path);
        await first.arrayBuffer();

        const revalidated = await fetch(`${origin}${path}`, { headers: { 'If-None-Match': etag } });
        assert.equal(revalidated.status, 304, path);
        assert.equal(await revalidated.text(), '', path);

        const stale = await fetch(`${origin}${path}`, { headers: { 'If-None-Match': 'W/"old"' } });
        assert.equal(stale.status, 200, path);
        await stale.arrayBuffer();
      }
      const unknown = await fetch(`${origin}/__codex_qa_missing_route_20260807__`);
      assert.equal(unknown.status, 404);
      assert.equal(unknown.headers.get('etag'), null);
      await unknown.arrayBuffer();
    });

    it('lets other sites frame only the embed and booking shells', async () => {
      const framed = async (path) => {
        const response = await fetch(`${origin}${path}`);
        await response.text();
        const csp = response.headers.get('content-security-policy') ?? '';
        return {
          xfo: response.headers.get('x-frame-options'),
          ancestors: /frame-ancestors ([^;]+)/.exec(csp)?.[1],
        };
      };
      for (const path of ['/embed/room?slug=two-sum', '/book/abc123']) {
        assert.deepEqual(await framed(path), { xfo: null, ancestors: 'https:' }, path);
      }
      for (const path of ['/', '/learn/studio']) {
        assert.deepEqual(await framed(path), { xfo: 'DENY', ancestors: "'none'" }, path);
      }
    });

    it('serves /index.html as a non-redirected 200 for Workbox', async () => {
      const shell = await fetch(`${origin}/index.html`, { redirect: 'manual' });
      assert.equal(shell.status, 200);
      assert.equal(shell.headers.get('location'), null);
      assert.equal(await shell.text(), '<!doctype html><main>SPA shell</main>');
    });

    it('never gives a passed-through miss the cache lifetime of the file it stands in for', async () => {
      for (const path of ['/missing.txt', '/catalog/rooms/plate.w800.webp']) {
        const miss = await fetch(`${origin}${path}`);
        assert.equal(miss.status, 404, path);
        assert.equal(miss.headers.get('cache-control'), 'no-store', path);
        await miss.arrayBuffer();
      }
    });
  });
});

describe('static security headers', () => {
  it('ships CSP, browser capability restrictions and cross-origin isolation policy', () => {
    const headers = staticSecurityHeaders({ NODE_ENV: 'production' });
    assert.ok(headers['Content-Security-Policy']);
    assert.doesNotMatch(headers['Content-Security-Policy'], /localhost|127\.0\.0\.1/);
    // No `preload`: that directive is a request to be hard-coded into browser
    // preload lists, which cannot be undone for the whole linearbits.com zone.
    assert.equal(headers['Strict-Transport-Security'], 'max-age=63072000; includeSubDomains');
    assert.equal(headers['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
    assert.equal(headers['Cross-Origin-Resource-Policy'], 'same-site');
    assert.match(headers['Permissions-Policy'], /camera=\(\)/);
    // Jobs' "Near me" needs the page's own geolocation; frames never get it.
    assert.match(headers['Permissions-Policy'], /geolocation=\(self\)/);
    // Named Stripe origins: `(*)` is invalid structured-field syntax (parses
    // as "self only", blocking express checkout), and a bare `*` would grant
    // the Payment Request API to lesson-embed iframes too.
    assert.match(
      headers['Permissions-Policy'],
      /payment=\(self "https:\/\/js\.stripe\.com" "https:\/\/checkout\.stripe\.com" "https:\/\/hooks\.stripe\.com"\)/,
    );
  });

  it('allows only the configured browser Sentry ingest origin in connect-src', () => {
    const policy = contentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_API_SERVER_URL: 'https://linearbits.com',
      VITE_SENTRY_DSN: 'https://public-key@o0.ingest.sentry.io/42',
    });
    const connect = policy
      .split(';')
      .find((directive) => directive.trim().startsWith('connect-src'));
    assert.match(connect ?? '', /https:\/\/o0\.ingest\.sentry\.io/);
    assert.doesNotMatch(connect ?? '', /public-key|\/42/);
  });

  it('pins configured PostHog API, asset, and replay-worker origins', () => {
    const policy = contentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_API_SERVER_URL: 'https://linearbits.com',
      VITE_POSTHOG_HOST: 'https://eu.i.posthog.com',
      VITE_POSTHOG_ASSET_HOST: 'https://eu-assets.i.posthog.com',
    });
    const directives = Object.fromEntries(
      policy.split(';').map((directive) => {
        const [name, ...values] = directive.trim().split(/\s+/);
        return [name, values.join(' ')];
      }),
    );
    assert.match(directives['script-src'] ?? '', /https:\/\/eu-assets\.i\.posthog\.com/);
    assert.match(directives['connect-src'] ?? '', /https:\/\/eu\.i\.posthog\.com/);
    assert.match(directives['connect-src'] ?? '', /https:\/\/eu-assets\.i\.posthog\.com/);
    assert.match(directives['worker-src'] ?? '', /blob:/);
    assert.match(directives['worker-src'] ?? '', /data:/);
  });

  it('does not name the dead catalog hostname in connect-src', () => {
    const connectOf = (env) =>
      contentSecurityPolicy({ NODE_ENV: 'production', ...env })
        .split(';')
        .find((directive) => directive.trim().startsWith('connect-src')) ?? '';

    assert.doesNotMatch(
      connectOf({ VITE_API_SERVER_URL: 'https://linearbits.com' }),
      /https:\/\/assets\.linearbits\.com/,
    );
    assert.doesNotMatch(
      connectOf({ VITE_API_SERVER_URL: 'https://api.linearbits.com' }),
      /https:\/\/api\.linearbits\.com/,
    );
    const overridden = connectOf({
      VITE_API_SERVER_URL: 'https://linearbits.com',
      VITE_ASSETS_URL: 'https://cdn.example.test/catalog/',
    });
    assert.match(overridden, /https:\/\/cdn\.example\.test/);
    assert.doesNotMatch(overridden, /https:\/\/assets\.linearbits\.com/);

    const deadOverride = connectOf({
      VITE_API_SERVER_URL: 'https://linearbits.com',
      VITE_ASSETS_URL: 'https://assets.linearbits.com',
    });
    assert.doesNotMatch(deadOverride, /https:\/\/assets\.linearbits\.com/);
  });

  it('builds headers once per environment, split by every key the policy reads', () => {
    const base = { NODE_ENV: 'production', VITE_API_SERVER_URL: 'https://linearbits.com' };
    const first = staticSecurityHeaders({
      ...base,
      VITE_ASSETS_URL: 'https://cdn-one.example.test',
    });
    assert.equal(
      staticSecurityHeaders({ ...base, VITE_ASSETS_URL: 'https://cdn-one.example.test' }),
      first,
    );
    const second = staticSecurityHeaders({
      ...base,
      VITE_ASSETS_URL: 'https://cdn-two.example.test',
    });
    assert.match(second['Content-Security-Policy'], /https:\/\/cdn-two\.example\.test/);
    assert.doesNotMatch(second['Content-Security-Policy'], /cdn-one/);

    // The memo key is a hand-kept list: every env value the builders read must be on it.
    const source = readFileSync(
      new URL('./production-server/securityHeaders.mjs', import.meta.url),
      'utf8',
    );
    const listed = new Set(
      source
        .match(/SECURITY_HEADER_ENV_KEYS = Object\.freeze\(\[([^\]]*)\]/)[1]
        .match(/[A-Z][A-Z0-9_]*/g),
    );
    for (const builder of [
      'function assetOrigins(',
      'export function contentSecurityPolicy(',
      'function buildStaticSecurityHeaders(',
    ]) {
      const start = source.indexOf(builder);
      assert.notEqual(start, -1, builder);
      const body = source.slice(start, source.indexOf('\n}\n', start));
      for (const [, key] of body.matchAll(/env\.([A-Z][A-Z0-9_]*)/g)) {
        assert.ok(
          listed.has(key),
          `${builder} reads ${key}, missing from SECURITY_HEADER_ENV_KEYS`,
        );
      }
    }
  });

  it('allows configured local API and asset media without opening arbitrary HTTP origins', () => {
    const policy = contentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_API_SERVER_URL: 'http://127.0.0.1:18080',
      VITE_ASSETS_URL: 'http://127.0.0.1:14390/catalog',
    });
    for (const name of ['img-src', 'media-src']) {
      const sources = policy.split(';').find((directive) => directive.trim().startsWith(name));
      assert.match(sources ?? '', /http:\/\/127\.0\.0\.1:18080/);
      assert.match(sources ?? '', /http:\/\/127\.0\.0\.1:14390/);
      assert.doesNotMatch(sources ?? '', /14330/);
      assert.doesNotMatch(
        sources ?? '',
        /(?:^|\s)http:(?:\s|$)|localhost|:8070|\/catalog|remoteEntry/,
      );
    }
  });

  it('does not open an animations CDN origin in style-src', () => {
    const policy = contentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_API_SERVER_URL: 'https://linearbits.com',
      VITE_ANIMATIONS_URL: 'https://animations.example.test',
    });
    const styleSrc =
      policy.split(';').find((directive) => directive.trim().startsWith('style-src')) ?? '';
    assert.doesNotMatch(styleSrc, /animations\.example\.test/);
    assert.match(styleSrc, /'unsafe-inline'/);
    // Fonts are self-hosted under /fonts, so no Google Fonts origin is allowed.
    assert.doesNotMatch(styleSrc, /fonts\.googleapis\.com/);
  });

  it('allows the Cloudflare beacon the zone injects into proxied HTML', () => {
    const directives = Object.fromEntries(
      contentSecurityPolicy({
        NODE_ENV: 'production',
        VITE_API_SERVER_URL: 'https://linearbits.com',
      })
        .split(';')
        .map((directive) => {
          const [name, ...values] = directive.trim().split(/\s+/);
          return [name, values.join(' ')];
        }),
    );
    assert.match(directives['script-src'] ?? '', /https:\/\/static\.cloudflareinsights\.com/);
    assert.match(directives['connect-src'] ?? '', /https:\/\/cloudflareinsights\.com/);
    assert.match(directives['connect-src'] ?? '', /https:\/\/api\.github\.com/);
  });

  it('keeps geocoding providers out of connect-src (Jobs proxies place search)', () => {
    const policy = contentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_API_SERVER_URL: 'https://linearbits.com',
    });
    const connectSrc =
      policy.split(';').find((directive) => directive.trim().startsWith('connect-src')) ?? '';
    assert.doesNotMatch(connectSrc, /open-meteo|bigdatacloud/);
  });

  it('allows the Google Ads conversion endpoints in connect-src', () => {
    // The AW-* conversion tag POSTs to /ccm/collect and /{pagead,ccm}/form-data
    // on BOTH www.google.com and the apex google.com. Consent Mode also hits
    // ad.doubleclick.net/ccm/s/collect. Any of those missing and conversions
    // (or the Accept-cookies beacon) are refused — the page still looks
    // healthy, Ads just reports zero / the console shows a CSP violation.
    const connectSrc =
      contentSecurityPolicy({
        NODE_ENV: 'production',
        VITE_API_SERVER_URL: 'https://linearbits.com',
      })
        .split(';')
        .find((directive) => directive.trim().startsWith('connect-src')) ?? '';

    for (const host of [
      /\shttps:\/\/www\.google\.com(\s|$)/,
      /\shttps:\/\/google\.com(\s|$)/,
      /https:\/\/www\.googleadservices\.com/,
      /https:\/\/googleads\.g\.doubleclick\.net/,
      /https:\/\/ad\.doubleclick\.net/,
      // Advanced consent mode's pre-decision cookieless pings land here.
      /https:\/\/pagead2\.googlesyndication\.com/,
    ]) {
      assert.match(connectSrc, host);
    }
  });
});

describe('serve.static.json contract', () => {
  it('keeps cleanUrls off without enabling directory listings on /', () => {
    // vercel/serve#431: cleanUrls:false alone serves a 200 listing for `/`.
    // Production must pair it with directoryListing:false and a `/` rewrite.
    const config = JSON.parse(
      readFileSync(new URL('./serve.static.json', import.meta.url), 'utf8'),
    );
    assert.equal(config.cleanUrls, false);
    assert.equal(config.directoryListing, false);
    assert.ok(
      Array.isArray(config.rewrites) &&
        config.rewrites.some((rule) => rule.source === '/' && rule.destination === '/index.html'),
      'serve.static.json must rewrite / → /index.html',
    );
    assert.equal(
      isServeDirectoryListing(
        Buffer.from(
          '<!DOCTYPE html><html><head><title>Files within dist/</title></head><body></body></html>',
        ),
      ),
      true,
    );
  });
});

describe('static file server child', () => {
  it('never logs request URLs or touches the clipboard', () => {
    // The hub hands `serve` the raw request target, so its default request log
    // would put emailed reset, activation and redeem tokens into Railway logs.
    const args = staticServerArgs(4456, '/app/scripts/serve.static.json');
    assert.ok(args.includes('--no-request-logging'), 'request logging must stay off');
    assert.ok(args.includes('--no-clipboard'));
    assert.deepEqual(args.slice(0, 3), ['dist', '-l', 'tcp://127.0.0.1:4456']);
    assert.deepEqual(args.slice(-2), ['-c', '/app/scripts/serve.static.json']);
  });

  it('omits the config flag only when the file is missing', () => {
    const args = staticServerArgs(4456);
    assert.ok(!args.includes('-c'));
    assert.ok(args.includes('--no-request-logging'));
  });
});

describe('shell encoding negotiation', () => {
  it('honors q-values and unknown tokens', () => {
    assert.equal(negotiateShellEncoding(undefined), null);
    assert.equal(negotiateShellEncoding(''), null);
    assert.equal(negotiateShellEncoding('identity'), null);
    assert.equal(negotiateShellEncoding('gzip'), 'gzip');
    assert.equal(negotiateShellEncoding('br, gzip'), 'br');
    assert.equal(negotiateShellEncoding('gzip, deflate, br'), 'br');
    // The client's preference wins, not our own ordering.
    assert.equal(negotiateShellEncoding('br;q=0.1, gzip;q=0.9'), 'gzip');
    assert.equal(negotiateShellEncoding('gzip;q=0'), null);
    assert.equal(negotiateShellEncoding('br;q=0, gzip;q=0'), null);
    // `*` covers both; br preferred on a tie.
    assert.equal(negotiateShellEncoding('*'), 'br');
    assert.equal(negotiateShellEncoding('br;q=0, *'), 'gzip');
  });
});

describe('frame-src embed allowlist', () => {
  it('allows only the configured HTTPS Big O City origin', () => {
    const frameSrc = (env) =>
      contentSecurityPolicy(env)
        .split(';')
        .map((directive) => directive.trim())
        .find((directive) => directive.startsWith('frame-src'));
    assert.ok(
      frameSrc({ VITE_BIG_O_CITY_ORIGIN: 'https://city.linearbits.com/rooms' }).includes(
        'https://city.linearbits.com',
      ),
    );
    assert.ok(!frameSrc({}).includes('https://city.linearbits.com'));
    assert.ok(
      !frameSrc({ VITE_BIG_O_CITY_ORIGIN: 'http://city.linearbits.com' }).includes(
        'http://city.linearbits.com',
      ),
    );
  });

  it('names the Stripe hosts and every lesson embed provider family, no bare https:', () => {
    const csp = contentSecurityPolicy({ VITE_API_SERVER_URL: 'https://linearbits.com' });
    const frameSrc = csp
      .split(';')
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith('frame-src'));
    assert.ok(frameSrc, 'frame-src directive present');
    // A bare scheme token would make the allowlist decorative.
    assert.ok(!/\shttps:(\s|$)/.test(frameSrc), 'no blanket https: token');
    // Keep in sync with LESSON_EMBED_PROVIDERS / isSafeEmbedUrl in
    // packages/shared/src/lessons/media.ts — CMS lesson embed blocks iframe
    // these host families and a missing entry renders a silent blank box.
    for (const host of [
      'https://js.stripe.com',
      'https://hooks.stripe.com',
      'https://checkout.stripe.com',
      'https://www.youtube.com',
      'https://www.youtube-nocookie.com',
      'https://player.vimeo.com',
      'https://player.twitch.tv',
      'https://codepen.io',
      'https://*.imgur.com',
      'https://*.gfycat.com',
      'https://coub.com',
      'https://vine.co',
      'https://*.instagram.com',
      'https://platform.twitter.com',
      'https://platform.x.com',
      'https://*.pinterest.com',
      'https://*.facebook.com',
      'https://*.aparat.com',
    ]) {
      assert.ok(frameSrc.includes(host), `frame-src allows ${host}`);
    }
  });
});

describe('precompressed bundles', () => {
  const bundle = '/assets/index-Ab12cd34.js';
  const stored = Buffer.from('stored brotli bytes');

  async function withHub(files, run) {
    const requests = [];
    const staticUpstream = createServer((request, response) => {
      requests.push(request.url);
      const file = files[request.url];
      if (!file) {
        response.writeHead(404);
        response.end('not found');
        return;
      }
      const etag = `"${request.url}"`;
      if (request.headers['if-none-match'] === etag) {
        response.writeHead(304, { ETag: etag });
        response.end();
        return;
      }
      response.writeHead(200, {
        'Content-Length': String(file.length),
        'Content-Disposition': `inline; filename="${request.url.split('/').at(-1)}"`,
        'Accept-Ranges': 'bytes',
        ETag: etag,
      });
      response.end(request.method === 'HEAD' ? undefined : file);
    });
    staticUpstream.listen(0, '127.0.0.1');
    await once(staticUpstream, 'listening');
    const hub = createServer((request, response) =>
      proxyStaticRequest(request, response, staticUpstream.address().port, canonicalEnv),
    );
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    const get = (path, headers = {}, method = 'GET') =>
      new Promise((resolve, reject) => {
        const request = httpRequest(
          { hostname: '127.0.0.1', port: hub.address().port, path, method, headers },
          (response) => {
            const chunks = [];
            response.on('data', (chunk) => chunks.push(chunk));
            response.on('end', () =>
              resolve({
                status: response.statusCode,
                headers: response.headers,
                body: Buffer.concat(chunks),
              }),
            );
          },
        );
        request.on('error', reject);
        request.end();
      });
    try {
      await run(get, requests);
    } finally {
      hub.close();
      staticUpstream.close();
    }
  }

  it('sends the stored copy under the headers of the bundle itself', async () => {
    await withHub({ [`${bundle}.br`]: stored }, async (get, requests) => {
      const full = await get(bundle, { 'accept-encoding': 'gzip, deflate, br, zstd' });
      assert.equal(full.status, 200);
      assert.deepEqual(full.body, stored);
      assert.equal(full.headers['content-encoding'], 'br');
      assert.equal(full.headers['content-type'], 'application/javascript; charset=utf-8');
      assert.equal(full.headers['content-length'], String(stored.length));
      assert.equal(full.headers['cache-control'], 'public, max-age=31536000, immutable');
      assert.equal(full.headers.vary, 'Accept-Encoding');
      assert.equal(full.headers['x-content-type-options'], 'nosniff');
      assert.equal(full.headers['content-disposition'], undefined);
      assert.equal(full.headers['accept-ranges'], undefined);

      const head = await get(bundle, { 'accept-encoding': 'br' }, 'HEAD');
      assert.equal(head.status, 200);
      assert.equal(head.headers['content-encoding'], 'br');
      assert.equal(head.body.length, 0);

      const fresh = await get(bundle, {
        'accept-encoding': 'br',
        'if-none-match': full.headers.etag,
      });
      assert.equal(fresh.status, 304);
      assert.equal(fresh.body.length, 0);
      assert.deepEqual(new Set(requests), new Set([`${bundle}.br`]));
    });
  });

  it('asks for the plain file when the client or the request cannot use the copy', async () => {
    const plain = Buffer.from('export default 1;');
    const files = { [bundle]: plain, [`${bundle}.br`]: stored, '/registerSW.js': plain };
    await withHub(files, async (get, requests) => {
      for (const headers of [
        {},
        { 'accept-encoding': 'gzip' },
        { 'accept-encoding': 'br;q=0, gzip' },
        { 'accept-encoding': 'br', range: 'bytes=0-3' },
      ]) {
        const response = await get(bundle, headers);
        assert.deepEqual(response.body, plain);
        assert.equal(response.headers['content-encoding'], undefined);
      }
      await get('/registerSW.js', { 'accept-encoding': 'br' });
      assert.equal(
        requests.some((url) => url.endsWith('.br')),
        false,
      );
    });
  });

  it('falls back to the plain file, then to module recovery, when no copy was built', async () => {
    const plain = Buffer.from('export default 1;');
    await withHub({ [bundle]: plain }, async (get) => {
      const response = await get(bundle, { 'accept-encoding': 'br' });
      assert.equal(response.status, 200);
      assert.deepEqual(response.body, plain);
      assert.equal(response.headers['content-encoding'], undefined);

      const removed = await get('/assets/Gone-Zz98yx76.js', { 'accept-encoding': 'br' });
      assert.equal(removed.status, 200);
      assert.equal(removed.headers['cache-control'], 'no-store');
      assert.match(removed.body.toString(), /missing-module-recovery/);
    });
  });
});

describe('static cache policy', () => {
  it('keeps hashed build assets immutable and the shell revalidated', () => {
    assert.equal(
      cacheControlFor('/assets/index-Ab12cd34.js'),
      'public, max-age=31536000, immutable',
    );
    assert.equal(cacheControlFor('/index.html'), 'no-cache');
    assert.equal(cacheControlFor('/sw.js'), 'no-store, no-cache, must-revalidate');
  });

  it('caches versioned email art for a year and only under the versioned directory', () => {
    assert.equal(isEmailArt('/assets/email/v1/hero-security.png'), true);
    assert.equal(isEmailArt('/assets/email/v2/hero-welcome.jpg'), true);
    assert.equal(
      cacheControlFor('/assets/email/v1/hero-security.png'),
      'public, max-age=31536000, immutable',
    );
    assert.equal(isEmailArt('/assets/email/hero-security.png'), false);
    assert.equal(isEmailArt('/assets/email/v1/../index.html'), false);
    assert.equal(isEmailArt('/assets/email/v1/hero.js'), false);
  });

  it('treats only content-hashed names as immutable, not public files with a hash-shaped tail', () => {
    // Names Vite has emitted for this app, including the two hashes with no
    // capital letter that the previous rule was written around.
    for (const path of [
      '/assets/index-Ab12cd34.js',
      '/assets/FeedbackHost-BU98GnZJ.js',
      '/assets/LandingPage-PDLjrqf7.css',
      '/assets/CatalogProvider-DhaQ6MUr.js',
      '/assets/codemirror-BHOuI5o5.js',
      '/assets/codemirror-BHOuI5o5.js.map',
      '/assets/hash-map-B1c2D3e4.webp',
      '/assets/chunk-0axy_g2k.js',
      '/assets/chunk--uw1j9nd.js',
      '/assets/inter-latin-wght-normal-Dx4kXJAl.woff2',
      '/assets/worker-a1b2c3d4.js',
      '/assets/vendor-abc-12x9.js',
    ]) {
      assert.equal(HASHED_ASSET.test(path), true, path);
      assert.equal(cacheControlFor(path), 'public, max-age=31536000, immutable', path);
    }
    // Copied verbatim from public/assets: the name survives a change of bytes,
    // so an immutable year can never be evicted. `icon-256` is eight characters
    // of the hash alphabet, which is how the logo got in.
    for (const path of [
      '/assets/logo-icon-256.webp',
      '/assets/favicon-192.png',
      '/assets/logo-icon.png',
      '/assets/apple-touch-icon.png',
      '/assets/mobile-swipe-deck.svg',
      '/assets/bg-notice-dark.svg',
      '/assets/grid-rock-light.svg',
      '/assets/learning-loop.svg',
      '/assets/share-og-image.png',
      '/assets/banner-20260101.png',
      '/assets/hero-cover-v2.webp',
    ]) {
      assert.equal(HASHED_ASSET.test(path), false, path);
      assert.equal(cacheControlFor(path), 'public, max-age=3600', path);
    }
  });

  it('gives unhashed media in /assets subdirectories and fonts a day plus background revalidation', () => {
    for (const path of [
      '/fonts/files/inter-latin-normal-400.woff2',
      '/assets/landing/hero-bfs-gigabyte.mp4',
      '/assets/onboarding/rooms/two-pointers.webp',
      '/assets/memory-language/quiz/too-hot-too-cold.webp',
    ]) {
      assert.equal(
        cacheControlFor(path),
        'public, max-age=86400, stale-while-revalidate=604800',
        path,
      );
    }
  });

  it('leaves other unhashed public files on the one-hour default', () => {
    assert.equal(cacheControlFor('/favicon.svg'), 'public, max-age=3600');
    assert.equal(cacheControlFor('/fonts/inter.css'), 'public, max-age=3600');
    assert.equal(cacheControlFor('/assets/landing/notes.json'), 'public, max-age=3600');
  });
});

describe('runtime origin hints', () => {
  const env = {
    VITE_PUBLIC_APP_URL: 'https://linearbits.com',
    VITE_API_SERVER_URL: 'https://api.example.test/v1',
    VITE_ANIMATIONS_URL: 'https://animations.example.app',
  };

  it('preconnects the credentialed API and does not hint an animations CDN', () => {
    const hints = originHints(env);
    assert.match(
      hints,
      /<link rel="preconnect" href="https:\/\/api\.example\.test" crossorigin="use-credentials" \/>/,
    );
    assert.doesNotMatch(hints, /animations\.example\.app/);
  });

  it('names nothing for unset, insecure or same-origin hosts', () => {
    assert.equal(originHints({}), '');
    assert.equal(originHints({ VITE_API_SERVER_URL: 'http://127.0.0.1:8070' }), '');
    assert.equal(
      originHints({
        VITE_PUBLIC_APP_URL: 'https://linearbits.com',
        VITE_API_SERVER_URL: 'https://linearbits.com/api',
      }),
      '',
    );
  });

  it('places the hints ahead of the first static preconnect', () => {
    const shell =
      '<head>\n    <link rel="preconnect" href="https://cdn.example.test" crossorigin />\n  </head>';
    const html = injectOriginHints(shell, env);
    assert.ok(html.indexOf('api.example.test') < html.indexOf('cdn.example.test'));
    assert.equal(injectOriginHints(shell, {}), shell);
  });

  it('inserts the hints literally when the shell has no preconnect to precede', () => {
    const html = injectOriginHints('<head>\n</head>', {
      VITE_API_SERVER_URL: 'https://a$$b.example.test',
    });
    assert.equal(html.match(/<\/head>/g)?.length, 1);
    assert.ok(html.includes('a$$b.example.test'));
  });
});

describe('same-origin pad API proxy', () => {
  it('rejects upstream addresses that point back to a self-hosted Learn site', () => {
    const env = {
      VITE_PUBLIC_APP_URL: 'https://learn.example.test',
      PUBLIC_CANONICAL_ORIGIN: 'https://academy.example.test',
    };
    for (const origin of [
      'https://learn.example.test/',
      'https://academy.example.test',
      'https://www.academy.example.test.',
    ]) {
      assert.equal(padApiUpstreamRejection({ ...env, PAD_API_UPSTREAM: origin }), 'public-host');
      assert.equal(catalogUpstreamOrigin({ ...env, CATALOG_UPSTREAM: origin }), null);
    }
    for (const origin of [
      'https://catalog.example.test/api',
      'https://catalog.example.test/?',
      'https://catalog.example.test/#',
      'https://user:example@catalog.example.test',
    ]) {
      assert.equal(padApiUpstreamRejection({ ...env, PAD_API_UPSTREAM: origin }), 'invalid-origin');
      assert.equal(catalogUpstreamOrigin({ ...env, CATALOG_UPSTREAM: origin }), null);
    }
    const local = { VITE_PUBLIC_APP_URL: 'http://127.0.0.1:4321' };
    assert.equal(
      padApiUpstreamOrigin({ ...local, PAD_API_UPSTREAM: 'http://127.0.0.1:8170' })?.port,
      '8170',
    );
    assert.equal(
      catalogUpstreamOrigin({ ...local, CATALOG_UPSTREAM: 'http://[::1]:4490' })?.port,
      '4490',
    );
  });

  it('rewrites the SPA health probe onto pad /healthz', () => {
    assert.equal(padApiUpstreamPath('/api/healthz'), '/healthz');
    assert.equal(padApiUpstreamPath('/api/learning/progress'), '/api/learning/progress');
    assert.equal(isPadApiProxyPath('/api/healthz'), true);
    assert.equal(isPadApiProxyPath('/healthz'), false);
    assert.equal(isPadApiProxyPath('/readyz'), false);
    assert.equal(padApiUpstreamOrigin({ PAD_API_UPSTREAM: 'https://api.linearbits.com' }), null);
    assert.equal(padApiUpstreamOrigin({ PAD_API_UPSTREAM: 'https://linearbits.com' }), null);
    assert.equal(padApiUpstreamRejection({}), 'unset');
    assert.equal(padApiUpstreamRejection({ PAD_API_UPSTREAM: 'not a url' }), 'unparseable');
    assert.equal(
      padApiUpstreamRejection({ PAD_API_UPSTREAM: 'ws://backend.railway.internal:8080' }),
      'unsupported-scheme',
    );
    assert.equal(
      padApiUpstreamRejection({ PAD_API_UPSTREAM: 'https://api.linearbits.com' }),
      'public-host',
    );
    assert.equal(
      padApiUpstreamRejection({ PAD_API_UPSTREAM: 'http://backend.railway.internal:8080' }),
      null,
    );
    assert.equal(
      padApiUpstreamOrigin({ PAD_API_UPSTREAM: 'http://backend.railway.internal:8080' })?.href,
      'http://backend.railway.internal:8080/',
    );
  });

  it('forwards only the credential key set, OAuth, and MCP discovery paths from /.well-known', () => {
    // pad answers exactly these well-known paths. The rest of /.well-known is
    // Learn's own: public/.well-known/security.txt ships in dist, and a blanket
    // prefix sent it to pad's JSON 404.
    assert.equal(isPadApiProxyPath('/.well-known/linearbits-credential-jwks.json'), true);
    assert.equal(isPadApiProxyPath('/.well-known/security.txt'), false);
    assert.equal(isPadApiProxyPath('/.well-known/mcptry-verify.txt'), false);
    assert.equal(isPadApiProxyPath('/.well-known/'), false);
    assert.equal(isPadApiProxyPath('/.well-known/linearbits-credential-jwks.json.bak'), false);
    assert.equal(isPadApiProxyPath('/.well-known/oauth-protected-resource'), true);
    assert.equal(isPadApiProxyPath('/.well-known/oauth-protected-resource/api/mcp'), true);
    assert.equal(isPadApiProxyPath('/.well-known/oauth-authorization-server'), true);
    assert.equal(isPadApiProxyPath('/.well-known/oauth-authorization-server/api/mcp'), true);
    assert.equal(isPadApiProxyPath('/.well-known/openid-configuration'), true);
    assert.equal(isPadApiProxyPath('/.well-known/mcp/server-card.json'), true);
    assert.equal(isPadApiProxyPath('/.well-known/mcp.json'), true);
    assert.equal(isPadApiProxyPath('/.well-known/mcp-registry-auth'), true);
    assert.equal(isPadApiProxyPath('/.well-known/apple-app-site-association'), false);
    // Lesson media uploaded through the admin is served by pad, not dist/.
    assert.equal(isPadApiProxyPath('/uploads/public/3f2c.mp4'), true);
    assert.equal(isPadApiProxyPath('/uploads'), false);
  });

  it('forwards /api to PAD_API_UPSTREAM and leaves Learn /readyz alone', async () => {
    const padServer = createServer((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname === '/healthz') {
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ ok: true, origin: 'pad' }));
        return;
      }
      if (pathname === '/api/catalog') {
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ items: [request.headers.host] }));
        return;
      }
      response.writeHead(404);
      response.end('pad-miss');
    });
    padServer.listen(0, '127.0.0.1');
    await once(padServer, 'listening');
    const padAddress = padServer.address();
    assert.ok(padAddress && typeof padAddress === 'object');

    const shellServer = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    shellServer.listen(0, '127.0.0.1');
    await once(shellServer, 'listening');
    const shellAddress = shellServer.address();
    assert.ok(shellAddress && typeof shellAddress === 'object');

    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          PAD_API_UPSTREAM: `http://127.0.0.1:${padAddress.port}`,
        },
        staticPort: shellAddress.port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    const appAddress = appServer.address();
    assert.ok(appAddress && typeof appAddress === 'object');
    const origin = `http://127.0.0.1:${appAddress.port}`;

    try {
      const health = await fetch(`${origin}/api/healthz`);
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { ok: true, origin: 'pad' });

      const catalog = await fetch(`${origin}/api/catalog`);
      assert.equal(catalog.status, 200);
      assert.deepEqual(await catalog.json(), { items: [`127.0.0.1:${padAddress.port}`] });

      const learnReady = await fetch(`${origin}/readyz`);
      const ready = await learnReady.json();
      assert.ok(ready.judge);
      assert.notEqual(ready.origin, 'pad');
      assert.deepEqual(ready.padApi, { configured: true });
    } finally {
      appServer.close();
      shellServer.close();
      padServer.close();
      await Promise.all([
        once(appServer, 'close'),
        once(shellServer, 'close'),
        once(padServer, 'close'),
      ]);
    }
  });

  it('supplies the public Origin only for a same-origin browser room request', async () => {
    const padServer = createServer((request, response) => {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ origin: request.headers.origin ?? null }));
    });
    padServer.listen(0, '127.0.0.1');
    await once(padServer, 'listening');
    const appServer = createServer((request, response) => {
      proxyPadApiRequest(request, response, {
        PAD_API_UPSTREAM: `http://127.0.0.1:${padServer.address().port}`,
      });
    });
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const url = `http://127.0.0.1:${appServer.address().port}/new`;
      const sameOrigin = await fetch(url, {
        headers: { 'Sec-Fetch-Site': 'same-origin', 'X-Forwarded-Proto': 'https' },
      });
      assert.deepEqual(await sameOrigin.json(), {
        origin: `https://127.0.0.1:${appServer.address().port}`,
      });
      const noForwardedProto = await fetch(url, {
        headers: { 'Sec-Fetch-Site': 'same-origin' },
      });
      assert.deepEqual(await noForwardedProto.json(), {
        origin: `https://127.0.0.1:${appServer.address().port}`,
      });
      const crossSite = await fetch(url, {
        headers: { 'Sec-Fetch-Site': 'cross-site', 'X-Forwarded-Proto': 'https' },
      });
      assert.deepEqual(await crossSite.json(), { origin: null });
      const explicit = await fetch(url, {
        headers: {
          Origin: 'https://other.example',
          'Sec-Fetch-Site': 'same-origin',
          'X-Forwarded-Proto': 'https',
        },
      });
      assert.deepEqual(await explicit.json(), { origin: 'https://other.example' });
    } finally {
      appServer.close();
      padServer.close();
      await Promise.all([once(appServer, 'close'), once(padServer, 'close')]);
    }
  });

  it('believes cf-visitor for the forwarded scheme only from the edge that sent the secret', async () => {
    const padServer = createServer((request, response) => {
      response.setHeader('Content-Type', 'application/json');
      response.end(
        JSON.stringify({
          proto: request.headers['x-forwarded-proto'] ?? null,
          origin: request.headers.origin ?? null,
          cfVisitor: request.headers['cf-visitor'] ?? null,
        }),
      );
    });
    padServer.listen(0, '127.0.0.1');
    await once(padServer, 'listening');
    const env = {
      PAD_API_UPSTREAM: `http://127.0.0.1:${padServer.address().port}`,
      EDGE_PROXY_SECRET: 'edge-secret',
    };
    const appServer = createServer((request, response) => {
      proxyPadApiRequest(request, response, env);
    });
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const url = `http://127.0.0.1:${appServer.address().port}/new`;
      const host = `127.0.0.1:${appServer.address().port}`;
      const spoofed = await fetch(url, {
        headers: {
          'Sec-Fetch-Site': 'same-origin',
          'X-Forwarded-Proto': 'https',
          'CF-Visitor': '{"scheme":"http"}',
        },
      });
      assert.deepEqual(await spoofed.json(), {
        proto: 'https',
        origin: `https://${host}`,
        cfVisitor: null,
      });

      const edge = await fetch(url, {
        headers: {
          'Sec-Fetch-Site': 'same-origin',
          'X-Forwarded-Proto': 'https',
          'CF-Visitor': '{"scheme":"http"}',
          'X-LinearBits-Edge-Secret': 'edge-secret',
        },
      });
      assert.deepEqual(await edge.json(), {
        proto: 'http',
        origin: `http://${host}`,
        cfVisitor: '{"scheme":"http"}',
      });

      const junk = await fetch(url, {
        headers: { 'Sec-Fetch-Site': 'same-origin', 'X-Forwarded-Proto': 'gopher' },
      });
      assert.deepEqual(await junk.json(), {
        proto: 'https',
        origin: `https://${host}`,
        cfVisitor: null,
      });
    } finally {
      appServer.close();
      padServer.close();
      await Promise.all([once(appServer, 'close'), once(padServer, 'close')]);
    }
  });

  it('fills in HSTS and nosniff on proxied API answers that lack them', async () => {
    const padServer = createServer((request, response) => {
      if (request.url === '/api/typed') {
        response.writeHead(200, {
          'Content-Type': 'application/json',
          'Strict-Transport-Security': 'max-age=1',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'",
        });
      } else {
        response.writeHead(200, { 'Content-Type': 'application/json' });
      }
      response.end('{}');
    });
    padServer.listen(0, '127.0.0.1');
    await once(padServer, 'listening');
    const env = {
      NODE_ENV: 'production',
      PAD_API_UPSTREAM: `http://127.0.0.1:${padServer.address().port}`,
    };
    const appServer = createServer((request, response) => {
      if (proxyPadApiRequest(request, response, env)) return;
      response.end('plain');
    });
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const origin = `http://127.0.0.1:${appServer.address().port}`;
      const bare = await fetch(`${origin}/api/bare`);
      await bare.arrayBuffer();
      assert.equal(
        bare.headers.get('strict-transport-security'),
        staticSecurityHeaders(env)['Strict-Transport-Security'],
      );
      assert.equal(bare.headers.get('x-content-type-options'), 'nosniff');
      // The API owns its own CSP and framing; the hub's static policy would
      // break JSON consumers and embeds alike.
      assert.equal(bare.headers.get('content-security-policy'), null);
      assert.equal(bare.headers.get('x-frame-options'), null);
      const typed = await fetch(`${origin}/api/typed`);
      await typed.arrayBuffer();
      assert.equal(typed.headers.get('strict-transport-security'), 'max-age=1');
      assert.equal(typed.headers.get('content-security-policy'), "default-src 'none'");
    } finally {
      appServer.close();
      padServer.close();
      await Promise.all([once(appServer, 'close'), once(padServer, 'close')]);
    }
  });

  it('ends the client response when the pad API resets mid-body', async () => {
    const padServer = resettingUpstream();
    padServer.listen(0, '127.0.0.1');
    await once(padServer, 'listening');
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          PAD_API_UPSTREAM: `http://127.0.0.1:${padServer.address().port}`,
        },
        staticPort: 1, // /api requests never reach the static server
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      await assertTruncatedNotHung(`http://127.0.0.1:${appServer.address().port}/api/export`);
    } finally {
      appServer.close();
      padServer.close();
      await Promise.all([once(appServer, 'close'), once(padServer, 'close')]);
    }
  });

  it('cancels upstream work when a visitor leaves before proxy headers arrive', async () => {
    for (const [path, envKey] of [
      ['/api/export', 'PAD_API_UPSTREAM'],
      ['/catalog/scenes/plate.webp', 'CATALOG_UPSTREAM'],
    ]) {
      const seen = Promise.withResolvers();
      const closed = Promise.withResolvers();
      const upstreamServer = createServer((_request, response) => {
        response.once('close', closed.resolve);
        seen.resolve();
        setTimeout(() => {
          if (!response.destroyed) response.end('late');
        }, 100);
      });
      upstreamServer.listen(0, '127.0.0.1');
      await once(upstreamServer, 'listening');
      const env = { [envKey]: `http://127.0.0.1:${upstreamServer.address().port}` };
      const appServer = createServer((request, response) => {
        if (proxyPadApiRequest(request, response, env)) return;
        if (proxyCatalogRequest(request, response, env)) return;
        response.end('alive');
      });
      appServer.listen(0, '127.0.0.1');
      await once(appServer, 'listening');

      try {
        const origin = `http://127.0.0.1:${appServer.address().port}`;
        const controller = new AbortController();
        const pending = fetch(`${origin}${path}`, { signal: controller.signal }).catch(() => null);
        await within(seen.promise, `${path} did not reach upstream`);
        controller.abort();
        await pending;
        await within(closed.promise, `${path} upstream stayed open`);
        const alive = await fetch(`${origin}/still-alive`);
        assert.equal(await alive.text(), 'alive');
      } finally {
        appServer.closeAllConnections();
        upstreamServer.closeAllConnections();
        appServer.close();
        upstreamServer.close();
        await Promise.all([once(appServer, 'close'), once(upstreamServer, 'close')]);
      }
    }
  });

  // The hub is the only hop the API can authenticate. Pad (production) believes
  // X-Forwarded-For only next to the shared edge secret, and believes
  // X-LinearBits-Country on the same terms, so what the hub forwards decides
  // which per-IP limits and which price book the API applies.
  describe('client identity toward the API', () => {
    async function withHub(env, run) {
      const received = [];
      const padServer = createServer((request, response) => {
        received.push({ ...request.headers });
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end('{}');
      });
      padServer.listen(0, '127.0.0.1');
      await once(padServer, 'listening');
      const hub = createServer(
        createPublicRequestHandler({
          env: {
            NODE_ENV: 'production',
            PAD_API_UPSTREAM: `http://127.0.0.1:${padServer.address().port}`,
            ...env,
          },
          staticPort: 1, // /api requests never reach the static server
          codeRunner: () => {},
          trustedJudge: Object.assign(() => {}, {
            configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
          }),
        }),
      );
      hub.listen(0, '127.0.0.1');
      await once(hub, 'listening');
      try {
        await run(`http://127.0.0.1:${hub.address().port}`, received);
      } finally {
        hub.close();
        padServer.close();
        await Promise.all([once(hub, 'close'), once(padServer, 'close')]);
      }
    }

    const visitorClaims = {
      // Railway's ingress appends the real peer on the right; everything to its
      // left is whatever the visitor typed.
      'X-Forwarded-For': '1.1.1.1, 203.0.113.50',
      Forwarded: 'for=6.6.6.6',
      'X-Real-IP': '7.7.7.7',
      'CF-Connecting-IP': '8.8.8.8',
      'X-LinearBits-Edge-Secret': 'visitor-guess',
      'X-LinearBits-Country': 'IN',
      'X-LinearBits-Route-Pattern': 'POST /spoofed',
      Cookie: 'session=abc',
      Authorization: 'Bearer token',
    };
    const spoofable = [
      'forwarded',
      'x-real-ip',
      'cf-connecting-ip',
      'x-linearbits-country',
      'x-linearbits-route-pattern',
    ];

    it('replaces visitor claims with the resolved address and the hub edge secret', async () => {
      await withHub(
        { TRUST_PROXY_HEADERS: 'true', EDGE_PROXY_SECRET: 'shared-edge-secret' },
        async (origin, received) => {
          const response = await fetch(`${origin}/api/learning/progress`, {
            headers: visitorClaims,
          });
          assert.equal(response.status, 200);
          const [headers] = received;
          assert.equal(headers['x-forwarded-for'], '203.0.113.50');
          assert.equal(headers['x-linearbits-edge-secret'], 'shared-edge-secret');
          for (const name of spoofable) assert.equal(headers[name], undefined, name);
          // Only identity is rewritten; the session still reaches the API.
          assert.equal(headers.cookie, 'session=abc');
          assert.equal(headers.authorization, 'Bearer token');
        },
      );
    });

    it('relays the client an authenticated edge Worker vouched for', async () => {
      await withHub(
        { TRUST_PROXY_HEADERS: 'true', EDGE_PROXY_SECRET: 'shared-edge-secret' },
        async (origin, received) => {
          await fetch(`${origin}/api/learning/progress`, {
            headers: {
              'X-LinearBits-Edge-Secret': 'shared-edge-secret',
              'CF-Connecting-IP': '198.51.100.9',
              'X-Forwarded-For': '9.9.9.9, 10.0.0.1',
              'X-LinearBits-Country': 'EG',
            },
          });
          const [headers] = received;
          assert.equal(headers['x-forwarded-for'], '198.51.100.9');
          assert.equal(headers['x-linearbits-edge-secret'], 'shared-edge-secret');
          assert.equal(headers['cf-connecting-ip'], undefined);
          // The Worker's country picks the regional price book; dropping it
          // priced every Access-market visitor on Standard.
          assert.equal(headers['x-linearbits-country'], 'EG');
        },
      );
    });

    it('still drops visitor claims, and sends no secret, when none is configured', async () => {
      await withHub({ TRUST_PROXY_HEADERS: 'true' }, async (origin, received) => {
        await fetch(`${origin}/api/learning/progress`, { headers: visitorClaims });
        const [headers] = received;
        assert.equal(headers['x-forwarded-for'], '203.0.113.50');
        assert.equal(headers['x-linearbits-edge-secret'], undefined);
        for (const name of spoofable) assert.equal(headers[name], undefined, name);
      });
    });

    it('keeps serving, and sends no secret, when the configured one cannot be a header value', async () => {
      // A pasted newline or smart quote makes http.request throw while the request is
      // built, which inside the request listener would take the whole process down.
      for (const secret of ['line1\nline2', 'smart\u2019quote']) {
        await withHub(
          { TRUST_PROXY_HEADERS: 'true', EDGE_PROXY_SECRET: secret },
          async (origin, received) => {
            const response = await fetch(`${origin}/api/learning/progress`, {
              headers: visitorClaims,
            });
            assert.equal(response.status, 200, JSON.stringify(secret));
            const [headers] = received;
            assert.equal(headers['x-forwarded-for'], '203.0.113.50');
            assert.equal(headers['x-linearbits-edge-secret'], undefined);
          },
        );
      }
    });

    it('vouches only for the socket peer when proxy headers are not trusted', async () => {
      await withHub({ EDGE_PROXY_SECRET: 'shared-edge-secret' }, async (origin, received) => {
        await fetch(`${origin}/api/learning/progress`, { headers: visitorClaims });
        const [headers] = received;
        assert.equal(headers['x-forwarded-for'], '127.0.0.1');
        assert.equal(headers['x-linearbits-edge-secret'], 'shared-edge-secret');
        for (const name of spoofable) assert.equal(headers[name], undefined, name);
      });
    });
  });
});

describe('proxy hop-by-hop headers', () => {
  const stubJudge = Object.assign(() => {}, {
    configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
  });

  async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return server.address().port;
  }

  /** Raw request, so the test controls Connection and sees every response header. */
  function rawGet(port, path, headers) {
    return new Promise((resolve, reject) => {
      const request = httpRequest({ host: '127.0.0.1', port, path, headers, agent: false });
      request.once('response', (response) => {
        response.resume();
        response.once('end', () => resolve(response));
      });
      request.once('error', reject);
      request.end();
    });
  }

  it('drops connection-specific fields both ways on the pad API proxy', async () => {
    let seen;
    const pad = createServer((request, response) => {
      seen = request.headers;
      response.writeHead(200, {
        'Content-Type': 'text/plain',
        Connection: 'keep-alive, x-upstream-private',
        'Keep-Alive': 'timeout=99',
        'X-Upstream-Private': 'hop',
        'X-Kept': 'end-to-end',
      });
      response.end('ok');
    });
    const padPort = await listen(pad);
    const app = createServer(
      createPublicRequestHandler({
        env: { NODE_ENV: 'production', PAD_API_UPSTREAM: `http://127.0.0.1:${padPort}` },
        staticPort: 1,
        codeRunner: () => {},
        trustedJudge: stubJudge,
      }),
    );
    const appPort = await listen(app);
    try {
      const response = await rawGet(appPort, '/api/thing', {
        Connection: 'close, x-visitor-private',
        'X-Visitor-Private': 'hop',
        'Proxy-Connection': 'keep-alive',
        TE: 'trailers',
        'X-Visitor-Kept': 'end-to-end',
      });
      assert.equal(response.statusCode, 200);
      assert.equal(response.headers['x-kept'], 'end-to-end');
      assert.equal(response.headers['x-upstream-private'], undefined);
      assert.notEqual(response.headers['keep-alive'], 'timeout=99');
      assert.equal(seen['x-visitor-kept'], 'end-to-end');
      assert.equal(seen['x-visitor-private'], undefined);
      assert.equal(seen['proxy-connection'], undefined);
      assert.equal(seen.te, undefined);
    } finally {
      app.close();
      pad.close();
      await Promise.all([once(app, 'close'), once(pad, 'close')]);
    }
  });

  it('does not relay the static server keep-alive terms to the visitor', async () => {
    const staticServer = createServer((_request, response) => {
      response.writeHead(200, {
        'Content-Type': 'image/png',
        Connection: 'keep-alive',
        'Keep-Alive': 'timeout=99',
      });
      response.end('png');
    });
    const staticPort = await listen(staticServer);
    const app = createServer(
      createPublicRequestHandler({
        env: { NODE_ENV: 'production' },
        staticPort,
        codeRunner: () => {},
        trustedJudge: stubJudge,
      }),
    );
    const appPort = await listen(app);
    try {
      const response = await rawGet(appPort, '/logo.png', { Connection: 'close' });
      assert.equal(response.statusCode, 200);
      assert.notEqual(response.headers['keep-alive'], 'timeout=99');
    } finally {
      app.close();
      staticServer.close();
      await Promise.all([once(app, 'close'), once(staticServer, 'close')]);
    }
  });
});

describe('public pipeline environment', () => {
  it('serves the SPA shell and static files with the handler env security policy', async () => {
    const staticServer = createServer((request, response) => {
      if (request.url === '/index.html') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><html><head></head><body><div id="root"></div></body></html>');
        return;
      }
      response.writeHead(200, { 'Content-Type': 'text/plain' });
      response.end('file');
    });
    staticServer.listen(0, '127.0.0.1');
    await once(staticServer, 'listening');
    const env = { NODE_ENV: 'production', CONTENT_SECURITY_POLICY: "default-src 'none'" };
    const app = createServer(
      createPublicRequestHandler({
        env,
        staticPort: staticServer.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, { configurationStatus: () => ({}) }),
      }),
    );
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    const origin = `http://127.0.0.1:${app.address().port}`;
    try {
      for (const path of ['/', '/learn', '/robots.txt']) {
        const response = await fetch(`${origin}${path}`);
        await response.arrayBuffer();
        assert.equal(
          response.headers.get('content-security-policy'),
          "default-src 'none'",
          `${path} used process.env instead of the handler env`,
        );
      }
    } finally {
      app.close();
      staticServer.close();
      await Promise.all([once(app, 'close'), once(staticServer, 'close')]);
    }
  });

  it('answers an unparseable absolute-form target with 400 instead of throwing', async () => {
    const app = createServer(
      createPublicRequestHandler({
        env: { NODE_ENV: 'production' },
        staticPort: 1,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, { configurationStatus: () => ({}) }),
      }),
    );
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    try {
      const socket = netConnect(app.address().port, '127.0.0.1');
      socket.write('GET http://[::1/healthz HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n');
      let raw = '';
      socket.on('data', (chunk) => (raw += chunk));
      await within(once(socket, 'end'), 'no answer');
      assert.match(raw, /^HTTP\/1\.1 400 /);
    } finally {
      app.close();
      await once(app, 'close');
    }
  });
});

describe('public server shutdown', () => {
  it('closes idle keep-alive and bridged WebSocket connections instead of waiting on them', async () => {
    const pad = await fakeWebSocketUpstream();
    const { server, port } = await listenPublicServer((_request, response) => response.end('ok'), {
      PAD_API_UPSTREAM: pad.origin,
    });
    try {
      const keepAlive = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(await keepAlive.text(), 'ok');
      const tunnel = await openWebSocket(port, '/ws');
      assert.equal(tunnel.upgraded, true);
      const tunnelClosed = once(tunnel.socket, 'close');
      await within(closePublicServer(server, { graceMs: 5_000 }), 'server.close never finished');
      await within(tunnelClosed, 'the WebSocket was left open');
    } finally {
      await pad.close();
    }
  });

  it('gives in-flight requests the longest proxied API budget, not the old 10 s', () => {
    // The Pad API grants uploads, account export/closure and the Jobs
    // notification stream 75 s (storageRouteTimeout in
    // backend/internal/transport/http/server.go); every browser call to it
    // passes through this hub.
    assert.ok(SHUTDOWN_GRACE_MS >= 75_000, `grace ${SHUTDOWN_GRACE_MS} ms`);
    assert.ok(SHUTDOWN_GRACE_MS < PAD_API_UPSTREAM_IDLE_MS);
  });

  it('cuts a WebSocket at once but lets an in-flight request finish on the default grace', async () => {
    const pad = await fakeWebSocketUpstream();
    let answer;
    const answered = new Promise((resolve) => (answer = resolve));
    const { server, port } = await listenPublicServer(
      (_request, response) => {
        void answered.then(() => response.end('done'));
      },
      { PAD_API_UPSTREAM: pad.origin },
    );
    try {
      const tunnel = await openWebSocket(port, '/ws');
      assert.equal(tunnel.upgraded, true);
      const tunnelClosed = once(tunnel.socket, 'close');
      const pending = fetch(`http://127.0.0.1:${port}/slow`);
      await sleep(50);
      const closed = closePublicServer(server);
      await within(tunnelClosed, 'the WebSocket waited on the request grace');
      let settled = false;
      void pending.then(
        () => (settled = true),
        () => (settled = true),
      );
      await sleep(300);
      assert.equal(settled, false, 'the in-flight request was cut before its grace');
      answer();
      const response = await within(pending, 'the in-flight request never finished');
      assert.equal(await response.text(), 'done');
      await within(closed, 'server.close never finished');
    } finally {
      answer();
      await pad.close();
    }
  });

  it('cuts a request still running when the grace period ends', async () => {
    const { server, port } = await listenPublicServer(() => {
      // Never answers, like a stalled upstream.
    });
    const pending = fetch(`http://127.0.0.1:${port}/slow`).catch((error) => error);
    await sleep(50);
    await within(closePublicServer(server, { graceMs: 100 }), 'grace period was not enforced');
    assert.ok((await pending) instanceof Error);
  });

  it('delivers a response that ended but is still flushing to a slow reader', async () => {
    // Bigger than the socket buffers on both ends, so most of it is still
    // queued in the hub when the handler calls end().
    const body = Buffer.alloc(16 * 1024 * 1024, 0x61);
    let ended;
    const responseEnded = new Promise((resolve) => (ended = resolve));
    const { server, port } = await listenPublicServer((_request, response) => {
      response.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(body.length),
      });
      response.end(body);
      ended();
    });
    const socket = netConnect(port, '127.0.0.1');
    socket.on('error', () => {});
    await once(socket, 'connect');
    socket.pause();
    socket.write('GET /export HTTP/1.1\r\nHost: hub\r\nConnection: keep-alive\r\n\r\n');
    await within(responseEnded, 'the handler never answered');
    const closed = closePublicServer(server, { graceMs: 10_000 });
    // Several idle sweeps run while the reader is stalled.
    await sleep(400);
    const chunks = [];
    socket.on('data', (chunk) => chunks.push(chunk));
    socket.resume();
    // The sweep closes the connection once the last byte is out.
    await within(once(socket, 'close'), 'the drained connection was never closed');
    const raw = Buffer.concat(chunks);
    const split = raw.indexOf('\r\n\r\n');
    assert.ok(split > 0, 'no response head arrived');
    assert.equal(raw.length - split - 4, body.length, 'the response was cut short');
    socket.destroy();
    await within(closed, 'server.close never finished');
  });
});

describe('process shutdown kinds', () => {
  function recorder() {
    const calls = { close: [], timers: [], exits: [], staticStops: 0 };
    let finishClose;
    const shutdown = createShutdown({
      server: { name: 'hub' },
      stopStatic: () => {
        calls.staticStops += 1;
      },
      close: (_server, { graceMs }) => {
        calls.close.push(graceMs);
        return new Promise((resolve) => (finishClose = resolve));
      },
      schedule: (callback, ms) => {
        calls.timers.push({ callback, ms });
        return { unref() {} };
      },
      exit: () => calls.exits.push('exit'),
    });
    return { calls, shutdown, finishClose: () => finishClose() };
  }

  it('drains a deploy signal for the full proxied API grace, with no forced exit', async () => {
    const { calls, shutdown, finishClose } = recorder();
    shutdown('signal');
    shutdown('signal');
    assert.deepEqual(calls.close, [SHUTDOWN_GRACE_MS]);
    assert.equal(SHUTDOWN_GRACE_MS, 80_000);
    assert.deepEqual(calls.timers, []);
    finishClose();
    await sleep(0);
    assert.equal(calls.staticStops, 1);
  });

  it('gives a crash or a dead static server a short grace and a forced exit', () => {
    const { calls, shutdown } = recorder();
    shutdown('failure');
    assert.deepEqual(calls.close, [FAILURE_SHUTDOWN_GRACE_MS]);
    assert.equal(FAILURE_SHUTDOWN_GRACE_MS, 10_000);
    assert.equal(calls.timers.length, 1);
    assert.equal(calls.timers[0].ms, FAILURE_SHUTDOWN_GRACE_MS + 1_000);
    calls.timers[0].callback();
    assert.deepEqual(calls.exits, ['exit']);
  });

  it('cuts a deploy drain short when the process fails during it', () => {
    const { calls, shutdown } = recorder();
    shutdown('signal');
    shutdown('failure');
    shutdown('failure');
    assert.deepEqual(calls.close, [SHUTDOWN_GRACE_MS]);
    assert.equal(calls.timers.length, 1);
    assert.equal(calls.timers[0].ms, FAILURE_SHUTDOWN_GRACE_MS + 1_000);
  });
});

describe('client address trust warnings', () => {
  const behindPad = {
    NODE_ENV: 'production',
    PAD_API_UPSTREAM: 'http://backend.railway.internal:8080',
  };

  it('stays silent outside production', () => {
    assert.deepEqual(clientIpTrustWarnings({}), []);
    assert.deepEqual(clientIpTrustWarnings({ PAD_API_UPSTREAM: behindPad.PAD_API_UPSTREAM }), []);
  });

  it('names both settings when production proxies the API without them', () => {
    const warnings = clientIpTrustWarnings(behindPad);
    assert.equal(warnings.length, 2);
    assert.match(warnings[0], /TRUST_PROXY_HEADERS/);
    assert.match(warnings[1], /EDGE_PROXY_SECRET/);
    assert.deepEqual(
      clientIpTrustWarnings({ RAILWAY_ENVIRONMENT_ID: 'env', ...behindPad }),
      warnings,
    );
  });

  it('is silent once both settings are present, and asks only for what is missing', () => {
    assert.deepEqual(
      clientIpTrustWarnings({
        ...behindPad,
        TRUST_PROXY_HEADERS: 'true',
        EDGE_PROXY_SECRET: 'shared-edge-secret',
      }),
      [],
    );
    const secretOnly = clientIpTrustWarnings({ ...behindPad, EDGE_PROXY_SECRET: 'secret' });
    assert.equal(secretOnly.length, 1);
    assert.match(secretOnly[0], /TRUST_PROXY_HEADERS/);
    const trustOnly = clientIpTrustWarnings({ ...behindPad, TRUST_PROXY_HEADERS: '1' });
    assert.equal(trustOnly.length, 1);
    assert.match(trustOnly[0], /EDGE_PROXY_SECRET/);
  });

  it('says so when the secret is set but cannot travel in a header', () => {
    for (const secret of ['line1\nline2', 'smart\u2019quote']) {
      const warnings = clientIpTrustWarnings({
        ...behindPad,
        TRUST_PROXY_HEADERS: 'true',
        EDGE_PROXY_SECRET: secret,
      });
      assert.equal(warnings.length, 1, JSON.stringify(secret));
      assert.match(warnings[0], /EDGE_PROXY_SECRET/);
      assert.match(warnings[0], /header/);
      assert.ok(!warnings[0].includes(secret), 'a warning never prints the secret');
    }
  });

  it('only wants the secret when the hub forwards to the API', () => {
    const warnings = clientIpTrustWarnings({ NODE_ENV: 'production' });
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /TRUST_PROXY_HEADERS/);
  });

  it('uses the same rule as the resolver: exactly "true" or "1" turns trust on', () => {
    for (const value of ['TRUE', 'yes', ' true ', '']) {
      const warnings = clientIpTrustWarnings({
        ...behindPad,
        EDGE_PROXY_SECRET: 'secret',
        TRUST_PROXY_HEADERS: value,
      });
      assert.equal(warnings.length, 1, JSON.stringify(value));
    }
  });

  it('fails /readyz but not /healthz when the pad API upstream is missing', async () => {
    const shellServer = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    shellServer.listen(0, '127.0.0.1');
    await once(shellServer, 'listening');
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          PAD_API_UPSTREAM: 'https://api.linearbits.com',
          CODE_RUNNER_URL: 'https://runner.example/api/v2',
          CODE_RUNNER_AUTH_TOKEN: 'secret',
          RUNNER_SESSION_SECRET: 'session-secret',
        },
        staticPort: shellServer.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 5 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const origin = `http://127.0.0.1:${appServer.address().port}`;
      const ready = await fetch(`${origin}/readyz`);
      assert.equal(ready.status, 503);
      const state = await ready.json();
      assert.equal(state.ok, false);
      assert.deepEqual(state.padApi, { configured: false });
      const live = await fetch(`${origin}/healthz`);
      assert.equal(live.status, 200, 'liveness never depends on the upstream');
      assert.equal((await live.json()).ok, true);
    } finally {
      appServer.close();
      shellServer.close();
      await Promise.all([once(appServer, 'close'), once(shellServer, 'close')]);
    }
  });

  it('shares one Pad probe across a burst of single-unit readiness requests during an outage', async () => {
    let shellReads = 0;
    let padReads = 0;
    const shellServer = createServer((_request, response) => {
      shellReads += 1;
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    const padServer = createServer((_request, response) => {
      padReads += 1;
      setTimeout(() => response.writeHead(503).end(), 30);
    });
    shellServer.listen(0, '127.0.0.1');
    padServer.listen(0, '127.0.0.1');
    await Promise.all([once(shellServer, 'listening'), once(padServer, 'listening')]);
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          SINGLE_UNIT: 'true',
          PAD_API_UPSTREAM: `http://127.0.0.1:${padServer.address().port}`,
        },
        staticPort: shellServer.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const origin = `http://127.0.0.1:${appServer.address().port}`;
      const results = await Promise.all(
        Array.from({ length: 12 }, async () => {
          const readiness = await fetch(`${origin}/readyz`);
          assert.equal(readiness.status, 503);
          return readiness.json();
        }),
      );
      assert.ok(results.every((result) => result.padApi.healthy === false));
      assert.equal((await fetch(`${origin}/readyz`)).status, 503);
      assert.equal((await fetch(`${origin}/healthz`)).status, 200);
      assert.equal(shellReads, 1);
      assert.equal(padReads, 1);
    } finally {
      const servers = [appServer, shellServer, padServer];
      await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
    }
  });

  it('never fails readiness: Railway deploys on /readyz', async () => {
    const shellServer = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    shellServer.listen(0, '127.0.0.1');
    await once(shellServer, 'listening');
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          ...behindPad,
          CODE_RUNNER_URL: 'https://runner.example/api/v2',
          CODE_RUNNER_AUTH_TOKEN: 'secret',
          RUNNER_SESSION_SECRET: 'session-secret',
        },
        staticPort: shellServer.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 5 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const ready = await fetch(`http://127.0.0.1:${appServer.address().port}/readyz`);
      assert.equal(ready.status, 200);
      assert.equal((await ready.json()).ok, true);
    } finally {
      appServer.close();
      shellServer.close();
      await Promise.all([once(appServer, 'close'), once(shellServer, 'close')]);
    }
  });
});

describe('same-origin catalog proxy', () => {
  it('forwards hashed catalog objects and refuses a loop back at this hub', () => {
    assert.equal(
      isCatalogProxyPath(
        '/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.a358a86ed0ea.webp',
      ),
      true,
    );
    assert.equal(isCatalogProxyPath('/catalog/'), false);
    assert.equal(isCatalogProxyPath('/catalog'), false);
    // Width derivatives ship in dist beside the full plate; the CDN has the full
    // plate only, so proxying a derivative 404s it.
    assert.equal(
      isCatalogProxyPath(
        '/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.a358a86ed0ea.w800.webp',
      ),
      false,
    );
    assert.equal(
      isCatalogProxyPath(
        '/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.a358a86ed0ea.w800.avif',
      ),
      false,
    );
    assert.equal(isCatalogProxyPath('/catalog/scenes/draw800.webp'), true);
    assert.equal(isCatalogProxyPath('/api/catalog'), false);
    assert.equal(catalogUpstreamOrigin({}), null);
    assert.equal(catalogUpstreamOrigin({ RAILWAY_PROJECT_ID: 'fork-project' }), null);
    assert.equal(
      catalogUpstreamOrigin({ CATALOG_UPSTREAM: 'https://catalog.example.workers.dev' }).hostname,
      'catalog.example.workers.dev',
    );
    assert.equal(
      catalogUpstreamOrigin({ CATALOG_UPSTREAM: 'https://assets.linearbits.com' }),
      null,
    );
    assert.equal(
      catalogUpstreamOrigin(
        { CATALOG_UPSTREAM: 'https://assets.linearbits.com' },
        { allowedPublicOrigin: 'https://assets.linearbits.com' },
      ).hostname,
      'assets.linearbits.com',
    );
    assert.equal(catalogUpstreamOrigin({ CATALOG_UPSTREAM: 'https://linearbits.com' }), null);
  });

  it('allows the dedicated catalog Worker only for catalog requests and never as the hub', () => {
    const origin = 'https://catalog-origin.linearbits.com';
    const env = { CATALOG_UPSTREAM: origin, PUBLIC_CANONICAL_ORIGIN: 'https://linearbits.com' };
    assert.equal(catalogUpstreamOrigin(env)?.origin, origin);
    assert.equal(padApiUpstreamRejection({ ...env, PAD_API_UPSTREAM: origin }), 'public-host');
    assert.equal(catalogUpstreamOrigin({ ...env, PUBLIC_CANONICAL_ORIGIN: origin }), null);
    assert.equal(catalogUpstreamOrigin({ ...env, VITE_PUBLIC_APP_URL: origin }), null);
    for (const upstream of [
      'https://www.linearbits.com',
      'https://assets.linearbits.com',
      'https://catalog-origin.linearbits.com:444',
      'https://other.linearbits.com',
      'http://catalog-origin.linearbits.com',
      `${origin}/catalog/`,
    ]) {
      assert.equal(catalogUpstreamOrigin({ ...env, CATALOG_UPSTREAM: upstream }), null);
    }
  });

  it('forwards GET /catalog to CATALOG_UPSTREAM', async () => {
    let forwardedPath = '';
    const catalogServer = createServer((request, response) => {
      forwardedPath = request.url ?? '';
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      if (pathname.endsWith('.webp')) {
        response.writeHead(200, {
          'Content-Type': 'image/webp',
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        response.end('RIFF');
        return;
      }
      response.writeHead(404);
      response.end('miss');
    });
    catalogServer.listen(0, '127.0.0.1');
    await once(catalogServer, 'listening');
    const catalogAddress = catalogServer.address();
    assert.ok(catalogAddress && typeof catalogAddress === 'object');

    const shellServer = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    shellServer.listen(0, '127.0.0.1');
    await once(shellServer, 'listening');
    const shellAddress = shellServer.address();
    assert.ok(shellAddress && typeof shellAddress === 'object');

    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          CATALOG_UPSTREAM: `http://127.0.0.1:${catalogAddress.port}`,
        },
        staticPort: shellAddress.port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    const appAddress = appServer.address();
    assert.ok(appAddress && typeof appAddress === 'object');
    const origin = `http://127.0.0.1:${appAddress.port}`;

    try {
      const image = await fetch(
        `${origin}/catalog/pattern-verse/city-cast/portraits/h.33fbe10d4073.webp?w=512`,
      );
      assert.equal(image.status, 200);
      assert.equal(image.headers.get('content-type'), 'image/webp');
      assert.equal(await image.text(), 'RIFF');
      assert.equal(
        forwardedPath,
        '/catalog/pattern-verse/city-cast/portraits/h.33fbe10d4073.webp?w=512',
      );

      const missing = await fetch(`${origin}/catalog/does-not-exist.bin`);
      assert.equal(missing.status, 404);
    } finally {
      appServer.close();
      shellServer.close();
      catalogServer.close();
      await Promise.all([
        once(appServer, 'close'),
        once(shellServer, 'close'),
        once(catalogServer, 'close'),
      ]);
    }
  });

  it('restores byte ranges when a static catalog origin returns a whole video', async () => {
    const video = Buffer.from('0123456789');
    let stagedVideo;
    const catalogServer = createServer((request, response) => {
      response.writeHead(200, {
        'Content-Type': 'video/mp4',
        'Content-Length': String(video.length),
        ETag: '"video"',
      });
      if (request.url?.endsWith('?stream=1')) {
        stagedVideo = response;
        response.write(video.subarray(0, 3));
        return;
      }
      response.end(video);
    });
    catalogServer.listen(0, '127.0.0.1');
    await once(catalogServer, 'listening');
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          CATALOG_UPSTREAM: `http://127.0.0.1:${catalogServer.address().port}`,
        },
        staticPort: 1,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    const url = `http://127.0.0.1:${appServer.address().port}/catalog/scenes/video.1234.mp4`;
    try {
      const whole = await fetch(url);
      assert.equal(whole.headers.get('accept-ranges'), 'bytes');
      assert.equal(await whole.text(), '0123456789');

      const middle = await fetch(`${url}?stream=1`, {
        headers: { Range: 'bytes=2-4' },
        signal: AbortSignal.timeout(2_500),
      });
      assert.equal(middle.status, 206);
      assert.equal(middle.headers.get('content-range'), 'bytes 2-4/10');
      stagedVideo.write(video.subarray(3, 5));
      assert.equal(await middle.text(), '234');
      stagedVideo.end(video.subarray(5));

      const suffix = await fetch(url, { headers: { Range: 'bytes=-3' } });
      assert.equal(suffix.status, 206);
      assert.equal(await suffix.text(), '789');

      const missing = await fetch(url, { headers: { Range: 'bytes=50-' } });
      assert.equal(missing.status, 416);
      assert.equal(missing.headers.get('content-range'), 'bytes */10');

      const changed = await fetch(url, {
        headers: { Range: 'bytes=2-4', 'If-Range': '"other"' },
      });
      assert.equal(changed.status, 200);
      assert.equal(await changed.text(), '0123456789');
    } finally {
      stagedVideo?.end();
      appServer.close();
      catalogServer.close();
      await Promise.all([once(appServer, 'close'), once(catalogServer, 'close')]);
    }
  });

  it('sends the assets origin only what a public object needs, and keeps its cookies out', async () => {
    const received = [];
    const catalogServer = createServer((request, response) => {
      received.push({ ...request.headers });
      response.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*',
        ETag: '"plate"',
        'Set-Cookie': 'tracker=1; Path=/',
      });
      response.end('<svg xmlns="http://www.w3.org/2000/svg"/>');
    });
    catalogServer.listen(0, '127.0.0.1');
    await once(catalogServer, 'listening');
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          CATALOG_UPSTREAM: `http://127.0.0.1:${catalogServer.address().port}`,
        },
        staticPort: 1, // /catalog requests never reach the static server
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const response = await fetch(
        `http://127.0.0.1:${appServer.address().port}/catalog/scenes/plate.svg`,
        {
          headers: {
            // The session is host-only on this hub, so the browser attaches it to
            // every <img>; none of it belongs at the CDN.
            Cookie: 'session=abc',
            Authorization: 'Bearer token',
            Referer: 'https://linearbits.com/learn/problems/two-sum-sorted',
            Origin: 'https://linearbits.com',
            'X-Forwarded-For': '203.0.113.7',
            'X-LinearBits-Edge-Secret': 'visitor-guess',
            Accept: 'image/svg+xml',
            'If-None-Match': '"plate"',
            Range: 'bytes=0-9',
            'User-Agent': 'plate-test',
          },
        },
      );
      await response.arrayBuffer();

      const [headers] = received;
      for (const name of [
        'cookie',
        'authorization',
        'referer',
        'origin',
        'x-forwarded-for',
        'x-linearbits-edge-secret',
      ]) {
        assert.equal(headers[name], undefined, name);
      }
      assert.equal(headers.accept, 'image/svg+xml');
      assert.equal(headers['if-none-match'], '"plate"');
      assert.equal(headers.range, 'bytes=0-9');
      assert.equal(headers['user-agent'], 'plate-test');
      assert.match(headers.host, /^127\.0\.0\.1:\d+$/);

      assert.equal(response.headers.get('set-cookie'), null);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      // An SVG is a document: same-origin with the app it could run script, so
      // it is relayed sandboxed and inert.
      assert.equal(response.headers.get('content-security-policy'), "sandbox; default-src 'none'");
      assert.equal(response.headers.get('content-type'), 'image/svg+xml');
      assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
      assert.equal(response.headers.get('access-control-allow-origin'), '*');
      assert.equal(response.headers.get('etag'), '"plate"');
    } finally {
      appServer.close();
      catalogServer.close();
      await Promise.all([once(appServer, 'close'), once(catalogServer, 'close')]);
    }
  });

  it('sandboxes everything but raster images, fonts and JSON', async () => {
    for (const safe of [
      'image/png',
      'image/jpeg',
      'image/webp; charset=binary',
      'image/gif',
      'image/avif',
      'font/woff2',
      'application/json',
    ]) {
      assert.equal(catalogResponseNeedsSandbox(safe), false, safe);
    }
    for (const unsafe of [
      'image/svg+xml',
      'text/html; charset=utf-8',
      '',
      undefined,
      'application/xml',
    ]) {
      assert.equal(catalogResponseNeedsSandbox(unsafe), true, String(unsafe));
    }
    const catalogServer = createServer((request, response) => {
      if (request.url?.endsWith('.webp')) {
        response.writeHead(200, { 'Content-Type': 'image/webp' });
      } else {
        // No content-type at all: the browser would sniff, and nosniff alone
        // leaves an HTML body renderable as a navigation.
        response.writeHead(200);
      }
      response.end('<html><script>alert(1)</script></html>');
    });
    catalogServer.listen(0, '127.0.0.1');
    await once(catalogServer, 'listening');
    const env = {
      NODE_ENV: 'production',
      CATALOG_UPSTREAM: `http://127.0.0.1:${catalogServer.address().port}`,
    };
    const appServer = createServer((request, response) => {
      if (proxyCatalogRequest(request, response, env)) return;
      response.end('plain');
    });
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      const origin = `http://127.0.0.1:${appServer.address().port}`;
      const untyped = await fetch(`${origin}/catalog/scenes/plate.bin`);
      await untyped.arrayBuffer();
      assert.equal(untyped.headers.get('content-security-policy'), "sandbox; default-src 'none'");
      assert.equal(untyped.headers.get('x-content-type-options'), 'nosniff');
      const raster = await fetch(`${origin}/catalog/scenes/plate.webp`);
      await raster.arrayBuffer();
      assert.equal(raster.headers.get('content-security-policy'), null);
      assert.equal(raster.headers.get('x-content-type-options'), 'nosniff');
    } finally {
      appServer.close();
      catalogServer.close();
      await Promise.all([once(appServer, 'close'), once(catalogServer, 'close')]);
    }
  });

  it('ends the client response when the catalog origin resets mid-body', async () => {
    const catalogServer = resettingUpstream();
    catalogServer.listen(0, '127.0.0.1');
    await once(catalogServer, 'listening');
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          CATALOG_UPSTREAM: `http://127.0.0.1:${catalogServer.address().port}`,
        },
        staticPort: 1, // /catalog requests never reach the static server
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    try {
      await assertTruncatedNotHung(
        `http://127.0.0.1:${appServer.address().port}/catalog/scenes/plate.webp`,
      );
    } finally {
      appServer.close();
      catalogServer.close();
      await Promise.all([once(appServer, 'close'), once(catalogServer, 'close')]);
    }
  });
});

describe('files that ship in dist/ beside the upstream proxies', () => {
  it('answers shipped files from static and still forwards what the upstreams own', async () => {
    const hits = { catalog: [], pad: [], static: [] };
    const track = (name, handler) =>
      createServer((request, response) => {
        hits[name].push(request.url);
        handler(request, response);
      });
    // R2 holds full plates only; pad knows one well-known path.
    const catalogServer = track('catalog', (request, response) => {
      response.writeHead(request.url.endsWith('.w800.webp') ? 404 : 200, {
        'Content-Type': 'image/webp',
      });
      response.end('CDN-PLATE');
    });
    const padServer = track('pad', (request, response) => {
      const jwks = request.url === '/.well-known/linearbits-credential-jwks.json';
      response.writeHead(jwks ? 200 : 404, { 'Content-Type': 'application/json' });
      response.end(jwks ? '{"keys":[]}' : '{"error":"not found"}');
    });
    const staticServer = track('static', (request, response) => {
      response.writeHead(200, {
        ...(request.url.endsWith('.avif')
          ? {}
          : { 'Content-Type': request.url.endsWith('.txt') ? 'text/plain' : 'image/webp' }),
      });
      response.end('SHIPPED-FILE');
    });
    for (const server of [catalogServer, padServer, staticServer]) {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
    }
    const appServer = createServer(
      createPublicRequestHandler({
        env: {
          NODE_ENV: 'production',
          CATALOG_UPSTREAM: `http://127.0.0.1:${catalogServer.address().port}`,
          PAD_API_UPSTREAM: `http://127.0.0.1:${padServer.address().port}`,
        },
        staticPort: staticServer.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    const origin = `http://127.0.0.1:${appServer.address().port}`;
    const plate =
      '/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.a358a86ed0ea';

    try {
      const derivative = await fetch(`${origin}${plate}.w800.webp`);
      assert.equal(derivative.status, 200);
      assert.equal(await derivative.text(), 'SHIPPED-FILE');
      const avifDerivative = await fetch(`${origin}${plate}.w800.avif`);
      assert.equal(avifDerivative.status, 200);
      assert.equal(avifDerivative.headers.get('content-type'), 'image/avif');
      assert.equal(await avifDerivative.text(), 'SHIPPED-FILE');
      const security = await fetch(`${origin}/.well-known/security.txt`);
      assert.equal(security.status, 200);
      assert.equal(await security.text(), 'SHIPPED-FILE');
      assert.deepEqual(hits.catalog, []);
      assert.deepEqual(hits.pad, []);

      const fullPlate = await fetch(`${origin}${plate}.webp`);
      assert.equal(await fullPlate.text(), 'CDN-PLATE');
      const jwks = await fetch(`${origin}/.well-known/linearbits-credential-jwks.json`);
      assert.deepEqual(await jwks.json(), { keys: [] });
      assert.deepEqual(hits.catalog, [`${plate}.webp`]);
      assert.deepEqual(hits.pad, ['/.well-known/linearbits-credential-jwks.json']);
      assert.deepEqual(hits.static, [
        `${plate}.w800.webp`,
        `${plate}.w800.avif`,
        '/.well-known/security.txt',
      ]);
    } finally {
      appServer.close();
      catalogServer.close();
      padServer.close();
      staticServer.close();
      await Promise.all(
        [appServer, catalogServer, padServer, staticServer].map((server) => once(server, 'close')),
      );
    }
  });

  it('serves a bundled plate after an upstream miss or with a local-only catalog', async () => {
    const plate = '/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/plate.webp';
    let upstreamRequests = 0;
    const catalogServer = createServer((_request, response) => {
      ++upstreamRequests;
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('miss');
    });
    const staticServer = createServer((request, response) => {
      if (request.url === plate) {
        response.writeHead(200, { 'Content-Type': 'image/webp' });
        response.end('SHIPPED-PLATE');
        return;
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><div id="root"></div>');
    });
    catalogServer.listen(0, '127.0.0.1');
    staticServer.listen(0, '127.0.0.1');
    await Promise.all([once(catalogServer, 'listening'), once(staticServer, 'listening')]);
    const env = {
      NODE_ENV: 'production',
      CATALOG_UPSTREAM: `http://127.0.0.1:${catalogServer.address().port}`,
    };
    const appServer = createServer(
      createPublicRequestHandler({
        env,
        staticPort: staticServer.address().port,
        codeRunner: () => {},
        trustedJudge: Object.assign(() => {}, {
          configurationStatus: () => ({ configured: true, status: 'ok', problemCount: 1 }),
        }),
      }),
    );
    appServer.listen(0, '127.0.0.1');
    await once(appServer, 'listening');
    const origin = `http://127.0.0.1:${appServer.address().port}`;
    try {
      const shipped = await fetch(`${origin}${plate}`);
      assert.equal(shipped.status, 200);
      assert.equal(shipped.headers.get('content-type'), 'image/webp');
      assert.equal(await shipped.text(), 'SHIPPED-PLATE');

      const missing = await fetch(`${origin}/catalog/does-not-exist.bin`);
      assert.equal(missing.status, 404);
      assert.equal(missing.headers.get('content-type')?.includes('text/html'), false);
      assert.notEqual(await missing.text(), '<!doctype html><div id="root"></div>');
      assert.equal(upstreamRequests, 2);

      delete env.CATALOG_UPSTREAM;
      const bundled = await fetch(`${origin}${plate}`, { method: 'HEAD' });
      assert.equal(bundled.status, 200);
      assert.equal(bundled.headers.get('content-type'), 'image/webp');
      const localMiss = await fetch(`${origin}/catalog/does-not-exist.bin`);
      assert.equal(localMiss.status, 404);
      assert.equal(await localMiss.text(), 'Not found.');
      assert.equal(upstreamRequests, 2);
    } finally {
      appServer.close();
      catalogServer.close();
      staticServer.close();
      await Promise.all(
        [appServer, catalogServer, staticServer].map((server) => once(server, 'close')),
      );
    }
  });
});

describe('single-use run tokens', () => {
  it('refuses a replay up to and including the millisecond the token expires', () => {
    let at = 1_000;
    const consume = createRunTokenConsumer({ now: () => at, ttlMs: 1_000 });
    assert.equal(consume('n1', 2_000), true);
    at = 1_999;
    assert.equal(consume('n1', 2_000), false);
    at = 2_000; // verifyRunnerToken still accepts the token here
    assert.equal(consume('n1', 2_000), false);
    at = 2_001; // the token itself is expired by now
    assert.equal(consume('n1', 2_000), true);
  });

  it('refuses a token minted before this process booted, so a restart cannot replay it', () => {
    const ttlMs = 300_000;
    const bootedAt = 10_000_000;
    const consume = createRunTokenConsumer({ now: () => bootedAt, ttlMs });
    assert.equal(consume('before-boot', bootedAt - 60_000 + ttlMs), false);
    assert.equal(consume('skewed-clock', bootedAt - 1_000 + ttlMs), true);
    assert.equal(consume('after-boot', bootedAt + 5 + ttlMs), true);
  });

  it('accepts exactly the minted signature, not a padded spelling of it', () => {
    const { token } = mintRunnerToken('session-secret');
    assert.equal(verifyRunnerToken('session-secret', token), true);
    // Buffer.from(hex) drops a trailing odd nibble, so `<sig>0` used to decode
    // to the same 32 bytes and verify.
    assert.equal(verifyRunnerToken('session-secret', `${token}0`), false);
    assert.equal(verifyRunnerToken('session-secret', `${token}00`), false);
  });
});

describe('code runner rate limit identity', () => {
  it('keys the per-client limit with the handler env, not process.env', async () => {
    assert.equal(process.env.TRUST_PROXY_HEADERS, undefined, 'test needs a clean process env');
    const handler = createCodeRunnerHandler({
      env: {
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'runner-token',
        RUNNER_SESSION_SECRET: 'session-secret',
        TRUST_PROXY_HEADERS: 'true',
        RUNNER_REQUIRE_SAME_ORIGIN: 'false',
        CODE_RUNNER_RATE_LIMIT_MAX: '1',
      },
      fetchImpl: async () => Response.json({ run: { stdout: 'ok', code: 0 } }),
    });
    const server = createServer((request, response) => void handler(request, response));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const send = (forwardedFor) => {
      const { token } = mintRunnerToken('session-secret');
      return fetch(`http://127.0.0.1:${server.address().port}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': forwardedFor,
          'X-Run-Token': token,
        },
        body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
      });
    };
    try {
      // Two visitors behind the trusted proxy are two buckets. Keyed on the
      // socket (process.env has no TRUST_PROXY_HEADERS), the second was a 429.
      assert.equal((await send('203.0.113.1')).status, 200);
      assert.equal((await send('203.0.113.2')).status, 200);
      assert.equal((await send('203.0.113.1')).status, 429);
    } finally {
      server.close();
      await once(server, 'close');
    }
  });
});

// ---------------------------------------------------------------------------
// The public listener: WebSocket bridge and per-route body deadline.

const WEBSOCKET_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const websocketAccept = (key) =>
  createHash('sha1').update(`${key}${WEBSOCKET_GUID}`).digest('base64');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A Pad API stand-in that completes the handshake and echoes bytes back. */
async function fakeWebSocketUpstream({ refuse } = {}) {
  const handshakes = [];
  const sockets = [];
  const server = createServer((_request, response) => {
    response.writeHead(404);
    response.end('pad-miss');
  });
  server.on('upgrade', (request, socket) => {
    socket.on('error', () => {});
    // An HTTP server socket is half-open by default; a WebSocket server closes
    // when its peer hangs up, as the Go API does on read EOF.
    socket.once('end', () => socket.destroy());
    handshakes.push({ url: request.url, headers: { ...request.headers } });
    if (refuse) {
      const body = 'forbidden origin';
      socket.end(
        `HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\nContent-Length: ${body.length}\r\n\r\n${body}`,
      );
      return;
    }
    sockets.push(socket);
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${websocketAccept(request.headers['sec-websocket-key'])}\r\n` +
        '\r\n',
    );
    socket.on('data', (chunk) => socket.write(Buffer.concat([Buffer.from('echo:'), chunk])));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    server,
    handshakes,
    sockets,
    origin: `http://127.0.0.1:${server.address().port}`,
    close: async () => {
      server.closeAllConnections();
      for (const socket of sockets) socket.destroy();
      server.close();
      await once(server, 'close');
    },
  };
}

async function listenPublicServer(handler, env, timeouts, serverOptions) {
  const server = createPublicServer(handler, env, timeouts, serverOptions);
  const sockets = new Set();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    server,
    port: server.address().port,
    close: async () => {
      // Upgraded sockets are no longer HTTP connections, so closeAllConnections
      // does not reach them.
      for (const socket of sockets) socket.destroy();
      server.close();
      await once(server, 'close');
    },
  };
}

/** Sends a WebSocket handshake and resolves with whichever way the hub answered. */
function openWebSocket(port, path, headers = {}) {
  const key = Buffer.from('linear-learn-test').toString('base64');
  return new Promise((resolve, reject) => {
    const request = httpRequest({
      host: '127.0.0.1',
      port,
      path,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': key,
        Origin: 'https://linearbits.com',
        ...headers,
      },
    });
    request.once('upgrade', (response, socket, head) => {
      socket.on('error', () => {});
      resolve({ upgraded: true, response, socket, head, key });
    });
    request.once('response', (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.once('end', () =>
        resolve({ upgraded: false, response, body: Buffer.concat(chunks).toString('utf8'), key }),
      );
      response.once('error', reject);
    });
    request.once('error', reject);
    request.end();
  });
}

function nextChunk(socket) {
  return within(once(socket, 'data'), 'no bytes arrived').then(([chunk]) => chunk.toString('utf8'));
}

describe('pad API WebSocket bridge', () => {
  const plainHandler = (_request, response) => response.end('plain');

  it('bridges exactly the paths the API serves as WebSockets', () => {
    assert.equal(isPadApiUpgradePath('/ws'), true);
    assert.equal(isPadApiUpgradePath('/collab'), true);
    assert.equal(isPadApiUpgradePath('/collab/room-1'), true);
    // The realtime hub is mounted on the exact path; the mux has no subtree.
    assert.equal(isPadApiUpgradePath('/ws/'), false);
    assert.equal(isPadApiUpgradePath('/wss'), false);
    assert.equal(isPadApiUpgradePath('/collaborate'), false);
    assert.equal(isPadApiUpgradePath('/api/ws'), false);
    assert.equal(isPadApiUpgradePath('/'), false);
  });

  it('upgrades /ws and /collab and carries bytes both ways', async () => {
    const pad = await fakeWebSocketUpstream();
    const hub = await listenPublicServer(plainHandler, { PAD_API_UPSTREAM: pad.origin });
    try {
      for (const path of ['/ws?room=ABCD&name=Ada', '/collab/doc-7?token=t']) {
        const client = await within(
          openWebSocket(hub.port, path, { Cookie: 'session=abc' }),
          `${path} handshake`,
        );
        assert.equal(client.upgraded, true, path);
        assert.equal(client.response.statusCode, 101);
        assert.equal(client.response.headers.upgrade, 'websocket');
        assert.equal(
          client.response.headers['sec-websocket-accept'],
          websocketAccept(client.key),
          'the upstream handshake answer reaches the browser intact',
        );

        const seen = pad.handshakes.at(-1);
        assert.equal(seen.url, path, 'path and query are forwarded as sent');
        assert.equal(seen.headers.upgrade, 'websocket');
        assert.match(seen.headers.connection, /upgrade/i);
        assert.equal(seen.headers['sec-websocket-key'], client.key);
        assert.equal(seen.headers['sec-websocket-version'], '13');
        // The API owns the origin allowlist and the session; both pass untouched.
        assert.equal(seen.headers.origin, 'https://linearbits.com');
        assert.equal(seen.headers.cookie, 'session=abc');
        assert.equal(seen.headers.host, new URL(pad.origin).host);
        assert.equal(seen.headers['x-forwarded-host'], `127.0.0.1:${hub.port}`);

        client.socket.write('ping-1');
        assert.equal(await nextChunk(client.socket), 'echo:ping-1');
        client.socket.write('ping-2');
        assert.equal(await nextChunk(client.socket), 'echo:ping-2');
        // Server-initiated bytes, with nothing sent first.
        pad.sockets.at(-1).write('server-push');
        assert.equal(await nextChunk(client.socket), 'server-push');
        client.socket.destroy();
      }
    } finally {
      await hub.close();
      await pad.close();
    }
  });

  it('bridges cached relay URLs only on explicitly configured legacy hosts', async () => {
    const pad = await fakeWebSocketUpstream();
    const legacyHost = 'hocuspocus-production-66bc.up.railway.app';
    const hub = await listenPublicServer(plainHandler, {
      PAD_API_UPSTREAM: pad.origin,
      LEGACY_HOCUSPOCUS_HOSTS: legacyHost,
    });
    try {
      for (const [path, forwarded] of [
        ['/?token=old', '/collab?token=old'],
        ['/document-7?token=old', '/collab/document-7?token=old'],
        ['/collab/document-7?token=old', '/collab/document-7?token=old'],
      ]) {
        const client = await within(
          openWebSocket(hub.port, path, {
            Host: legacyHost,
            Origin: 'https://linearbits.com',
            Cookie: 'session=old',
            Authorization: 'Bearer old',
          }),
          'legacy relay handshake',
        );
        assert.equal(client.upgraded, true);
        const seen = pad.handshakes.at(-1);
        assert.equal(seen.url, forwarded);
        assert.equal(seen.headers.origin, 'https://linearbits.com');
        assert.equal(seen.headers.cookie, 'session=old');
        assert.equal(seen.headers.authorization, 'Bearer old');
        client.socket.write('cached-client');
        assert.equal(await nextChunk(client.socket), 'echo:cached-client');
        client.socket.destroy();
      }
      for (const headers of [
        { Host: 'linearbits.com' },
        { Host: `${legacyHost}.invalid` },
        { Host: 'linearbits.com', 'X-Forwarded-Host': legacyHost },
      ]) {
        const client = await within(openWebSocket(hub.port, '/', headers), 'unknown host refusal');
        assert.equal(client.upgraded, false);
        assert.equal(client.response.statusCode, 404);
      }
      assert.equal(pad.handshakes.length, 3);
    } finally {
      await hub.close();
      await pad.close();
    }
  });

  it('refuses an upgrade on any other path without contacting the API', async () => {
    const pad = await fakeWebSocketUpstream();
    const hub = await listenPublicServer(plainHandler, { PAD_API_UPSTREAM: pad.origin });
    try {
      for (const path of [
        '/',
        '/api/learning/progress',
        '/ws/',
        '/__runner/token',
        '/assets/x.js',
      ]) {
        const refused = await within(openWebSocket(hub.port, path), `${path} refusal`);
        assert.equal(refused.upgraded, false, path);
        assert.equal(refused.response.statusCode, 404, path);
        assert.equal(refused.response.headers.connection, 'close');
      }
      assert.deepEqual(pad.handshakes, [], 'a refused path must never reach the private network');

      // Only WebSocket handshakes are diverted; another Upgrade token is still
      // the ordinary request it was before this listener existed.
      const h2c = await fetch(`http://127.0.0.1:${hub.port}/learn`, {
        headers: { 'X-Probe': '1' },
      });
      assert.equal(await h2c.text(), 'plain');
      const probe = await within(
        openWebSocket(hub.port, '/learn', { Upgrade: 'h2c' }),
        'h2c probe',
      );
      assert.equal(probe.upgraded, false);
      assert.equal(probe.response.statusCode, 200);
      assert.equal(probe.body, 'plain');
    } finally {
      await hub.close();
      await pad.close();
    }
  });

  it('rate-limits upgrades per visitor before dialling the API', async () => {
    const pad = await fakeWebSocketUpstream();
    const hub = await listenPublicServer(plainHandler, {
      TRUST_PROXY_HEADERS: 'true',
      PAD_API_UPSTREAM: pad.origin,
      PAD_API_WS_RATE_LIMIT_MAX: '2',
    });
    const clients = [];
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const client = await within(openWebSocket(hub.port, '/ws'), `upgrade ${attempt}`);
        assert.equal(client.upgraded, true);
        clients.push(client);
      }
      const refused = await within(openWebSocket(hub.port, '/ws'), 'rate-limited upgrade');
      assert.equal(refused.upgraded, false);
      assert.equal(refused.response.statusCode, 429);
      assert.equal(refused.response.headers.connection, 'close');
      assert.match(refused.response.headers['retry-after'], /^\d+$/);
      assert.equal(pad.handshakes.length, 2, 'the refused attempt never reached the API');
    } finally {
      for (const client of clients) client.socket.destroy();
      await hub.close();
      await pad.close();
    }
  });

  it('caps the open tunnels hub-wide', async () => {
    const pad = await fakeWebSocketUpstream();
    const hub = await listenPublicServer(plainHandler, {
      PAD_API_UPSTREAM: pad.origin,
      PAD_API_WS_MAX_OPEN: '1',
    });
    try {
      const first = await within(openWebSocket(hub.port, '/ws'), 'first upgrade');
      assert.equal(first.upgraded, true);
      const refused = await within(openWebSocket(hub.port, '/collab/doc'), 'over the ceiling');
      assert.equal(refused.upgraded, false);
      assert.equal(refused.response.statusCode, 503);
      assert.equal(pad.handshakes.length, 1);
      // Closing a tunnel frees its slot.
      first.socket.destroy();
      await within(once(pad.sockets.at(-1), 'close'), 'upstream never noticed the close');
      await new Promise((resolve) => setTimeout(resolve, 20));
      const again = await within(openWebSocket(hub.port, '/ws'), 'upgrade after release');
      assert.equal(again.upgraded, true);
      again.socket.destroy();
    } finally {
      await hub.close();
      await pad.close();
    }
  });

  it('reads the admission limits from the environment', () => {
    let open = 0;
    const admit = createPadApiUpgradeAdmission({
      env: {
        TRUST_PROXY_HEADERS: 'true',
        PAD_API_WS_RATE_LIMIT_MAX: '1',
        PAD_API_WS_MAX_OPEN: '5',
      },
      openTunnels: () => open,
    });
    const socket = () => {
      const written = [];
      return {
        written,
        destroyed: false,
        writable: true,
        on() {},
        write(chunk) {
          written.push(String(chunk));
        },
        destroySoon() {},
        destroy() {},
      };
    };
    const request = { headers: {}, socket: { remoteAddress: '198.51.100.4' } };
    assert.equal(admit(request, socket()), true);
    const limited = socket();
    assert.equal(admit(request, limited), false);
    assert.match(limited.written[0], /^HTTP\/1\.1 429 /);
    open = 5;
    const full = socket();
    assert.equal(admit({ ...request, socket: { remoteAddress: '198.51.100.5' } }, full), false);
    assert.match(full.written[0], /^HTTP\/1\.1 503 /);
  });

  it('skips the per-visitor rate when proxy headers are untrusted', () => {
    const admit = createPadApiUpgradeAdmission({
      env: { PAD_API_WS_RATE_LIMIT_MAX: '1', PAD_API_WS_MAX_OPEN: '5' },
      openTunnels: () => 0,
    });
    const socket = { on() {}, write() {}, destroySoon() {}, destroy() {}, writable: true };
    const request = { headers: {}, socket: { remoteAddress: '10.0.0.1' } };
    assert.equal(admit(request, socket), true);
    assert.equal(admit(request, socket), true, 'all visitors share one address here');
  });

  it('answers 503 when no API upstream is configured', async () => {
    const hub = await listenPublicServer(plainHandler, {});
    try {
      const refused = await within(openWebSocket(hub.port, '/ws'), 'unconfigured refusal');
      assert.equal(refused.upgraded, false);
      assert.equal(refused.response.statusCode, 503);
    } finally {
      await hub.close();
    }
  });

  it('replaces spoofed client identity headers exactly as the HTTP proxy does', async () => {
    const pad = await fakeWebSocketUpstream();
    const env = {
      NODE_ENV: 'production',
      PAD_API_UPSTREAM: pad.origin,
      EDGE_PROXY_SECRET: 'hub-secret',
    };
    const hub = await listenPublicServer((request, response) => {
      if (proxyPadApiRequest(request, response, env)) return;
      response.end('plain');
    }, env);
    const spoofed = {
      'X-Forwarded-For': '203.0.113.9',
      Forwarded: 'for=203.0.113.9',
      'X-Real-IP': '203.0.113.9',
      'CF-Connecting-IP': '203.0.113.9',
      'X-LinearBits-Edge-Secret': 'guessed',
      'X-LinearBits-Country': 'IN',
      'X-LinearBits-Route': '/admin',
    };
    const httpSeen = Promise.withResolvers();
    pad.server.removeAllListeners('request');
    pad.server.on('request', (request, response) => {
      httpSeen.resolve({ ...request.headers });
      response.end('{}');
    });
    try {
      const client = await within(openWebSocket(hub.port, '/ws', spoofed), 'spoofed handshake');
      assert.equal(client.upgraded, true);
      client.socket.destroy();
      const ws = pad.handshakes.at(-1).headers;
      assert.equal(ws['x-forwarded-for'], '127.0.0.1', 'the address the hub saw, not the claim');
      assert.equal(ws['x-linearbits-edge-secret'], 'hub-secret');
      for (const dropped of [
        'forwarded',
        'x-real-ip',
        'cf-connecting-ip',
        'x-linearbits-country',
        'x-linearbits-route',
      ]) {
        assert.equal(ws[dropped], undefined, dropped);
      }

      await fetch(`http://127.0.0.1:${hub.port}/api/me`, { headers: spoofed });
      const http = await within(httpSeen.promise, 'HTTP proxy request');
      for (const name of [
        'x-forwarded-for',
        'x-linearbits-edge-secret',
        'forwarded',
        'x-real-ip',
        'cf-connecting-ip',
        'x-linearbits-country',
        'x-linearbits-route',
        'x-forwarded-proto',
        'x-forwarded-host',
      ]) {
        assert.equal(ws[name], http[name], `${name} differs between the two proxies`);
      }
    } finally {
      await hub.close();
      await pad.close();
    }
  });

  it('closes the upstream when the client leaves, and the client when the upstream does', async () => {
    const pad = await fakeWebSocketUpstream();
    const hub = await listenPublicServer(plainHandler, { PAD_API_UPSTREAM: pad.origin });
    try {
      const leaving = await within(openWebSocket(hub.port, '/ws'), 'first handshake');
      const upstreamClosed = once(pad.sockets.at(-1), 'close');
      leaving.socket.destroy();
      await within(upstreamClosed, 'the upstream socket outlived its client');

      const dropped = await within(openWebSocket(hub.port, '/ws'), 'second handshake');
      const clientClosed = once(dropped.socket, 'close');
      pad.sockets.at(-1).destroy();
      await within(clientClosed, 'the client socket outlived its upstream');

      // A client that gives up before the API answers must not leave the
      // half-open upstream attempt behind.
      const slow = createServer();
      const attempt = Promise.withResolvers();
      slow.on('upgrade', (_request, socket) => {
        socket.on('error', () => {});
        socket.once('end', () => socket.destroy());
        attempt.resolve(socket);
      });
      slow.listen(0, '127.0.0.1');
      await once(slow, 'listening');
      const impatientHub = await listenPublicServer(plainHandler, {
        PAD_API_UPSTREAM: `http://127.0.0.1:${slow.address().port}`,
      });
      try {
        const raw = netConnect(impatientHub.port, '127.0.0.1');
        raw.on('error', () => {});
        await once(raw, 'connect');
        raw.write(
          'GET /ws HTTP/1.1\r\nHost: hub\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n' +
            'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGVzdA==\r\n\r\n',
        );
        const pending = await within(attempt.promise, 'handshake never reached the API');
        const pendingClosed = once(pending, 'close');
        raw.destroy();
        await within(pendingClosed, 'the pending upstream handshake was left open');
      } finally {
        await impatientHub.close();
        slow.closeAllConnections();
        slow.close();
      }
    } finally {
      await hub.close();
      await pad.close();
    }
  });

  it('relays the API verdict when it declines the upgrade', async () => {
    const pad = await fakeWebSocketUpstream({ refuse: true });
    const hub = await listenPublicServer(plainHandler, { PAD_API_UPSTREAM: pad.origin });
    try {
      const refused = await within(
        openWebSocket(hub.port, '/ws', { Origin: 'https://evil.example' }),
        'declined handshake',
      );
      assert.equal(refused.upgraded, false);
      assert.equal(refused.response.statusCode, 403);
      assert.equal(refused.body, 'forbidden origin');
      assert.equal(pad.handshakes.at(-1).headers.origin, 'https://evil.example');
    } finally {
      await hub.close();
      await pad.close();
    }
  });

  it('keeps an idle WebSocket open past every HTTP timeout on the listener', async () => {
    const pad = await fakeWebSocketUpstream();
    const hub = await listenPublicServer(
      plainHandler,
      { PAD_API_UPSTREAM: pad.origin },
      { headersMs: 100, bodyMs: 100, padApiBodyMs: 150, keepAliveMs: 50 },
      { connectionsCheckingInterval: 25 },
    );
    try {
      const client = await within(openWebSocket(hub.port, '/ws'), 'handshake');
      assert.equal(client.upgraded, true);
      let closed = false;
      client.socket.once('close', () => {
        closed = true;
      });
      await sleep(700);
      assert.equal(closed, false, 'an idle room was closed by an HTTP request timer');
      client.socket.write('still-here');
      assert.equal(await nextChunk(client.socket), 'echo:still-here');
      client.socket.destroy();
    } finally {
      await hub.close();
      await pad.close();
    }
  });
});

describe('public listener request timeouts', () => {
  /** Opens a POST, sends half the body, and reports what the server did about the rest. */
  function slowPost(port, path, { finishAfterMs } = {}) {
    return new Promise((resolve) => {
      const socket = netConnect(port, '127.0.0.1');
      const chunks = [];
      const startedAt = Date.now();
      socket.on('error', () => {});
      socket.on('data', (chunk) => chunks.push(chunk));
      socket.once('close', () =>
        resolve({
          text: Buffer.concat(chunks).toString('utf8'),
          elapsedMs: Date.now() - startedAt,
        }),
      );
      socket.once('connect', () => {
        socket.write(
          `POST ${path} HTTP/1.1\r\nHost: hub\r\nContent-Type: text/plain\r\n` +
            'Content-Length: 10\r\nConnection: close\r\n\r\nhalf-',
        );
        if (finishAfterMs !== undefined) setTimeout(() => socket.write('whole'), finishAfterMs);
      });
    });
  }

  async function withTimedHub(run) {
    const bodies = [];
    const pad = createServer((request, response) => {
      const chunks = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        bodies.push(Buffer.concat(chunks).toString('utf8'));
        response.end('pad-ok');
      });
    });
    pad.listen(0, '127.0.0.1');
    await once(pad, 'listening');
    const env = { PAD_API_UPSTREAM: `http://127.0.0.1:${pad.address().port}` };
    const hub = await listenPublicServer(
      (request, response) => {
        if (proxyPadApiRequest(request, response, env)) return;
        const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
        if (pathname === '/slow-answer') {
          setTimeout(() => response.end('slow-ok'), 500);
          return;
        }
        if (pathname === '/early-refusal') {
          response.writeHead(413);
          response.end('too large');
          return;
        }
        request.resume();
        request.once('end', () => response.end('static-ok'));
      },
      env,
      { bodyMs: 200 },
      { connectionsCheckingInterval: 25 },
    );
    try {
      await run({ hub, bodies });
    } finally {
      await hub.close();
      pad.closeAllConnections();
      pad.close();
      await once(pad, 'close');
    }
  }

  it('ships the short limits for everything but the API body', () => {
    assert.equal(PUBLIC_SERVER_TIMEOUTS.headersMs, 10_000, 'the slowloris bound does not move');
    assert.equal(PUBLIC_SERVER_TIMEOUTS.bodyMs, 20_000);
    // backend/cmd/server/main.go: ReadTimeout and WriteTimeout are 5 minutes.
    assert.ok(PUBLIC_SERVER_TIMEOUTS.padApiBodyMs >= 5 * 60_000);
    assert.ok(PAD_API_UPSTREAM_IDLE_MS >= 5 * 60_000);
    const server = createPublicServer(() => {}, {});
    assert.equal(server.headersTimeout, 10_000);
    assert.equal(server.requestTimeout, PUBLIC_SERVER_TIMEOUTS.padApiBodyMs);
    // Longer than the edge proxy's idle timeout (~60s), or the hub closes a
    // pooled socket the edge is about to reuse and the visitor sees a 502.
    assert.equal(PUBLIC_SERVER_TIMEOUTS.keepAliveMs, 65_000);
    assert.equal(server.keepAliveTimeout, 65_000);
  });

  it('keeps an idle keep-alive socket open past headersTimeout', async () => {
    // Node 18.0 measured headersTimeout from the socket going idle, which made
    // any keep-alive longer than it moot. The slowloris bound stays short, so
    // this pins that the two no longer interact.
    const hub = await listenPublicServer(
      (_request, response) => response.end('ok'),
      {},
      { headersMs: 100, keepAliveMs: 500 },
      { connectionsCheckingInterval: 20 },
    );
    try {
      const socket = netConnect(hub.port, '127.0.0.1');
      socket.on('error', () => {});
      await once(socket, 'connect');
      socket.write('GET / HTTP/1.1\r\nHost: hub\r\n\r\n');
      await once(socket, 'data');
      const startedAt = Date.now();
      await within(once(socket, 'close'), 'idle socket never closed');
      const idleMs = Date.now() - startedAt;
      assert.ok(idleMs >= 400, `closed after ${idleMs}ms, i.e. by headersTimeout`);
    } finally {
      await hub.close();
    }
  });

  it('cuts a slow body off on static, runner and judge routes', async () => {
    await withTimedHub(async ({ hub }) => {
      for (const path of ['/upload', '/__runner/api/v2/execute', '/__judge/api/v1/submit']) {
        const result = await within(slowPost(hub.port, path), `${path} was left open`);
        assert.match(result.text, /^HTTP\/1\.1 408 Request Timeout\r\n/, path);
        assert.ok(
          result.elapsedMs >= 150 && result.elapsedMs < 1_500,
          `${path} ${result.elapsedMs}ms`,
        );
      }
      // The answer having been sent does not buy the unfinished body more time.
      const refused = await within(slowPost(hub.port, '/early-refusal'), 'early refusal left open');
      assert.match(refused.text, /^HTTP\/1\.1 413 /);
      assert.ok(refused.elapsedMs < 1_500, `${refused.elapsedMs}ms`);
    });
  });

  it('does not time out a complete request whose answer is slow', async () => {
    await withTimedHub(async ({ hub }) => {
      const origin = `http://127.0.0.1:${hub.port}`;
      const slow = await fetch(`${origin}/slow-answer`);
      assert.equal(await slow.text(), 'slow-ok');
      const posted = await fetch(`${origin}/upload`, { method: 'POST', body: 'x'.repeat(4_096) });
      assert.equal(await posted.text(), 'static-ok');
    });
  });

  it('gives a slow upload to /api the API allowance instead', async () => {
    await withTimedHub(async ({ hub, bodies }) => {
      // Three times the short deadline, well inside the API one.
      const result = await within(
        slowPost(hub.port, '/api/feedback', { finishAfterMs: 600 }),
        'the slow API upload never finished',
      );
      assert.match(result.text, /^HTTP\/1\.1 200 /);
      assert.match(result.text, /pad-ok$/);
      assert.deepEqual(bodies, ['half-whole']);
    });
  });

  it('waits for a slow API answer up to the upstream idle allowance, and no longer', async () => {
    const pad = createServer((_request, response) => {
      setTimeout(() => {
        if (!response.destroyed) response.end('thought-about-it');
      }, 300);
    });
    pad.listen(0, '127.0.0.1');
    await once(pad, 'listening');
    const env = { PAD_API_UPSTREAM: `http://127.0.0.1:${pad.address().port}` };
    const hub = createServer((request, response) => {
      const idleTimeoutMs = request.headers['x-test-idle'];
      proxyPadApiRequest(
        request,
        response,
        env,
        idleTimeoutMs ? { idleTimeoutMs: Number(idleTimeoutMs) } : undefined,
      );
    });
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    try {
      const origin = `http://127.0.0.1:${hub.address().port}`;
      const patient = await fetch(`${origin}/api/ai/explain`);
      assert.equal(patient.status, 200);
      assert.equal(await patient.text(), 'thought-about-it');
      const impatient = await fetch(`${origin}/api/ai/explain`, {
        headers: { 'x-test-idle': '100' },
      });
      assert.equal(impatient.status, 502);
    } finally {
      hub.closeAllConnections();
      pad.closeAllConnections();
      hub.close();
      pad.close();
      await Promise.all([once(hub, 'close'), once(pad, 'close')]);
    }
  });

  it('still fails fast when the API cannot be reached at all', async (t) => {
    const warning = t.mock.method(console, 'warn', () => {});
    // Nothing listens here; the idle allowance must not be what the visitor waits for.
    const closed = createServer();
    closed.listen(0, '127.0.0.1');
    await once(closed, 'listening');
    const deadPort = closed.address().port;
    closed.close();
    await once(closed, 'close');
    const env = { PAD_API_UPSTREAM: `http://127.0.0.1:${deadPort}` };
    const hub = createServer((request, response) => proxyPadApiRequest(request, response, env));
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    try {
      const startedAt = Date.now();
      const response = await fetch(
        `http://127.0.0.1:${hub.address().port}/api/readyz?token=secret`,
        {
          headers: { authorization: 'Bearer private', cookie: 'session=private' },
        },
      );
      assert.equal(response.status, 502);
      assert.ok(Date.now() - startedAt < 2_000);
      assert.equal(warning.mock.calls.length, 1);
      const [message, details] = warning.mock.calls[0].arguments;
      assert.equal(message, '[pad-api] upstream request failed');
      assert.equal(details.code, 'ECONNREFUSED');
      assert.equal(details.probe, true);
      assert.ok(details.elapsedMs >= 0);
      assert.deepEqual(Object.keys(details).sort(), ['code', 'elapsedMs', 'probe']);
    } finally {
      hub.closeAllConnections();
      hub.close();
      await once(hub, 'close');
    }
  });

  it('strips hop-by-hop and Connection-nominated headers on non-GET static proxy requests', async () => {
    let seenHeaders = null;
    let seenBody = '';
    const staticUpstream = createServer((request, response) => {
      seenHeaders = { ...request.headers };
      const chunks = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        seenBody = Buffer.concat(chunks).toString('utf8');
        response.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('method not allowed');
      });
    });
    staticUpstream.listen(0, '127.0.0.1');
    await once(staticUpstream, 'listening');
    const staticPort = staticUpstream.address().port;
    const hub = createServer((request, response) => {
      proxyStaticRequest(request, response, staticPort, {});
    });
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    try {
      const hubPort = hub.address().port;
      const rawResponse = await new Promise((resolve, reject) => {
        const socket = netConnect(hubPort, '127.0.0.1', () => {
          socket.write(
            'POST /assets/probe.txt HTTP/1.1\r\n' +
              `Host: 127.0.0.1:${hubPort}\r\n` +
              'Transfer-Encoding: chunked\r\n' +
              'Connection: close, x-nominated-secret\r\n' +
              'X-Nominated-Secret: drop-me\r\n' +
              'X-Safe-Header: keep-me\r\n' +
              '\r\n' +
              '5\r\nhello\r\n0\r\n\r\n',
          );
        });
        const buffers = [];
        socket.on('data', (chunk) => buffers.push(chunk));
        socket.on('end', () => resolve(Buffer.concat(buffers).toString('utf8')));
        socket.on('error', reject);
      });
      assert.match(rawResponse, /^HTTP\/1\.1 405 /);
      assert.equal(seenBody, 'hello');
      assert.equal(seenHeaders['x-nominated-secret'], undefined);
      assert.equal(seenHeaders['x-safe-header'], 'keep-me');
      assert.notEqual(seenHeaders.connection, 'close, x-nominated-secret');
    } finally {
      hub.closeAllConnections();
      staticUpstream.closeAllConnections();
      hub.close();
      staticUpstream.close();
      await Promise.all([once(hub, 'close'), once(staticUpstream, 'close')]);
    }
  });
});
