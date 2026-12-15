import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Connect, PreviewServer, ViteDevServer } from 'vite';
import { catalogProxyPlugin, devCatalogEnv } from '../../../scripts/viteCatalogProxy.mts';
import { PUBLISHED_CATALOG_ORIGIN } from '../../../scripts/production-server/catalogProxy.mjs';

const servers: ReturnType<typeof createServer>[] = [];

async function listen(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<{ origin: string; close: () => Promise<void> }> {
  const server = createServer(handler);
  servers.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  };
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    ),
  );
});

describe('Vite catalog proxy', () => {
  it('forwards /catalog objects and leaves the app routes alone', async () => {
    const seen: string[] = [];
    const upstream = await listen((request, response) => {
      const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
      seen.push(pathname);
      if (pathname.endsWith('.webp')) {
        response.writeHead(200, { 'Content-Type': 'image/webp' });
        response.end('RIFF');
        return;
      }
      response.writeHead(404);
      response.end('miss');
    });

    const routes: Connect.NextHandleFunction[] = [];
    const plugin = catalogProxyPlugin({
      CATALOG_UPSTREAM: upstream.origin,
    });
    const attach = {
      config: { publicDir: '/no/such/public' },
      middlewares: {
        use(handler: Connect.NextHandleFunction) {
          routes.push(handler);
        },
      },
    } as unknown as ViteDevServer & PreviewServer;
    const serverHook = plugin.configureServer;
    const previewHook = plugin.configurePreviewServer;
    if (serverHook) {
      const handler = typeof serverHook === 'function' ? serverHook : serverHook.handler;
      handler.call({} as never, attach);
    }
    if (previewHook) {
      const handler = typeof previewHook === 'function' ? previewHook : previewHook.handler;
      handler.call({} as never, attach);
    }
    expect(routes).toHaveLength(2);

    const app = await listen((request, response) => {
      const handler = routes[0];
      if (!handler) {
        response.statusCode = 500;
        response.end('no proxy');
        return;
      }
      handler(request, response, () => {
        response.statusCode = 200;
        response.setHeader('Content-Type', 'text/html');
        response.end('<!doctype html>');
      });
    });

    const image = await fetch(
      `${app.origin}/catalog/memory-scenes/problems/arrays/two-sum-sorted/visual-cue.webp`,
    );
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/webp');
    expect(await image.text()).toBe('RIFF');

    const page = await fetch(`${app.origin}/learn/memory-rooms`);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-type')).toBe('text/html');
    expect(await page.text()).toBe('<!doctype html>');

    const derivative = await fetch(
      `${app.origin}/catalog/memory-scenes/problems/backtracking/word-search/extended.1ca2df495968.w800.webp`,
    );
    expect(derivative.status).toBe(200);
    expect(derivative.headers.get('content-type')).toBe('image/webp');
    expect(seen).toContain(
      '/catalog/memory-scenes/problems/backtracking/word-search/extended.1ca2df495968.webp',
    );
    expect(seen.some((pathname) => pathname.endsWith('.w800.webp'))).toBe(false);
  });

  it('serves a plate that ships in public when the assets worker misses it', async () => {
    const seen: string[] = [];
    const upstream = await listen((request, response) => {
      seen.push(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('miss');
    });
    const publicDir = mkdtempSync(path.join(tmpdir(), 'catalog-public-'));
    const relative = 'catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/plate.webp';
    mkdirSync(path.dirname(path.join(publicDir, relative)), { recursive: true });
    writeFileSync(path.join(publicDir, relative), 'local-plate');

    const routes: Connect.NextHandleFunction[] = [];
    const plugin = catalogProxyPlugin({ CATALOG_UPSTREAM: upstream.origin });
    const serverHook = plugin.configureServer;
    if (typeof serverHook !== 'function') throw new Error('missing configureServer');
    serverHook.call(
      {} as never,
      {
        config: { publicDir },
        middlewares: {
          use(handler: Connect.NextHandleFunction) {
            routes.push(handler);
          },
        },
      } as unknown as ViteDevServer,
    );

    const app = await listen((request, response) => {
      const handler = routes[0];
      if (!handler) {
        response.statusCode = 500;
        response.end('no proxy');
        return;
      }
      handler(request, response, () => {
        response.statusCode = 200;
        response.setHeader('Content-Type', 'image/webp');
        response.end('local-plate');
      });
    });

    try {
      const image = await fetch(
        `${app.origin}/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/plate.webp`,
      );
      expect(image.status).toBe(200);
      expect(await image.text()).toBe('local-plate');
      expect(seen).toEqual([]);
    } finally {
      rmSync(publicDir, { recursive: true, force: true });
    }
  });

  it('defaults a dev server with no upstream to the published catalog', () => {
    expect(devCatalogEnv({}).CATALOG_UPSTREAM).toBe(PUBLISHED_CATALOG_ORIGIN);
    expect(devCatalogEnv({ CATALOG_UPSTREAM: '  ' }).CATALOG_UPSTREAM).toBe(
      PUBLISHED_CATALOG_ORIGIN,
    );
    expect(devCatalogEnv({ CATALOG_UPSTREAM: 'http://127.0.0.1:4490' }).CATALOG_UPSTREAM).toBe(
      'http://127.0.0.1:4490',
    );
    expect(devCatalogEnv({ CATALOG_UPSTREAM: 'off' }).CATALOG_UPSTREAM).toBe('');
  });
});
