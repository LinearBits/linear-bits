import assert from 'node:assert/strict';
import test from 'node:test';
import { checkRemoteRoomAssets, roomAssetsForCatalog } from './check-memory-room-catalog.mjs';

const key = 'memory-scenes/problems/arrays/two-sum.123456789abc.webp';
const room = {
  roomId: 'problem',
  logicalPath: 'memory-scenes/problems/arrays/two-sum.webp',
  assetKey: key,
  sha256: 'a'.repeat(64),
  sourceImagePath:
    'problems/key-cabinet/magnifying-glass/prep-arrays-two-sum/variants/room-destiny.png',
};
const policy = {
  scope: { roomsPublished: 1 },
  selections: [{ itemId: 'prep-arrays-two-sum', publishedRooms: [room] }],
};
const manifest = { assets: { [room.logicalPath]: { key, sha256: room.sha256, bytes: 100 } } };

test('requires every published room to have one matching catalog entry', () => {
  assert.deepEqual(roomAssetsForCatalog(manifest, policy), [
    { itemId: 'prep-arrays-two-sum', roomId: 'problem', key, bytes: 100 },
  ]);
  assert.throws(() => roomAssetsForCatalog({ assets: {} }, policy), /Invalid catalog link/);
  assert.throws(
    () => roomAssetsForCatalog(manifest, { ...policy, scope: { roomsPublished: 2 } }),
    /1\/2 published images/,
  );
});

test('blocks a missing or wrong-sized catalog object', async () => {
  const rooms = roomAssetsForCatalog(manifest, policy);
  const missing = await checkRemoteRoomAssets(rooms, {
    fetcher: async () => ({ status: 404, ok: false }),
  });
  assert.deepEqual(missing, ['prep-arrays-two-sum/problem: HTTP 404']);
  const wrongSize = await checkRemoteRoomAssets(rooms, {
    fetcher: async () => ({
      status: 200,
      ok: true,
      headers: new Headers({ 'content-length': '99', 'content-type': 'image/webp' }),
    }),
  });
  assert.match(wrongSize[0], /unexpected content/);
});

test('accepts a published WebP after a transient catalog failure', async () => {
  let calls = 0;
  let canceled = 0;
  const failures = await checkRemoteRoomAssets(roomAssetsForCatalog(manifest, policy), {
    baseUrl: 'https://catalog.example.test/catalog/',
    fetcher: async (url, options) => {
      assert.equal(url, `https://catalog.example.test/catalog/${key}`);
      assert.equal(options.method, 'GET');
      calls++;
      return calls === 1
        ? {
            status: 404,
            ok: false,
            body: {
              cancel: async () => {
                canceled++;
              },
            },
          }
        : {
            status: 200,
            ok: true,
            headers: new Headers({ 'content-length': '100', 'content-type': 'image/webp' }),
            body: {
              cancel: async () => {
                canceled++;
              },
            },
          };
    },
  });
  assert.deepEqual(failures, []);
  assert.equal(calls, 2);
  assert.equal(canceled, 2);
});

test('retries transient fetch errors before declaring a published image missing', async () => {
  let calls = 0;
  const failures = await checkRemoteRoomAssets(roomAssetsForCatalog(manifest, policy), {
    fetcher: async () => {
      calls++;
      if (calls < 4) throw new Error('fetch failed');
      return {
        status: 200,
        ok: true,
        headers: new Headers({ 'content-length': '100', 'content-type': 'image/webp' }),
      };
    },
  });
  assert.deepEqual(failures, []);
  assert.equal(calls, 4);
});

test('limits concurrent catalog requests for the remote build gate', async () => {
  const rooms = Array.from({ length: 9 }, (_, index) => ({
    ...roomAssetsForCatalog(manifest, policy)[0],
    roomId: `copy-${index}`,
  }));
  let active = 0;
  let peak = 0;
  const failures = await checkRemoteRoomAssets(rooms, {
    fetcher: async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return {
        status: 200,
        ok: true,
        headers: new Headers({ 'content-length': '100', 'content-type': 'image/webp' }),
      };
    },
  });
  assert.deepEqual(failures, []);
  assert.equal(peak, 4);
});
