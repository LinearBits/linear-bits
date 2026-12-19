import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { preview } from 'vite';
import { applySeoRouteShell, spaFallbackStatus } from '../production-server/spaShell.mjs';

/**
 * The site-config document this fixture answers `/api/config/site` with.
 *
 * Kept in a JSON file rather than inline so `SiteConfigProvider.test.tsx` can
 * import the exact bytes served here and assert the provider trusts them. It
 * used to be the literal string `'{}'`, which the provider now (correctly)
 * refuses as "a 200 that is not a config document": every traced page then
 * booted DISTRUSTED — the fail-closed flags resolved off instead of to their
 * shipped defaults, so Lighthouse scored a differently gated app than
 * production — and entered a config retry loop that a fixture always answering
 * `{}` could never end.
 *
 * `featureFlags` is deliberately EMPTY rather than an enumeration of the
 * registry: `mergeSiteConfig` fills every unlisted key from
 * `DEFAULT_FEATURE_FLAGS`, so this resolves to exactly a production response
 * carrying no operator overrides, while a hand-written key list here would be
 * one more copy of a registry that has a generated cross-repo contract
 * precisely so copies cannot drift.
 */
const siteConfigBody = readFileSync(
  new URL('../lighthouseSiteConfig.json', import.meta.url),
  'utf8',
);

const host = '127.0.0.1';
const appPort = Number(process.env.LIGHTHOUSE_APP_PORT ?? '4173');
const apiPort = 8070;
if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) {
  throw new Error('LIGHTHOUSE_APP_PORT must be an integer from 1 to 65535');
}
const allowedOrigin = `http://${host}:${appPort}`;

const api = createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  response.setHeader('Access-Control-Allow-Credentials', 'true');
  response.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  response.setHeader('Vary', 'Origin');
  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (request.method === 'GET' && request.url === '/api/config/site') {
    response.writeHead(200).end(siteConfigBody);
    return;
  }
  response.writeHead(404).end('{"error":"Lighthouse fixture route not found"}');
});

await new Promise((resolve, reject) => {
  api.once('error', reject);
  api.listen(apiPort, host, resolve);
});

const app = await preview({
  preview: { host, port: appPort, strictPort: true },
  plugins: [
    {
      name: 'production-route-shells',
      configurePreviewServer(server) {
        const dist = resolve(server.config.root, server.config.build.outDir);
        const shell = readFileSync(resolve(dist, 'index.html'), 'utf8');
        const routeShells = JSON.parse(
          readFileSync(resolve(dist, 'seo-route-shells.json'), 'utf8'),
        );
        const redirects = JSON.parse(readFileSync(resolve(dist, 'seo-redirects.json'), 'utf8'));
        const documents = new Map();
        server.middlewares.use((request, response, next) => {
          if (request.method !== 'GET' || !request.headers.accept?.includes('text/html'))
            return next();
          const { pathname } = new URL(request.url ?? '/', allowedOrigin);
          const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
          const redirectTarget = redirects[normalized];
          if (redirectTarget) {
            response.writeHead(301, { Location: redirectTarget }).end();
            return;
          }
          const status = spaFallbackStatus(pathname);
          if (status !== 200) return next();
          if (!documents.has(pathname)) {
            const html = applySeoRouteShell(shell, pathname, routeShells);
            documents.set(pathname, { html, gzip: gzipSync(html) });
          }
          const document = documents.get(pathname);
          const compressed = request.headers['accept-encoding']?.includes('gzip');
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.setHeader('Vary', 'Accept-Encoding');
          if (compressed) response.setHeader('Content-Encoding', 'gzip');
          response.writeHead(status).end(compressed ? document.gzip : document.html);
        });
      },
    },
  ],
});

process.stdout.write('Lighthouse preview ready\n');
const close = () => {
  void app.close();
  api.close();
};
process.once('SIGINT', close);
process.once('SIGTERM', close);
