import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PREVIEW_MEDIA_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

/** Portable ESM entrypoint check compatible with Node.js >=20 and >=24. */
export function isMainModule(importMetaUrl) {
  const entry = process.argv[1];
  if (!entry || !existsSync(entry)) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(importMetaUrl));
  } catch {
    return false;
  }
}

/** Verifies every relative href/src inside generated HTML maps to an emitted page or asset. */
export function validateHtmlLinks(pages) {
  for (const [path, html] of pages) {
    if (!path.endsWith('.html')) continue;
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (link.startsWith('#') || /^https?:/.test(link)) continue;
      const cleanLink = link.split('#')[0];
      if (!cleanLink) continue;
      const resolved = posix.normalize(posix.join(posix.dirname(path), cleanLink));
      if (!pages.has(resolved)) {
        throw new Error(`${path} links to missing course page: ${link}`);
      }
    }
  }
}

/** Writes all generated static preview pages into `<root>/preview`. */
export function writePreviewPages(root, pages) {
  const directory = join(root, 'preview');
  for (const [path, content] of pages) {
    const file = join(directory, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return directory;
}

/** Serves a generated static preview map on 127.0.0.1. */
export function servePreviewPages(pages, { label = 'Course preview' } = {}) {
  const port = Number(process.env.LINEAR_COURSE_PREVIEW_PORT || '4173');
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Invalid preview port.');
  }
  const server = createServer((request, reply) => {
    const path = request.url.split('?')[0].slice(1) || 'index.html';
    const content = pages.get(path);
    if (!content) {
      reply.writeHead(404).end('Page not found');
      return;
    }
    reply
      .writeHead(200, {
        'Content-Type': PREVIEW_MEDIA_TYPES[extname(path)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .end(content);
  });
  return server.listen(port, '127.0.0.1', () => {
    console.log(`${label}: http://127.0.0.1:${port}`);
  });
}
