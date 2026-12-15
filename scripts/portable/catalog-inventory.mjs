// Edit in linear-bits/scripts/portable and run sync.mjs --write.
import { createHash } from 'node:crypto';

export function verifyRemoteBytes(bytes, entry, { strictCase = false } = {}) {
  if (!entry || typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(entry.sha256)) {
    return { ok: false, error: 'manifest sha256 is missing or invalid' };
  }
  if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0) {
    return { ok: false, error: 'manifest byte count is missing or invalid' };
  }
  if (bytes.length !== entry.bytes) {
    return { ok: false, error: `byte mismatch: expected ${entry.bytes}, got ${bytes.length}` };
  }
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== (strictCase ? entry.sha256 : entry.sha256.toLowerCase())) {
    return { ok: false, error: `sha256 mismatch: expected ${entry.sha256}, got ${actual}` };
  }
  return { ok: true, bytes: bytes.length, sha256: actual };
}

/**
 * Run async work with a fixed concurrency pool.
 * @template T
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T, index: number) => Promise<unknown>} worker
 */
export async function mapPool(items, concurrency, worker) {
  let next = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      await worker(items[i], i);
    }
  });
  await Promise.all(runners);
}

export async function verifyInventory(assets, { concurrency, onProgress }, verify) {
  const entries = Object.entries(assets || {}).sort(([a], [b]) => a.localeCompare(b));
  const results = new Array(entries.length);
  let completed = 0;
  await mapPool(entries, Math.max(1, Number(concurrency) || 1), async ([logical, entry], index) => {
    let proof;
    try {
      proof = await verify(entry, index);
    } catch (error) {
      proof = { ok: false, error: String(error) };
    }
    results[index] = { logical, key: entry?.key ?? null, ...proof };
    onProgress?.(++completed, entries.length);
  });
  const failures = results.filter((result) => !result.ok);
  return {
    ok: failures.length === 0,
    count: results.length,
    verified: results.length - failures.length,
    results,
    failures,
  };
}
