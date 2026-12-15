import { randomUUID } from 'node:crypto';
import { link, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import sharp from 'sharp';
import type { Plugin } from 'vite';

const INPUT_LIMIT = 20 * 1024 * 1024;
const OUTPUT_LIMIT = 6 * 1024 * 1024;
const MAX_EDGE = 1672;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ACCEPTED = new Set(['image/webp', 'image/png', 'image/jpeg']);
const FORMATS = new Set(['webp', 'png', 'jpeg']);

function reply(response: ServerResponse, status: number, payload: unknown) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(payload));
}

function isLoopback(address: string | undefined) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

class PayloadTooLargeError extends Error {
  readonly status = 413;
}

async function imageBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > INPUT_LIMIT) {
      tooLarge = true;
      continue;
    }
    chunks.push(bytes);
  }
  if (tooLarge) throw new PayloadTooLargeError('Choose an image smaller than 20 MB.');
  return Buffer.concat(chunks);
}

export async function saveArticleCover(
  coversDir: string,
  slug: string,
  input: Buffer,
  replace: boolean,
): Promise<{ src: string; width: number; height: number; bytes: number }> {
  if (!SLUG.test(slug)) throw new Error('Article slug must use lowercase letters and hyphens.');
  if (!input.length || input.length > INPUT_LIMIT)
    throw new Error('Choose an image smaller than 20 MB.');
  const source = sharp(input, { limitInputPixels: 40_000_000, failOn: 'error' });
  const metadata = await source.metadata();
  if (!metadata.format || !FORMATS.has(metadata.format)) {
    throw new Error('Choose a WebP, PNG, or JPEG image.');
  }
  if (!metadata.width || !metadata.height || metadata.width < 64 || metadata.height < 64) {
    throw new Error('Cover images must be at least 64 px on each side.');
  }
  const { data, info } = await source
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer({ resolveWithObject: true });
  if (data.length > OUTPUT_LIMIT) throw new Error('The converted image is larger than 6 MB.');

  await mkdir(coversDir, { recursive: true });
  const target = path.join(coversDir, `${slug}.webp`);
  const temporary = path.join(coversDir, `.${slug}.${randomUUID()}.webp`);
  try {
    await writeFile(temporary, data, { flag: 'wx' });
    if (replace) await rename(temporary, target);
    else await link(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
  return {
    src: `/articles/covers/${slug}.webp`,
    width: info.width,
    height: info.height,
    bytes: data.length,
  };
}

export async function handleLocalArticleCoverUpload(
  request: IncomingMessage,
  response: ServerResponse,
  publicDir: string,
): Promise<boolean> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.pathname !== '/__local/article-cover') return false;
  const host = request.headers.host ?? '';
  if (
    !isLoopback(request.socket.remoteAddress) ||
    !/^(?:localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host) ||
    request.headers.origin !== `http://${host}` ||
    request.headers['x-local-article-cover'] !== '1'
  ) {
    reply(response, 403, { error: 'Local cover upload requires this development server.' });
    return true;
  }
  if (request.method !== 'POST') {
    reply(response, 405, { error: 'Use POST to upload a cover.' });
    return true;
  }
  const slug = url.searchParams.get('slug') ?? '';
  if (!SLUG.test(slug)) {
    reply(response, 400, { error: 'Article slug must use lowercase letters and hyphens.' });
    return true;
  }
  const mediaType =
    (request.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ACCEPTED.has(mediaType)) {
    reply(response, 415, { error: 'Choose a WebP, PNG, or JPEG image.' });
    return true;
  }
  const declaredLength = Number.parseInt(String(request.headers['content-length'] ?? ''), 10);
  if (Number.isFinite(declaredLength) && declaredLength > INPUT_LIMIT) {
    request.resume();
    reply(response, 413, { error: 'Choose an image smaller than 20 MB.' });
    return true;
  }
  try {
    const image = await imageBody(request);
    const saved = await saveArticleCover(
      path.join(publicDir, 'articles', 'covers'),
      slug,
      image,
      url.searchParams.get('replace') === '1',
    );
    reply(response, 200, saved);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      reply(response, 409, {
        error: 'A cover already exists for this slug. Review it before replacing.',
      });
    } else if (error instanceof PayloadTooLargeError) {
      reply(response, 413, { error: error.message });
    } else {
      reply(response, 400, {
        error: error instanceof Error ? error.message : 'Cover upload failed.',
      });
    }
  }
  return true;
}

export function articleCoverUploadPlugin(): Plugin {
  return {
    name: 'linear-learn-local-article-cover-upload',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        void handleLocalArticleCoverUpload(request, response, server.config.publicDir)
          .then((handled) => {
            if (!handled) next();
          })
          .catch(next);
      });
    },
  };
}
