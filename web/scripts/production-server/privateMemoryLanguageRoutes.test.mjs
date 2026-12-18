import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { createPublicRequestHandler } from '../productionServer.mjs';

test('authoring book routes cannot reach the public static server', async () => {
  const handler = createPublicRequestHandler({
    env: {},
    staticPort: 1,
    codeRunner: () => {},
    runnerToken: null,
    trustedJudge: () => {},
  });
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    for (const path of [
      '/downloads/memory-language-book.pdf',
      '/downloads/memory-language-book.pdf?download=1',
      '/downloads/memory-language-book.json',
      '/downloads/memory-language-book-cover.webp',
      '/downloads/memory-language-diagrams',
      '/downloads/memory-language-diagrams/room-sentence.svg',
      '/assets/memory-scene-previews/room.webp',
      '/assets/memory-language/cipher-sources/ch1.png',
      '/assets/memory-language/book-problems/p1.json',
      // `serve` decodes and joins the raw target, so these open the same files.
      '//downloads/memory-language-book.pdf',
      '/downloads/memory-language-book%2Epdf',
      '/downloads%2Fmemory-language-book.json',
      '/assets/..%2Fdownloads/memory-language-book.pdf',
      '/downloads/memory-language-diagrams%2Froom-sentence.svg',
      '/assets/memory-scene-previews%2Froom.webp',
    ]) {
      const response = await new Promise((resolve, reject) => {
        // fetch() normalizes the path before sending; the raw target is the point.
        const outgoing = request({ host: '127.0.0.1', port: address.port, path }, resolve);
        outgoing.on('error', reject);
        outgoing.end();
      });
      response.resume();
      assert.equal(response.statusCode, 404, path);
    }
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
