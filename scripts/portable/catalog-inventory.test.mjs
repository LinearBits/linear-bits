import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { verifyInventory, verifyRemoteBytes } from './catalog-inventory.mjs';

const sha256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const entry = { bytes: 3, sha256 };

for (const [reader, options] of [
  ['HTTP', {}],
  ['R2', { strictCase: true }],
]) {
  test(`${reader} reports missing, truncated and corrupt bytes and applies its digest case policy`, async () => {
    const manifest = {
      uppercase: { ...entry, key: 'upper', sha256: sha256.toUpperCase() },
      valid: { ...entry, key: 'valid' },
      missing: { ...entry, key: 'missing' },
      truncated: { ...entry, key: 'short' },
      corrupt: { ...entry, key: 'bad' },
    };
    const bytes = { upper: 'abc', valid: 'abc', short: 'ab', bad: 'abd' };
    const requested = [];
    const report = await verifyInventory(manifest, { concurrency: 2 }, (asset) => {
      requested.push(asset.key);
      if (!(asset.key in bytes)) throw new Error('missing key');
      return verifyRemoteBytes(Buffer.from(bytes[asset.key]), asset, options);
    });
    assert.deepEqual(requested, ['bad', 'missing', 'short', 'upper', 'valid']);
    assert.equal(report.ok, false);
    assert.equal(report.count, 5);
    assert.equal(report.verified, reader === 'HTTP' ? 2 : 1);
    const failures = ['corrupt', 'missing', 'truncated'];
    if (reader === 'R2') failures.push('uppercase');
    assert.deepEqual(
      report.failures.map(({ logical }) => logical),
      failures,
    );
    assert.match(report.failures[0].error, /sha256 mismatch/);
    assert.match(report.failures[1].error, /missing key/);
    assert.match(report.failures[2].error, /byte mismatch/);
    assert.equal(report.results[4].sha256, sha256);
  });
}

test('progress follows completed reads while results and failures stay in manifest key order', async () => {
  const first = Promise.withResolvers();
  const progress = [];
  const assets = { c: { key: 'third' }, b: { key: 'second' }, a: { key: 'first' } };
  const report = verifyInventory(
    assets,
    {
      concurrency: 2,
      onProgress: (done, total) => progress.push([done, total]),
    },
    async (asset, index) => {
      if (index === 0) await first.promise;
      if (asset.key === 'second') return { ok: true };
      throw new Error(asset.key);
    },
  );
  await setImmediate();
  assert.deepEqual(progress, [
    [1, 3],
    [2, 3],
  ]);
  first.resolve();
  const { results, failures } = await report;
  assert.deepEqual(progress, [
    [1, 3],
    [2, 3],
    [3, 3],
  ]);
  assert.deepEqual(
    results.map(({ key }) => key),
    ['first', 'second', 'third'],
  );
  assert.deepEqual(
    failures.map(({ key }) => key),
    ['first', 'third'],
  );
});
