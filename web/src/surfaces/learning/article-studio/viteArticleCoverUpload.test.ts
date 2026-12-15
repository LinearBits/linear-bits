import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  handleLocalArticleCoverUpload,
  saveArticleCover,
} from '../../../../scripts/viteArticleCoverUpload.mts';

describe('local article cover writer', () => {
  it('writes a canonical WebP, prevents accidental replacement, and permits explicit replacement', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'article-cover-'));
    try {
      const first = await sharp({
        create: { width: 1800, height: 1000, channels: 3, background: '#b54433' },
      })
        .png()
        .toBuffer();
      const second = await sharp({
        create: { width: 800, height: 600, channels: 3, background: '#3388bb' },
      })
        .jpeg()
        .toBuffer();
      const saved = await saveArticleCover(directory, 'my-story', first, false);
      expect(saved.src).toBe('/articles/covers/my-story.webp');
      expect(saved.width).toBe(1672);
      expect(saved.height).toBe(929);
      const file = path.join(directory, 'my-story.webp');
      expect((await sharp(await readFile(file)).metadata()).format).toBe('webp');
      await expect(saveArticleCover(directory, 'my-story', second, false)).rejects.toMatchObject({
        code: 'EEXIST',
      });
      const replaced = await saveArticleCover(directory, 'my-story', second, true);
      expect(replaced.width).toBe(800);
      expect(replaced.height).toBe(600);
      expect((await sharp(await readFile(file)).metadata()).format).toBe('webp');
      await expect(saveArticleCover(directory, '../escape', first, false)).rejects.toThrow('slug');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('accepts only a local same-origin request with the write header', async () => {
    const publicDir = await mkdtemp(path.join(tmpdir(), 'article-cover-public-'));
    const server = createServer((request, response) => {
      void handleLocalArticleCoverUpload(request, response, publicDir).then((handled) => {
        if (!handled) {
          response.statusCode = 404;
          response.end();
        }
      });
    });
    try {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Expected test server port');
      const origin = `http://127.0.0.1:${address.port}`;
      const image = await sharp({
        create: { width: 100, height: 100, channels: 3, background: '#224466' },
      })
        .png()
        .toBuffer();
      const endpoint = `${origin}/__local/article-cover?slug=test-cover`;
      const rejected = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Origin: 'http://other.local',
          'Content-Type': 'image/png',
          'X-Local-Article-Cover': '1',
        },
        body: image,
      });
      expect(rejected.status).toBe(403);
      const accepted = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Origin: origin,
          'Content-Type': 'image/png',
          'X-Local-Article-Cover': '1',
        },
        body: image,
      });
      expect(accepted.status).toBe(200);
      expect((await accepted.json()).src).toBe('/articles/covers/test-cover.webp');
      const duplicate = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Origin: origin,
          'Content-Type': 'image/png',
          'X-Local-Article-Cover': '1',
        },
        body: image,
      });
      expect(duplicate.status).toBe(409);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      await rm(publicDir, { recursive: true, force: true });
    }
  });
});
