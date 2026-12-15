import { statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Connect, Plugin } from 'vite';
import { proxyCatalogRequest } from './productionServer.mjs';
import { PUBLISHED_CATALOG_ORIGIN } from './production-server/catalogProxy.mjs';

type CatalogEnv = Record<string, string | undefined>;

/**
 * A dev server started without `CATALOG_UPSTREAM` would 404 every room plate
 * and video (blank memory-room dialogs). Fall back to the published catalog;
 * `CATALOG_UPSTREAM=off` keeps the old bundled-only behaviour.
 */
export function devCatalogEnv(env: CatalogEnv): CatalogEnv {
  const configured = env.CATALOG_UPSTREAM?.trim();
  if (configured === 'off') return { ...env, CATALOG_UPSTREAM: '' };
  if (configured) return env;
  return { ...env, CATALOG_UPSTREAM: PUBLISHED_CATALOG_ORIGIN };
}

const WIDTH_DERIVATIVE = /\.w\d+\.webp(?=$|\?)/i;

/**
 * A `.w800.webp` that is not in `public/` is not on the assets host either.
 * Rewriting it to the full plate keeps a guessed srcset from receiving the
 * SPA document. Files that do ship stay on the static middleware.
 */
function catalogPathname(request: IncomingMessage): string | null {
  const raw = request.url ?? '';
  const pathname = raw.split('?')[0] ?? '';
  if (!pathname.startsWith('/catalog/') || pathname.includes('..')) return null;
  try {
    const decoded = decodeURIComponent(pathname);
    if (decoded.includes('..') || decoded.includes('\0')) return null;
    return decoded;
  } catch {
    return null;
  }
}

function shippedCatalogFile(pathname: string, publicDir: string): boolean {
  if (!publicDir) return false;
  const root = path.resolve(publicDir);
  const local = path.resolve(root, pathname.replace(/^\/+/, ''));
  if (local !== root && !local.startsWith(`${root}${path.sep}`)) return false;
  try {
    return statSync(local).isFile();
  } catch {
    return false;
  }
}

function rewriteMissingPlateDerivative(request: IncomingMessage, publicDir: string) {
  const raw = request.url ?? '';
  const pathname = catalogPathname(request);
  if (!pathname || !WIDTH_DERIVATIVE.test(pathname)) return;
  if (shippedCatalogFile(pathname, publicDir)) return;
  request.url = raw.replace(WIDTH_DERIVATIVE, '.webp');
}

/**
 * Dev and preview equivalent of the production hub's `/catalog` proxy.
 * Same-origin plate URLs otherwise fall through to the SPA and the browser
 * paints HTML where a webp should be.
 */
export function catalogProxyPlugin(rawEnv: CatalogEnv): Plugin {
  const env = devCatalogEnv(rawEnv);
  const attach =
    (publicDir: string): Connect.NextHandleFunction =>
    (request, response, next) => {
      rewriteMissingPlateDerivative(request as IncomingMessage, publicDir);
      // A plate that ships in public/ must win over the assets worker. The
      // worker 404s objects that have not been published yet, and relaying
      // that 404 hides the file the static middleware would have served.
      const shipped = catalogPathname(request as IncomingMessage);
      if (shipped && shippedCatalogFile(shipped, publicDir)) {
        next();
        return;
      }
      if (
        proxyCatalogRequest(request as IncomingMessage, response as ServerResponse, env, {
          allowedPublicOrigin: PUBLISHED_CATALOG_ORIGIN,
        })
      )
        return;
      next();
    };

  return {
    name: 'linear-learn-catalog-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(attach(server.config.publicDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(attach(server.config.publicDir));
    },
  };
}
