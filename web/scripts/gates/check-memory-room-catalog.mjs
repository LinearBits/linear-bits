import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const learnRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const catalogRoot = fs.existsSync(path.resolve(learnRoot, '../packages/shared/src/assets'))
  ? path.resolve(learnRoot, '../packages/shared/src/assets')
  : path.resolve(learnRoot, '../node_modules/@linearbits/shared/dist/assets');

export function roomAssetsForCatalog(manifest, policy) {
  const expected = policy.scope?.roomsPublished;
  if (!Array.isArray(policy.selections) || !Number.isInteger(expected) || expected < 1) {
    throw new Error('The Memory Room publication policy is incomplete.');
  }

  const rooms = [];
  const logicalPaths = new Set();
  const sourcePaths = new Set();
  for (const selection of policy.selections) {
    if (!selection.itemId || !Array.isArray(selection.publishedRooms)) {
      throw new Error('A problem has no published Memory Room inventory.');
    }
    for (const room of selection.publishedRooms) {
      const asset = manifest.assets?.[room.logicalPath];
      if (
        !room.sourceImagePath ||
        logicalPaths.has(room.logicalPath) ||
        sourcePaths.has(room.sourceImagePath) ||
        !asset ||
        asset.key !== room.assetKey ||
        asset.sha256 !== room.sha256 ||
        !Number.isInteger(asset.bytes) ||
        asset.bytes < 1
      ) {
        throw new Error(`Invalid catalog link for ${selection.itemId}/${room.roomId}.`);
      }
      logicalPaths.add(room.logicalPath);
      sourcePaths.add(room.sourceImagePath);
      rooms.push({
        itemId: selection.itemId,
        roomId: room.roomId,
        key: asset.key,
        bytes: asset.bytes,
      });
    }
  }
  if (rooms.length !== expected) {
    throw new Error(`Memory Room catalog has ${rooms.length}/${expected} published images.`);
  }
  return rooms;
}

export async function checkRemoteRoomAssets(
  rooms,
  {
    baseUrl = `${(process.env.CATALOG_UPSTREAM?.trim() || 'https://assets.linearbits.com').replace(/\/+$/, '')}/catalog`,
    fetcher = fetch,
    concurrency = 4,
  } = {},
) {
  const failures = [];
  let next = 0;
  const base = baseUrl.replace(/\/+$/, '');
  async function worker() {
    while (next < rooms.length) {
      const room = rooms[next++];
      let reason = 'unavailable';
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const response = await fetcher(`${base}/${room.key}`, {
            method: 'GET',
            signal: AbortSignal.timeout(15_000),
          });
          await response.body?.cancel();
          if (response.status === 404) {
            reason = 'HTTP 404';
          } else if (response.ok) {
            const length = Number(response.headers.get('content-length'));
            const type = response.headers.get('content-type') || '';
            if (length === room.bytes && type.startsWith('image/webp')) {
              reason = '';
              break;
            }
            reason = `unexpected content (${length} bytes, ${type || 'no content type'})`;
            break;
          } else {
            reason = `HTTP ${response.status}`;
          }
        } catch (error) {
          reason =
            error instanceof Error
              ? `${error.message}${error.cause?.code ? ` (${error.cause.code})` : ''}`
              : String(error);
        }
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
      }
      if (reason) failures.push(`${room.itemId}/${room.roomId}: ${reason}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, rooms.length) }, worker));
  return failures;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  const manifest = JSON.parse(
    readFileSync(path.join(catalogRoot, 'catalog-manifest.json'), 'utf8'),
  );
  const policy = JSON.parse(
    readFileSync(path.join(catalogRoot, 'problem-room-selections.json'), 'utf8'),
  );
  const rooms = roomAssetsForCatalog(manifest, policy);
  const failures = await checkRemoteRoomAssets(rooms);
  if (failures.length) {
    throw new Error(
      `Memory Room catalog is missing ${failures.length}/${rooms.length} images:\n${failures.slice(0, 8).join('\n')}`,
    );
  }
  console.log(`Memory Room catalog available: ${rooms.length}/${rooms.length} images.`);
}
