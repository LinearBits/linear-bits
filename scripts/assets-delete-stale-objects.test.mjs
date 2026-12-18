import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  deletedCheckBase,
  validateStaleObjectCleanup,
  verifyDeleted,
  wranglerDeleteArgs,
} from './assets/assets-delete-stale-objects.mjs';

describe('stale catalog object deletion', () => {
  const stale = 'memory-scenes/problems/arrays/example.0123456789ab.webp';
  const plan = {
    schemaVersion: 1,
    counts: { staleUnreferencedObjectKeys: 1 },
    removedLogicalPaths: ['memory-scenes/problems/arrays/example/old.webp'],
    removedObjects: [
      {
        logicalPath: 'memory-scenes/problems/arrays/example/old.webp',
        key: stale,
      },
    ],
    staleObjectKeys: [stale],
  };

  it('accepts only unreferenced content-hashed problem-room objects', () => {
    const result = validateStaleObjectCleanup(plan, {
      assets: { 'memory-scenes/keep.webp': { key: 'memory-scenes/keep.aaa.webp' } },
    });
    assert.deepEqual(result.keys, [stale]);
  });

  it('accepts versioned alternate names without allowing path traversal', () => {
    const versioned =
      'memory-scenes/problems/arrays/example/alternate/visual-cue-v2.6.0123456789ab.webp';
    const versionedPlan = {
      ...plan,
      removedObjects: [{ logicalPath: plan.removedLogicalPaths[0], key: versioned }],
      staleObjectKeys: [versioned],
    };
    assert.deepEqual(validateStaleObjectCleanup(versionedPlan, { assets: {} }).keys, [versioned]);
    const traversing = 'memory-scenes/problems/arrays/../escape.0123456789ab.webp';
    assert.throws(
      () =>
        validateStaleObjectCleanup(
          {
            ...versionedPlan,
            removedObjects: [{ logicalPath: plan.removedLogicalPaths[0], key: traversing }],
            staleObjectKeys: [traversing],
          },
          { assets: {} },
        ),
      /unexpected stale object key/,
    );
  });

  it('accepts an old key only when the same logical path has a different current key', () => {
    const logicalPath = 'memory-scenes/problems/arrays/example.webp';
    const newKey = 'memory-scenes/problems/arrays/example.abcdef012345.webp';
    const replacementPlan = {
      ...plan,
      removedLogicalPaths: [],
      removedObjects: [],
      replacedObjects: [{ logicalPath, oldKey: stale, newKey }],
    };
    assert.deepEqual(
      validateStaleObjectCleanup(replacementPlan, {
        assets: { [logicalPath]: { key: newKey } },
      }).keys,
      [stale],
    );
    assert.throws(
      () =>
        validateStaleObjectCleanup(replacementPlan, {
          assets: { [logicalPath]: { key: 'memory-scenes/problems/arrays/example.other.webp' } },
        }),
      /without removed or replaced-room evidence/,
    );
  });

  it('refuses a retained object', () => {
    assert.throws(
      () =>
        validateStaleObjectCleanup(plan, {
          assets: { 'memory-scenes/problems/arrays/example.webp': { key: stale } },
        }),
      /retained catalog object/,
    );
  });

  it('uses production R2 deletion flags', () => {
    assert.deepEqual(wranglerDeleteArgs(stale).slice(-2), ['--remote', '-y']);
    assert.match(wranglerDeleteArgs(stale).join(' '), /linearbits-assets\/catalog\//);
    assert.ok(
      wranglerDeleteArgs(stale, { ASSETS_R2_BUCKET: 'fork-catalog' }).includes(
        `fork-catalog/catalog/${stale}`,
      ),
    );
    assert.throws(
      () => wranglerDeleteArgs(stale, { ASSETS_R2_BUCKET: 'bucket/other' }),
      /bucket name/,
    );
  });

  it('proves deletion against the assets Worker and rejects hub aliases', () => {
    assert.throws(() => deletedCheckBase({}), /ASSETS_PROOF_BASE/);
    assert.equal(
      deletedCheckBase({ ASSETS_PROOF_BASE: 'http://localhost:4390/' }),
      'http://localhost:4390',
    );
    assert.throws(
      () =>
        deletedCheckBase({
          VITE_ASSETS_URL: 'https://assets.linearbits.com',
          CATALOG_UPSTREAM: 'https://static.test',
        }),
      /ASSETS_PROOF_BASE/,
    );
    for (const host of ['linearbits.com', 'www.linearbits.com.', 'assets.linearbits.com']) {
      assert.throws(
        () => deletedCheckBase({ ASSETS_PROOF_BASE: `https://${host}` }),
        /must not be/,
      );
    }
    const origin = 'https://catalog-origin.linearbits.com';
    assert.equal(deletedCheckBase({ ASSETS_PROOF_BASE: origin }), origin);
    assert.throws(() => deletedCheckBase({ ASSETS_PROOF_BASE: 'not a url' }), /is not a URL/);
  });

  it('checks each deleted key with a HEAD on the proof origin and fails on a survivor', async () => {
    const baseUrl = deletedCheckBase({ ASSETS_PROOF_BASE: 'https://proof.test' });
    const requests = [];
    const fetcher = async (url, init) => {
      requests.push({ url, method: init.method });
      return { status: 404 };
    };
    await verifyDeleted([stale], { baseUrl, fetcher });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, 'HEAD');
    assert.match(
      requests[0].url,
      new RegExp(
        `^${baseUrl.replaceAll('.', '\\.')}/catalog/${stale.replaceAll('.', '\\.')}\\?deleted-check=\\d+$`,
      ),
    );
    await assert.rejects(
      verifyDeleted([stale], { baseUrl, fetcher: async () => ({ status: 200 }) }),
      /Deleted-object verification failed/,
    );
  });
});
