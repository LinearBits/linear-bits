import assert from 'node:assert/strict';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { memoryLanguagePath } from '../web/scripts/lib/memoryLanguage.mjs';
import { catalogProofBase, requireCloudflareAccount } from './lib/remote-proof.mjs';
import {
  CATALOG_SCAN_ROOTS,
  bestScanRootForLogicalPath,
  buildCatalogManifest,
  catalogAssetsForPrefix,
  catalogAssetsForInitialProof,
  canonicalizeProblemMemoryRoomAssets,
  contentTypeForCatalogPath,
  hashedKeyForLogicalPath,
  localFileForLogicalPath,
  logicalPathForFile,
  mergeCatalogManifest,
  preserveCatalogGeneratedAt,
  pruneUnselectedDepthPreviews,
  pruneUnselectedGraphWorkshopScenes,
  sha256Hex,
  sourceLogicalPathForPublishedLogicalPath,
  validateProblemRoomSelectionPolicy,
  verifyR2OriginInventory,
  wranglerGetCommand,
  wranglerPutCommand,
} from './assets-publish.mjs';

const roomPath = 'memory-scenes/problems/arrays/example.webp';
const extendedRoomPath = 'memory-scenes/problems/arrays/example/extended.webp';
const visualCueRoomPath = 'memory-scenes/problems/arrays/example/visual-cue.webp';
const googleRoomPath = 'memory-scenes/problems/arrays/example/google-enhanced.webp';
const parentDigest = 'a'.repeat(64);
const extendedDigest = 'b'.repeat(64);
const visualCueDigest = 'c'.repeat(64);
const parentCatalogEntry = {
  key: `memory-scenes/problems/arrays/example.${parentDigest.slice(0, 12)}.webp`,
  sha256: parentDigest,
  bytes: 10,
  width: 1376,
  height: 768,
};
const extendedCatalogEntry = {
  key: `memory-scenes/problems/arrays/example/extended.${extendedDigest.slice(0, 12)}.webp`,
  sha256: extendedDigest,
  bytes: 11,
  width: 1376,
  height: 768,
};
const visualCueCatalogEntry = {
  key: `memory-scenes/problems/arrays/example/visual-cue.${visualCueDigest.slice(0, 12)}.webp`,
  sha256: visualCueDigest,
  bytes: 12,
  width: 1376,
  height: 768,
};

it('publishes exactly the hash-locked depth paintings and no concept drafts', async () => {
  const source = JSON.parse(readFileSync(
    memoryLanguagePath('catalog/designed/depth-room-preview-sources.json'), 'utf8',
  ));
  const scanRoot = CATALOG_SCAN_ROOTS.find(({ logicalPrefix }) => logicalPrefix === 'memory-room-previews');
  assert.ok(scanRoot);
  const manifest = await buildCatalogManifest({ scanRoots: [scanRoot] });
  assert.equal(Object.keys(manifest.assets).length, source.assets.length);
  assert.equal(source.assets.length, 430);
  for (const asset of source.assets) {
    assert.equal(manifest.assets[asset.logicalPath]?.sha256, asset.sha256);
  }
  assert.ok(Object.keys(manifest.assets).every((name) => !name.includes('concept-candidate')));
});

it('publishes only the eight selected Graph Workshop scene-book plates', async () => {
  const source = JSON.parse(readFileSync(
    memoryLanguagePath('catalog/designed/graph-workshop-scene-book-sources.json'), 'utf8',
  ));
  const scanRoot = CATALOG_SCAN_ROOTS.find(({ logicalPrefix }) => logicalPrefix === 'scene-book');
  assert.ok(scanRoot);
  const manifest = await buildCatalogManifest({ scanRoots: [scanRoot] });
  assert.equal(source.assets.length, 8);
  assert.equal(Object.keys(manifest.assets).length, source.assets.length);
  for (const asset of source.assets) {
    assert.equal(manifest.assets[asset.logicalPath]?.sha256, asset.sha256);
  }
  assert.ok(!Object.keys(manifest.assets).some((path) => path.endsWith('-v1.webp')));
});

it('publishes exactly the 37 selected two-pointer class rooms', async () => {
  const source = JSON.parse(readFileSync(
    memoryLanguagePath('catalog/designed/two-pointer-memory-class-sources.json'), 'utf8',
  ));
  const scanRoot = CATALOG_SCAN_ROOTS.find(
    ({ logicalPrefix }) => logicalPrefix === 'memory-room-classes/two-pointers',
  );
  assert.ok(scanRoot);
  const manifest = await buildCatalogManifest({ scanRoots: [scanRoot] });
  assert.equal(source.assets.length, 37);
  assert.equal(Object.keys(manifest.assets).length, source.assets.length);
  for (const asset of source.assets) {
    assert.equal(manifest.assets[asset.logicalPath]?.sha256, asset.sha256);
  }
  assert.ok(!manifest.assets['memory-room-classes/two-pointers/prep-linked-lists-find-intersection-of-two-lists.webp']);
});

it('uploads depth paintings before their first R2 proof while checking existing assets', () => {
  const assets = {
    'memory-scenes/existing.webp': { key: 'existing' },
    'memory-room-previews/new.png': { key: 'new' },
    'scene-book/new.webp': { key: 'new-scene' },
    'image-variants/new.w800.webp': { key: 'new-variant' },
  };
  assert.deepEqual(Object.keys(catalogAssetsForInitialProof(assets, false)), ['memory-scenes/existing.webp']);
  assert.deepEqual(catalogAssetsForInitialProof(assets, true), assets);
});

it('limits a scoped catalog publish to the selected namespace', () => {
  const assets = {
    'memory-scenes/unrelated.webp': { key: 'unrelated' },
    'scene-book/selected.webp': { key: 'selected' },
  };
  assert.deepEqual(catalogAssetsForPrefix(assets, 'scene-book/'), {
    'scene-book/selected.webp': { key: 'selected' },
  });
});

it('drops superseded depth previews while preserving other catalog entries', () => {
  const assets = {
    'memory-scenes/existing.webp': { key: 'existing' },
    'memory-room-previews/old.png': { key: 'old' },
    'memory-room-previews/current.png': { key: 'current' },
  };
  assert.deepEqual(pruneUnselectedDepthPreviews(assets, new Set(['memory-room-previews/current.png'])), {
    'memory-scenes/existing.webp': { key: 'existing' },
    'memory-room-previews/current.png': { key: 'current' },
  });
});

it('drops superseded Graph Workshop plates while preserving other catalog entries', () => {
  const assets = {
    'memory-scenes/existing.webp': { key: 'existing' },
    'scene-book/old-v2.webp': { key: 'old' },
    'scene-book/current-v3.webp': { key: 'current' },
  };
  assert.deepEqual(pruneUnselectedGraphWorkshopScenes(assets, new Set(['scene-book/current-v3.webp'])), {
    'memory-scenes/existing.webp': { key: 'existing' },
    'scene-book/current-v3.webp': { key: 'current' },
  });
});

it('keeps the landing hero on the local first-room plate the boot image preloads', () => {
  const source = readFileSync('web/src/surfaces/account/onboarding/rooms/firstRoomPreview.ts', 'utf8');
  const src = source.match(/src:\s*'([^']+)'/)?.[1];
  const mobileSrc = source.match(/mobileSrc:\s*'([^']+)'/)?.[1];
  assert.ok(src && mobileSrc);
  for (const file of [src, mobileSrc]) {
    assert.ok(existsSync(path.join('web/public', file)), file);
  }
  assert.ok(readFileSync('web/index.html', 'utf8').includes(src));
});

function roomMetadata(role) {
  return {
    setting: {
      id: 'warehouse-aisle',
      structure: 'A long sorted shelf keeps the low and high endpoints visible.',
    },
    techniques: {
      pattern: 'two-pointers',
      beacons: [{ id: 'opposite-arrows', meaning: 'Move inward from both sorted endpoints.' }],
      modifiers: ['sorted-input'],
    },
    characters: [{ id: 'ness', roles: ['guards the target total', 'compares the endpoint sum'] }],
    props: [
      { id: 'numbered-crates', meaning: 'Encode the sorted input values.' },
      { id: 'target-scale', meaning: 'Shows whether the current sum is low or high.' },
    ],
    channels: {
      difficulty: 'easy',
      complexity: 'O(n)',
      trap: 'Moving both pointers can skip the answer.',
    },
    mnemonic: 'Balance the two ends against the target.',
    solutionCue: 'If the sum is low move left; if it is high move right.',
    ...(role === 'extension'
      ? { enrichment: 'The wider aisle reveals the full inward search path.' }
      : {}),
  };
}

function publishedRoom(role, logicalPath, entry) {
  return {
    role,
    roomId:
      role === 'parent'
        ? 'problem'
        : logicalPath === visualCueRoomPath
          ? 'problem-visual-cue'
          : 'problem-extended',
    logicalPath,
    assetKey: entry.key,
    sha256: entry.sha256,
    dimensions: { width: entry.width, height: entry.height },
    metadata: roomMetadata(role),
  };
}

function v2Selection({ extension = true, visualCue = false } = {}) {
  const publishedRooms = [
    ...(visualCue ? [publishedRoom('extension', visualCueRoomPath, visualCueCatalogEntry)] : []),
    publishedRoom('parent', roomPath, parentCatalogEntry),
    ...(extension ? [publishedRoom('extension', extendedRoomPath, extendedCatalogEntry)] : []),
  ];
  const selected = visualCue
    ? publishedRooms[0]
    : extension
      ? publishedRooms[publishedRooms.length - 1]
      : publishedRooms[0];
  const selectedEntry = visualCue
    ? visualCueCatalogEntry
    : extension
      ? extendedCatalogEntry
      : parentCatalogEntry;
  return {
    itemId: 'example',
    canonicalLogicalPath: roomPath,
    selectedRoomId: selected.roomId,
    selectedVariant: visualCue ? 'visual-cue' : extension ? 'extended' : null,
    selectedLogicalPath: selected.logicalPath,
    selectedAssetKey: selected.assetKey,
    selectedCatalogEntry: selectedEntry,
    publishedRooms,
    roomLogicalPaths: publishedRooms.map((room) => room.logicalPath),
  };
}

function v2Policy(selection) {
  const extensionCount = Number(
    selection.publishedRooms.some((room) => room.roomId === 'problem-extended'),
  );
  const visualCueCount = Number(
    selection.publishedRooms.some((room) => room.roomId === 'problem-visual-cue'),
  );
  const alternateCount = selection.publishedRooms.filter((room) =>
    room.roomId.startsWith('problem-alternate-')).length;
  return {
    schemaVersion: 2,
    scope: {
      problemsAssigned: 1,
      parentRoomsPublished: 1,
      extendedRoomsPublished: extensionCount,
      visualCueRoomsPublished: visualCueCount,
      roomsPublished: 1 + extensionCount + visualCueCount + alternateCount,
      ...(alternateCount ? { alternateRoomsPublished: alternateCount } : {}),
      problemsWithTwoPublishedRooms: Number(selection.publishedRooms.length === 2),
      problemsWithThreePublishedRooms: Number(selection.publishedRooms.length === 3),
      problemsPendingExtendedRoom: 1 - extensionCount,
      roomlessProblems: 0,
      finalComplete: extensionCount === 1,
    },
    selections: [selection],
  };
}

describe('assets-publish helpers', () => {
  it('builds logical paths from scan roots', () => {
    assert.equal(
      logicalPathForFile(
        '/repo/catalog/generated/memory-scenes/algorithms-house/two-pointers.webp',
        'memory-scenes',
        '/repo/catalog/generated/memory-scenes',
      ),
      'memory-scenes/algorithms-house/two-pointers.webp',
    );
  });

  it('inserts sha12 before the extension', () => {
    assert.equal(
      hashedKeyForLogicalPath('memory-scenes/algorithms-house/two-pointers.webp', 'abcdef012345'),
      'memory-scenes/algorithms-house/two-pointers.abcdef012345.webp',
    );
  });

  it('hashes bytes as sha256 hex', () => {
    assert.equal(
      sha256Hex(Buffer.from('hello')),
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );
  });

  it('requires an explicit Cloudflare account for mutations', () => {
    assert.throws(() => requireCloudflareAccount({}), /CLOUDFLARE_ACCOUNT_ID/);
    assert.throws(
      () => requireCloudflareAccount({ CLOUDFLARE_ACCOUNT_ID: 'invalid' }),
      /CLOUDFLARE_ACCOUNT_ID/,
    );
    assert.doesNotThrow(() =>
      requireCloudflareAccount({ CLOUDFLARE_ACCOUNT_ID: 'abcdef01'.repeat(4) }),
    );
  });

  it('uses a configured proof origin before the dry-run upstream and fails closed without either', () => {
    const dryRun = { allowUpstream: true };
    const env = { CATALOG_UPSTREAM: 'https://static.test/' };
    assert.equal(catalogProofBase(env, dryRun), 'https://static.test');
    assert.equal(
      catalogProofBase({ ...env, ASSETS_PROOF_BASE: ' https://proof.test/ ' }, dryRun),
      'https://proof.test',
    );
    assert.throws(() => catalogProofBase({}, dryRun), /ASSETS_PROOF_BASE or CATALOG_UPSTREAM/);
    for (const origin of [
      'http://remote.test',
      'https://user@proof.test',
      'https://proof.test/path',
      'https://proof.test/?x=1',
    ]) {
      assert.throws(() => catalogProofBase({ ASSETS_PROOF_BASE: origin }), /bare HTTPS origin/);
    }
  });

  it('puts objects on remote R2, not local Miniflare', () => {
    const invocation = wranglerPutCommand('/tmp/a.webp', 'memory-scenes/foo.abc.webp');
    assert.equal(invocation.command, 'npx');
    assert.deepEqual(invocation.args.slice(0, 2), ['--yes', 'wrangler@4']);
    assert.ok(invocation.args.includes('--remote'));
    assert.equal(invocation.args.at(-1), '-y');
    assert.ok(invocation.args.includes('linearbits-assets/catalog/memory-scenes/foo.abc.webp'));
  });

  it('proves objects from remote R2 origin, not the public edge', () => {
    const invocation = wranglerGetCommand('/tmp/proof.webp', 'memory-scenes/foo.abc.webp');
    assert.deepEqual(invocation.args.slice(2, 5), ['r2', 'object', 'get']);
    assert.ok(invocation.args.includes('--remote'));
    assert.ok(invocation.args.includes('--file=/tmp/proof.webp'));
    assert.ok(invocation.args.includes('linearbits-assets/catalog/memory-scenes/foo.abc.webp'));
  });

  it('reads and writes the same object in a configured bucket', () => {
    const key = 'memory-scenes/foo.abc.webp';
    const env = { ASSETS_R2_BUCKET: 'fork-catalog' };
    const object = `fork-catalog/catalog/${key}`;
    assert.ok(wranglerPutCommand('/tmp/upload.webp', key, env).args.includes(object));
    assert.ok(wranglerGetCommand('/tmp/proof.webp', `catalog/${key}`, env).args.includes(object));
  });

  it('verifies origin-downloaded bytes and sha256 before accepting an object', async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), 'assets-r2-proof-test-'));
    const fake = path.join(scratch, 'fake-wrangler.mjs');
    writeFileSync(
      fake,
      `#!/usr/bin/env node\nimport { writeFileSync } from 'node:fs';\nconst out = process.argv.find((arg) => arg.startsWith('--file=')).slice(7);\nwriteFileSync(out, Buffer.from(process.env.FAKE_R2_BODY, 'base64'));\n`,
    );
    chmodSync(fake, 0o755);
    const previousBin = process.env.WRANGLER_BIN;
    const previousBody = process.env.FAKE_R2_BODY;
    const body = Buffer.from('origin bytes');
    process.env.WRANGLER_BIN = fake;
    process.env.FAKE_R2_BODY = body.toString('base64');
    try {
      const proof = await verifyR2OriginInventory(
        {
          'memory-scenes/a.webp': {
            key: 'memory-scenes/a.hash.webp',
            bytes: body.length,
            sha256: sha256Hex(body),
          },
        },
        { wranglerCwd: scratch, concurrency: 1 },
      );
      assert.equal(proof.ok, true);
      const mismatch = await verifyR2OriginInventory(
        {
          'memory-scenes/a.webp': {
            key: 'memory-scenes/a.hash.webp',
            bytes: body.length,
            sha256: '0'.repeat(64),
          },
        },
        { wranglerCwd: scratch, concurrency: 1 },
      );
      assert.equal(mismatch.ok, false);
      assert.match(mismatch.failures[0].error, /sha256 mismatch/);

      const marker = path.join(scratch, 'injected');
      const injection = await verifyR2OriginInventory(
        {
          'memory-scenes/injection.webp': {
            key: `memory-scenes/$(${process.execPath} -e "require('node:fs').writeFileSync('${marker}','x')").webp`,
            bytes: body.length,
            sha256: sha256Hex(body),
          },
        },
        { wranglerCwd: scratch, concurrency: 1 },
      );
      assert.equal(injection.ok, true);
      assert.equal(existsSync(marker), false);
    } finally {
      if (previousBin === undefined) delete process.env.WRANGLER_BIN;
      else process.env.WRANGLER_BIN = previousBin;
      if (previousBody === undefined) delete process.env.FAKE_R2_BODY;
      else process.env.FAKE_R2_BODY = previousBody;
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('waits for a timed-out Wrangler process to exit before returning failure', async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), 'assets-r2-timeout-test-'));
    const fake = path.join(scratch, 'hanging-wrangler.mjs');
    const signalFile = path.join(scratch, 'terminated');
    writeFileSync(
      fake,
      `#!/usr/bin/env node\nimport { writeFileSync } from 'node:fs';\nprocess.on('SIGTERM', () => { writeFileSync(process.env.FAKE_SIGNAL_FILE, 'term'); setTimeout(() => process.exit(0), 75); });\nsetInterval(() => {}, 1000);\n`,
    );
    chmodSync(fake, 0o755);
    const previousBin = process.env.WRANGLER_BIN;
    const previousSignal = process.env.FAKE_SIGNAL_FILE;
    process.env.WRANGLER_BIN = fake;
    process.env.FAKE_SIGNAL_FILE = signalFile;
    const startedAt = Date.now();
    try {
      const proof = await verifyR2OriginInventory(
        {
          'memory-scenes/timeout.webp': {
            key: 'memory-scenes/timeout.hash.webp',
            bytes: 1,
            sha256: '0'.repeat(64),
          },
        },
        { wranglerCwd: scratch, concurrency: 1, timeoutMs: 1_000, retries: 0 },
      );
      assert.equal(proof.ok, false);
      assert.match(proof.failures[0].error, /timed out after 1000ms/);
      assert.equal(existsSync(signalFile), true);
      assert.ok(Date.now() - startedAt >= 1_050);
    } finally {
      if (previousBin === undefined) delete process.env.WRANGLER_BIN;
      else process.env.WRANGLER_BIN = previousBin;
      if (previousSignal === undefined) delete process.env.FAKE_SIGNAL_FILE;
      else process.env.FAKE_SIGNAL_FILE = previousSignal;
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('retries a timed-out origin read before accepting verified bytes', async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), 'assets-r2-retry-test-'));
    const fake = path.join(scratch, 'retry-wrangler.mjs');
    const counter = path.join(scratch, 'attempts');
    const body = Buffer.from('verified origin bytes');
    writeFileSync(
      fake,
      `#!/usr/bin/env node\nimport { existsSync, readFileSync, writeFileSync } from 'node:fs';\nconst marker = process.env.FAKE_R2_ATTEMPTS;\nconst attempt = existsSync(marker) ? Number(readFileSync(marker, 'utf8')) + 1 : 1;\nwriteFileSync(marker, String(attempt));\nif (attempt === 1) setInterval(() => {}, 1000);\nelse writeFileSync(process.argv.find((arg) => arg.startsWith('--file=')).slice(7), Buffer.from(process.env.FAKE_R2_BODY, 'base64'));\n`,
    );
    chmodSync(fake, 0o755);
    const previousBin = process.env.WRANGLER_BIN;
    const previousCounter = process.env.FAKE_R2_ATTEMPTS;
    const previousBody = process.env.FAKE_R2_BODY;
    process.env.WRANGLER_BIN = fake;
    process.env.FAKE_R2_ATTEMPTS = counter;
    process.env.FAKE_R2_BODY = body.toString('base64');
    try {
      const proof = await verifyR2OriginInventory(
        {
          'memory-scenes/retry.webp': {
            key: 'memory-scenes/retry.hash.webp',
            bytes: body.length,
            sha256: sha256Hex(body),
          },
        },
        { wranglerCwd: scratch, concurrency: 1, timeoutMs: 1_000, retries: 1 },
      );
      assert.equal(proof.ok, true);
      assert.equal(readFileSync(counter, 'utf8'), '2');
    } finally {
      if (previousBin === undefined) delete process.env.WRANGLER_BIN;
      else process.env.WRANGLER_BIN = previousBin;
      if (previousCounter === undefined) delete process.env.FAKE_R2_ATTEMPTS;
      else process.env.FAKE_R2_ATTEMPTS = previousCounter;
      if (previousBody === undefined) delete process.env.FAKE_R2_BODY;
      else process.env.FAKE_R2_BODY = previousBody;
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('publishes MP4 catalog media with the correct content type', () => {
    const invocation = wranglerPutCommand('/tmp/a.mp4', 'memory-scenes/foo.abc.mp4');
    assert.ok(invocation.args.includes('--content-type=video/mp4'));
    assert.ok(invocation.args.includes('linearbits-assets/catalog/memory-scenes/foo.abc.mp4'));
    assert.equal(contentTypeForCatalogPath('/tmp/a.webp'), 'image/webp');
    assert.equal(contentTypeForCatalogPath('/tmp/a.mp4'), 'video/mp4');
    assert.equal(contentTypeForCatalogPath('/tmp/a.gif'), 'image/gif');
  });

  it('publishes GIF catalog media with the correct content type', () => {
    const invocation = wranglerPutCommand('/tmp/a.gif', 'memory-scenes/foo.abc.gif');
    assert.ok(invocation.args.includes('--content-type=image/gif'));
    assert.ok(invocation.args.includes('linearbits-assets/catalog/memory-scenes/foo.abc.gif'));
  });

  it('publishes selected PNG depth rooms with the correct content type', () => {
    const invocation = wranglerPutCommand('/tmp/a.png', 'memory-room-previews/foo.abc.png');
    assert.ok(invocation.args.includes('--content-type=image/png'));
    assert.equal(contentTypeForCatalogPath('/tmp/a.png'), 'image/png');
  });

  it('keeps the committed manifest when the disk scan is empty (post-eviction)', () => {
    const previous = {
      schemaVersion: 1,
      generatedAt: '2020-01-01T00:00:00.000Z',
      assets: {
        'memory-scenes/a.webp': { key: 'memory-scenes/a.aaa.webp', sha256: 'aa', bytes: 1 },
      },
    };
    const scanned = { schemaVersion: 1, generatedAt: '2026-01-01T00:00:00.000Z', assets: {} };
    const merged = mergeCatalogManifest(previous, scanned);
    assert.equal(Object.keys(merged.assets).length, 1);
    assert.equal(merged.meta.unchanged, true);
    assert.deepEqual(merged.assets, previous.assets);
  });

  it('overlays scanned entries onto the previous manifest by default', () => {
    const previous = {
      schemaVersion: 1,
      generatedAt: '2020-01-01T00:00:00.000Z',
      assets: {
        'memory-scenes/a.webp': { key: 'memory-scenes/a.aaa.webp', sha256: 'aa', bytes: 1 },
        'memory-scenes/b.webp': { key: 'memory-scenes/b.bbb.webp', sha256: 'bb', bytes: 2 },
      },
    };
    const scanned = {
      schemaVersion: 1,
      generatedAt: '2026-01-01T00:00:00.000Z',
      assets: {
        'memory-scenes/b.webp': { key: 'memory-scenes/b.ccc.webp', sha256: 'cc', bytes: 3 },
        'memory-scenes/c.webp': { key: 'memory-scenes/c.ddd.webp', sha256: 'dd', bytes: 4 },
      },
    };
    const merged = mergeCatalogManifest(previous, scanned);
    assert.equal(Object.keys(merged.assets).length, 3);
    assert.equal(merged.assets['memory-scenes/a.webp'].sha256, 'aa');
    assert.equal(merged.assets['memory-scenes/b.webp'].sha256, 'cc');
    assert.equal(merged.assets['memory-scenes/c.webp'].sha256, 'dd');
    assert.equal(merged.meta.keptFromPrevious, 1);
    assert.equal(merged.generatedAt, scanned.generatedAt);
  });

  it('keeps the manifest timestamp when scanned bytes are unchanged', () => {
    const entry = { key: 'memory-scenes/a.aaa.webp', sha256: 'aa', bytes: 1 };
    const previous = {
      schemaVersion: 1,
      generatedAt: '2020-01-01T00:00:00.000Z',
      assets: { 'memory-scenes/a.webp': entry },
    };
    const scanned = {
      schemaVersion: 1,
      generatedAt: '2026-01-01T00:00:00.000Z',
      assets: { 'memory-scenes/a.webp': { ...entry } },
    };
    const merged = mergeCatalogManifest(previous, scanned);
    assert.equal(merged.generatedAt, previous.generatedAt);
  });

  it('keeps the manifest timestamp when unpublished draft scans are removed', () => {
    const published = { key: 'memory-scenes/a.aaa.webp', sha256: 'aa', bytes: 1 };
    const previous = {
      generatedAt: '2020-01-01T00:00:00.000Z',
      assets: { 'memory-scenes/a.webp': published },
    };
    const merged = mergeCatalogManifest(previous, {
      generatedAt: '2026-01-01T00:00:00.000Z',
      assets: { 'memory-scenes/draft.webp': { key: 'memory-scenes/draft.ddd.webp', sha256: 'dd', bytes: 2 } },
    });
    const final = preserveCatalogGeneratedAt(previous, {
      generatedAt: merged.generatedAt,
      assets: { ...previous.assets },
    });
    assert.equal(final.generatedAt, previous.generatedAt);
    assert.equal(preserveCatalogGeneratedAt(previous, merged).generatedAt, merged.generatedAt);
  });

  it('replace-manifest drops previous-only keys', () => {
    const previous = {
      schemaVersion: 1,
      assets: {
        'memory-scenes/a.webp': { key: 'a', sha256: 'aa', bytes: 1 },
      },
    };
    const scanned = {
      schemaVersion: 1,
      generatedAt: '2026-01-01T00:00:00.000Z',
      assets: {
        'memory-scenes/b.webp': { key: 'b', sha256: 'bb', bytes: 2 },
      },
    };
    const merged = mergeCatalogManifest(previous, scanned, { replace: true });
    assert.deepEqual(Object.keys(merged.assets), ['memory-scenes/b.webp']);
    assert.equal(merged.meta.replace, true);
  });

  it('promotes a reviewed alternate to the canonical problem path and removes every alternate', () => {
    const canonical = 'memory-scenes/problems/arrays/example.webp';
    const selected = 'memory-scenes/problems/arrays/example/selected.webp';
    const rejected = 'memory-scenes/problems/arrays/example/rejected.webp';
    const canonicalEntry = { key: 'old.webp', sha256: 'old', bytes: 1 };
    const selectedEntry = { key: 'best.webp', sha256: 'best', bytes: 2 };
    const assets = {
      [canonical]: canonicalEntry,
      [selected]: selectedEntry,
      [rejected]: { key: 'bad.webp', sha256: 'bad', bytes: 3 },
      'memory-scenes/unrelated.webp': { key: 'keep.webp', sha256: 'keep', bytes: 4 },
    };
    const selections = [
      {
        canonicalLogicalPath: canonical,
        selectedLogicalPath: selected,
        roomLogicalPaths: [canonical, selected, rejected],
      },
    ];

    const result = canonicalizeProblemMemoryRoomAssets(assets, selections);

    assert.deepEqual(result.assets[canonical], selectedEntry);
    assert.equal(selected in result.assets, false);
    assert.equal(rejected in result.assets, false);
    assert.equal('memory-scenes/unrelated.webp' in result.assets, true);
    assert.deepEqual(result.stats, { reviewed: 1, promoted: 1, removed: 2 });
    assert.equal(sourceLogicalPathForPublishedLogicalPath(canonical, selections), selected);
  });

  it('keeps a previously canonicalized problem stable after local alternates are evicted', () => {
    const canonical = 'memory-scenes/problems/arrays/example.webp';
    const selected = 'memory-scenes/problems/arrays/example/selected.webp';
    const selectedEntry = { key: 'best.webp', sha256: 'best', bytes: 2 };
    const result = canonicalizeProblemMemoryRoomAssets(
      { [canonical]: { key: 'rescanned-old.webp', sha256: 'old', bytes: 1 } },
      [
        {
          canonicalLogicalPath: canonical,
          selectedLogicalPath: selected,
          selectedCatalogEntry: selectedEntry,
          roomLogicalPaths: [canonical, selected],
        },
      ],
    );

    assert.deepEqual(result.assets, { [canonical]: selectedEntry });
    assert.deepEqual(result.stats, { reviewed: 1, promoted: 0, removed: 0 });
  });

  it('retains exactly the schema v2 parent and extended-room whitelist', () => {
    const legacy = 'memory-scenes/problems/arrays/example/legacy-angle.webp';
    const rejected = 'memory-scenes/problems/arrays/example/rejected.webp';
    const assets = {
      [roomPath]: parentCatalogEntry,
      [extendedRoomPath]: extendedCatalogEntry,
      [legacy]: { key: 'legacy.webp', sha256: 'legacy', bytes: 12 },
      [rejected]: { key: 'rejected.webp', sha256: 'rejected', bytes: 13 },
      'memory-scenes/unrelated.webp': { key: 'keep.webp', sha256: 'keep', bytes: 14 },
    };
    const before = structuredClone(assets);
    const selection = v2Selection();

    const result = canonicalizeProblemMemoryRoomAssets(assets, [selection]);

    assert.deepEqual(assets, before);
    assert.deepEqual(result.assets[roomPath], parentCatalogEntry);
    assert.deepEqual(result.assets[extendedRoomPath], extendedCatalogEntry);
    assert.equal(legacy in result.assets, false);
    assert.equal(rejected in result.assets, false);
    assert.equal('memory-scenes/unrelated.webp' in result.assets, true);
    assert.deepEqual(result.stats, { reviewed: 1, promoted: 0, removed: 2, published: 2 });
    assert.equal(sourceLogicalPathForPublishedLogicalPath(roomPath, [selection]), roomPath);
    assert.equal(
      sourceLogicalPathForPublishedLogicalPath(extendedRoomPath, [selection]),
      extendedRoomPath,
    );
    assert.equal(selection.selectedRoomId, 'problem-extended');
    assert.equal(selection.selectedAssetKey, extendedCatalogEntry.key);
    assert.deepEqual(selection.selectedCatalogEntry, extendedCatalogEntry);
  });

  it('retains video companions only for published schema v2 rooms', () => {
    const parentVideo = roomPath.replace(/\.webp$/, '.mp4');
    const extendedVideo = extendedRoomPath.replace(/\.webp$/, '.mp4');
    const rejectedVideo = 'memory-scenes/problems/arrays/example/rejected.mp4';
    const parentEntry = { key: 'parent.mp4', sha256: 'parent', bytes: 12 };
    const extendedEntry = { key: 'extended.mp4', sha256: 'extended', bytes: 13 };
    const result = canonicalizeProblemMemoryRoomAssets(
      {
        [roomPath]: parentCatalogEntry,
        [extendedRoomPath]: extendedCatalogEntry,
        [parentVideo]: parentEntry,
        [extendedVideo]: extendedEntry,
        [rejectedVideo]: { key: 'rejected.mp4', sha256: 'rejected', bytes: 14 },
      },
      [v2Selection()],
    );

    assert.deepEqual(result.assets[parentVideo], parentEntry);
    assert.deepEqual(result.assets[extendedVideo], extendedEntry);
    assert.equal(rejectedVideo in result.assets, false);
    assert.equal(result.stats.removed, 1);
  });

  it('publishes and selects an optional visual cue before parent and extended pages', () => {
    const selection = v2Selection({ visualCue: true });
    const assets = {
      [roomPath]: parentCatalogEntry,
      [extendedRoomPath]: extendedCatalogEntry,
      [visualCueRoomPath]: visualCueCatalogEntry,
    };

    const result = canonicalizeProblemMemoryRoomAssets(assets, [selection]);

    assert.deepEqual(
      selection.publishedRooms.map((room) => room.roomId),
      ['problem-visual-cue', 'problem', 'problem-extended'],
    );
    assert.equal(selection.selectedRoomId, 'problem-visual-cue');
    assert.equal(selection.selectedLogicalPath, visualCueRoomPath);
    assert.deepEqual(result.assets[visualCueRoomPath], visualCueCatalogEntry);
    assert.deepEqual(result.stats, { reviewed: 1, promoted: 0, removed: 0, published: 3 });
    assert.doesNotThrow(() => validateProblemRoomSelectionPolicy(v2Policy(selection), 1));
  });

  it('adds a Google painting as a fourth room without changing the selected visual cue', () => {
    const selection = v2Selection({ visualCue: true });
    const digest = 'd'.repeat(64);
    const entry = {
      key: `memory-scenes/problems/arrays/example/google-enhanced.${digest.slice(0, 12)}.webp`,
      sha256: digest,
      bytes: 15,
      width: 1376,
      height: 768,
    };
    const room = {
      ...publishedRoom('extension', googleRoomPath, entry),
      roomId: 'problem-google-enhanced',
    };
    selection.publishedRooms.push(room);
    selection.roomLogicalPaths.push(googleRoomPath);
    const policy = v2Policy(selection);
    policy.scope.roomsPublished = 4;
    policy.scope.googleRoomsPublished = 1;
    policy.scope.problemsWithFourPublishedRooms = 1;
    const assets = {
      [roomPath]: parentCatalogEntry,
      [extendedRoomPath]: extendedCatalogEntry,
      [visualCueRoomPath]: visualCueCatalogEntry,
      [googleRoomPath]: entry,
    };

    assert.doesNotThrow(() => validateProblemRoomSelectionPolicy(policy, 1));
    assert.equal(selection.selectedRoomId, 'problem-visual-cue');
    assert.equal(
      canonicalizeProblemMemoryRoomAssets(assets, [selection]).assets[googleRoomPath],
      entry,
    );
  });

  it('publishes a nested alternate with a stable room id and catalog key', () => {
    const selection = v2Selection({ visualCue: true });
    const logicalPath =
      'memory-scenes/problems/arrays/example/alternate/reference-google-enhanced.webp';
    const digest = 'e'.repeat(64);
    const entry = {
      key: `memory-scenes/problems/arrays/example/alternate/reference-google-enhanced.${digest.slice(0, 12)}.webp`,
      sha256: digest,
      bytes: 16,
      width: 1376,
      height: 768,
    };
    selection.publishedRooms.push({
      ...publishedRoom('extension', logicalPath, entry),
      roomId: 'problem-alternate-reference-google-enhanced',
      sourceImagePath:
        'problems/key-cabinet/magnifying-glass/example/variants/reference-google-enhanced.png',
    });
    selection.roomLogicalPaths.push(logicalPath);
    const policy = v2Policy(selection);
    policy.scope.roomsPublished = 4;
    policy.scope.alternateRoomsPublished = 1;
    assert.doesNotThrow(() => validateProblemRoomSelectionPolicy(policy, 1));
    assert.equal(
      canonicalizeProblemMemoryRoomAssets(
        {
          [roomPath]: parentCatalogEntry,
          [extendedRoomPath]: extendedCatalogEntry,
          [visualCueRoomPath]: visualCueCatalogEntry,
          [logicalPath]: entry,
        },
        [selection],
      ).assets[logicalPath],
      entry,
    );
  });

  it('rejects partial schema v2 policies instead of falling back to the parent', () => {
    const selection = v2Selection({ extension: false });
    assert.throws(
      () =>
        canonicalizeProblemMemoryRoomAssets(
          {
            [roomPath]: parentCatalogEntry,
            [extendedRoomPath]: extendedCatalogEntry,
          },
          [selection],
        ),
      /published rooms are incomplete/,
    );
    assert.throws(
      () => validateProblemRoomSelectionPolicy(v2Policy(selection), 1),
      /published rooms are incomplete/,
    );
  });

  it('removes every catalog path for an explicitly retired roomless problem', () => {
    const selection = {
      itemId: 'imp-60-coin-change-ii',
      canonicalLogicalPath: 'memory-scenes/problems/dynamic-programming/coin-change-ii.webp',
      selectedRoomId: null,
      selectedVariant: null,
      selectedLogicalPath: null,
      selectedAssetKey: null,
      selectedCatalogEntry: null,
      publishedRooms: [],
      roomLogicalPaths: [],
    };
    const policy = v2Policy(selection);
    Object.assign(policy.scope, {
      parentRoomsPublished: 0,
      extendedRoomsPublished: 0,
      roomsPublished: 0,
      problemsPendingExtendedRoom: 0,
      roomlessProblems: 1,
      finalComplete: true,
    });
    assert.doesNotThrow(() => validateProblemRoomSelectionPolicy(policy, 1));
    const catalog = {
      [selection.canonicalLogicalPath]: parentCatalogEntry,
      'memory-scenes/problems/dynamic-programming/coin-change-ii/extended.webp': extendedCatalogEntry,
    };
    assert.deepEqual(canonicalizeProblemMemoryRoomAssets(catalog, [selection]).assets, {});
  });

  it('requires only the reviewed selected parent room for Two Sum', () => {
    const logicalPath = 'memory-scenes/problems/arrays/two-sum.webp';
    const bookPath = 'memory-scenes/problems/arrays/two-sum/alternate/book.webp';
    const entry = { ...parentCatalogEntry, key: `memory-scenes/problems/arrays/two-sum.${parentDigest.slice(0, 12)}.webp` };
    const room = { ...publishedRoom('parent', logicalPath, entry), sourceImagePath: 'problems/key-cabinet/magnifying-glass/prep-arrays-two-sum/variants/room-audit-scene-texture-v3.png' };
    const bookEntry = { ...extendedCatalogEntry, key: `memory-scenes/problems/arrays/two-sum/alternate/book.${extendedDigest.slice(0, 12)}.webp` };
    const bookRoom = {
      ...publishedRoom('extension', bookPath, bookEntry),
      roomId: 'problem-alternate-book',
      sourceImagePath: 'problems/key-cabinet/magnifying-glass/prep-arrays-two-sum/variants/room-book.png',
    };
    const selection = {
      ...v2Selection({ extension: false }),
      itemId: 'prep-arrays-two-sum',
      canonicalLogicalPath: logicalPath,
      selectedLogicalPath: logicalPath,
      selectedAssetKey: entry.key,
      selectedCatalogEntry: entry,
      publishedRooms: [room],
      roomLogicalPaths: [logicalPath],
    };
    const policy = v2Policy(selection);
    policy.scope.problemsPendingExtendedRoom = 0;
    policy.scope.finalComplete = true;
    assert.doesNotThrow(() => validateProblemRoomSelectionPolicy(policy, 1));
    const withoutParent = structuredClone(policy);
    withoutParent.selections[0].publishedRooms.pop();
    withoutParent.selections[0].roomLogicalPaths.pop();
    assert.throws(() => validateProblemRoomSelectionPolicy(withoutParent, 1), /Invalid intentionally roomless problem/);
    const withThirdRoom = structuredClone(policy);
    const extraRoom = {
      ...bookRoom,
      roomId: 'problem-alternate-extra',
      logicalPath: 'memory-scenes/problems/arrays/two-sum/alternate/extra.webp',
      assetKey: `memory-scenes/problems/arrays/two-sum/alternate/extra.${extendedDigest.slice(0, 12)}.webp`,
    };
    withThirdRoom.selections[0].publishedRooms.push(extraRoom);
    withThirdRoom.selections[0].roomLogicalPaths.push(extraRoom.logicalPath);
    assert.throws(() => validateProblemRoomSelectionPolicy(withThirdRoom, 1), /published rooms are incomplete/);
    const removed = canonicalizeProblemMemoryRoomAssets({
      [logicalPath]: entry,
      [bookPath]: bookEntry,
      'memory-scenes/problems/arrays/two-sum/visual-cue.webp': visualCueCatalogEntry,
    }, [selection]).assets;
    assert.deepEqual(Object.keys(removed), [logicalPath]);
  });

  it('keeps parent and extension bytes distinct when the extension is primary', () => {
    const selection = v2Selection();
    const result = canonicalizeProblemMemoryRoomAssets(
      {
        [roomPath]: parentCatalogEntry,
        [extendedRoomPath]: extendedCatalogEntry,
      },
      [selection],
    );

    assert.equal(result.assets[roomPath].sha256, parentDigest);
    assert.equal(result.assets[extendedRoomPath].sha256, extendedDigest);
    assert.notEqual(result.assets[roomPath].sha256, result.assets[extendedRoomPath].sha256);
    assert.equal(sourceLogicalPathForPublishedLogicalPath(roomPath, [selection]), roomPath);
    assert.equal(
      sourceLogicalPathForPublishedLogicalPath(extendedRoomPath, [selection]),
      extendedRoomPath,
    );
  });

  it('validates the selected catalog entry against the extended room, not the first room', () => {
    const selection = v2Selection();
    selection.selectedAssetKey = parentCatalogEntry.key;
    selection.selectedCatalogEntry = parentCatalogEntry;

    assert.throws(
      () => validateProblemRoomSelectionPolicy(v2Policy(selection), 1),
      /Selected room catalog entry mismatch/,
    );
  });

  it('requires useful nested metadata on both published rooms', () => {
    const valid = v2Selection();
    assert.doesNotThrow(() => validateProblemRoomSelectionPolicy(v2Policy(valid), 1));

    const noInventedAnnotations = structuredClone(valid);
    noInventedAnnotations.publishedRooms[0].metadata.techniques.beacons = [];
    noInventedAnnotations.publishedRooms[0].metadata.props = [];
    noInventedAnnotations.publishedRooms[1].metadata.techniques.beacons = [];
    noInventedAnnotations.publishedRooms[1].metadata.props = [];
    assert.doesNotThrow(() =>
      validateProblemRoomSelectionPolicy(v2Policy(noInventedAnnotations), 1),
    );

    const duplicateBeacon = structuredClone(valid);
    duplicateBeacon.publishedRooms[1].metadata.techniques.beacons.push(
      structuredClone(duplicateBeacon.publishedRooms[1].metadata.techniques.beacons[0]),
    );
    assert.throws(
      () => validateProblemRoomSelectionPolicy(v2Policy(duplicateBeacon), 1),
      /duplicate techniques\.beacons id/,
    );

    const invalidParent = structuredClone(valid);
    invalidParent.publishedRooms[0].metadata.props[0].meaning = ' ';
    assert.throws(
      () => validateProblemRoomSelectionPolicy(v2Policy(invalidParent), 1),
      /non-empty props\[\]\.meaning/,
    );

    const invalidExtension = structuredClone(valid);
    invalidExtension.publishedRooms[1].metadata.characters[0].roles = [];
    assert.throws(
      () => validateProblemRoomSelectionPolicy(v2Policy(invalidExtension), 1),
      /non-empty characters\[\]\.roles/,
    );

    const uselessAnnotation = structuredClone(valid);
    uselessAnnotation.publishedRooms[1].metadata.caption = 'Decorative room';
    assert.throws(
      () => validateProblemRoomSelectionPolicy(v2Policy(uselessAnnotation), 1),
      /unsupported metadata\.caption/,
    );

    const parentEnrichment = structuredClone(valid);
    parentEnrichment.publishedRooms[0].metadata.enrichment = 'Extension-only context.';
    assert.throws(
      () => validateProblemRoomSelectionPolicy(v2Policy(parentEnrichment), 1),
      /enrichment/,
    );
  });

  it('rejects duplicate, unknown, mismatched, and catalog-inconsistent v2 rooms', () => {
    const duplicate = structuredClone(v2Selection());
    duplicate.publishedRooms[1] = { ...duplicate.publishedRooms[0] };
    duplicate.roomLogicalPaths[1] = roomPath;
    assert.throws(
      () => canonicalizeProblemMemoryRoomAssets({}, [duplicate]),
      /Duplicate published room id/,
    );

    const unknown = structuredClone(v2Selection());
    unknown.publishedRooms[1].role = 'legacy';
    assert.throws(
      () => canonicalizeProblemMemoryRoomAssets({}, [unknown]),
      /Unknown published room role/,
    );

    const pathMismatch = structuredClone(v2Selection());
    pathMismatch.publishedRooms[1].logicalPath =
      'memory-scenes/problems/arrays/example/not-extended.webp';
    pathMismatch.roomLogicalPaths[1] = pathMismatch.publishedRooms[1].logicalPath;
    assert.throws(
      () => canonicalizeProblemMemoryRoomAssets({}, [pathMismatch]),
      /Published room path or id mismatch/,
    );

    const catalogMismatch = structuredClone(v2Selection());
    assert.throws(
      () =>
        canonicalizeProblemMemoryRoomAssets(
          {
            [roomPath]: parentCatalogEntry,
            [extendedRoomPath]: { ...extendedCatalogEntry, sha256: 'c'.repeat(64) },
          },
          [catalogMismatch],
        ),
      /Published room catalog entry mismatch/,
    );
  });

  it('prefers the longest scan-root prefix for nested learn-scenes paths', () => {
    const match = bestScanRootForLogicalPath('learn-scenes/characters/professor-quest-guide.webp');
    assert.equal(match?.logicalPrefix, 'learn-scenes/characters');
  });

  it('resolves duplicate logical prefixes to the later overlay root', () => {
    const match = bestScanRootForLogicalPath(
      'learn-scenes/characters/strings-buffer-ribbons.webp',
      [
        { root: '/old/characters', logicalPrefix: 'learn-scenes/characters' },
        { root: '/generated/characters', logicalPrefix: 'learn-scenes/characters' },
      ],
    );
    assert.equal(match?.root, '/generated/characters');
  });

  it('uses an earlier working copy when an overlay has no matching file', () => {
    const scratch = mkdtempSync(path.join(tmpdir(), 'assets-scan-overlay-test-'));
    try {
      const original = path.join(scratch, 'original');
      const generated = path.join(scratch, 'generated');
      mkdirSync(original);
      mkdirSync(generated);
      const roots = [
        { root: original, logicalPrefix: 'learn-scenes/characters' },
        { root: generated, logicalPrefix: 'learn-scenes/characters' },
      ];
      const logical = 'learn-scenes/characters/guide.webp';
      const originalFile = path.join(original, 'guide.webp');
      const generatedFile = path.join(generated, 'guide.webp');
      writeFileSync(originalFile, 'old');
      assert.equal(localFileForLogicalPath(logical, roots), originalFile);
      writeFileSync(generatedFile, 'new');
      assert.equal(localFileForLogicalPath(logical, roots), generatedFile);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});

it('retries only transient R2 read-back failures', async () => {
  const { isTransientR2ReadError } = await import('./assets-publish.mjs');
  assert.equal(isTransientR2ReadError(new Error('wrangler r2 get timed out after 60000ms')), true);
  assert.equal(
    isTransientR2ReadError(
      new Error('{"success":false,"errors":[{"code":10001,"message":"We encountered an internal error. Please try again."}]}'),
    ),
    true,
  );
  assert.equal(isTransientR2ReadError(new Error('byte mismatch: expected 10, got 9')), false);
  assert.equal(isTransientR2ReadError(new Error('{"errors":[{"code":10007,"message":"not found"}]}')), false);
});
