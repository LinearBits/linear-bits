import assert from 'node:assert/strict';
import test from 'node:test';
import { createPersistenceHealthCheck } from './persistence-health.mjs';

test('shares a Postgres probe and caches its verdict until the next interval', async () => {
  let now = 0;
  let rejectQuery;
  const query = test.mock.fn(
    () =>
      new Promise((_, reject) => {
        rejectQuery = reject;
      }),
  );
  const clearError = test.mock.fn();
  const check = createPersistenceHealthCheck({
    pool: { query },
    health: { status: () => ({ ok: true }), clearError },
    hasPendingStores: () => false,
    timeoutMs: 1000,
    now: () => now,
  });

  const first = check();
  const second = check();
  await Promise.resolve();
  assert.equal(query.mock.callCount(), 1);
  rejectQuery(new Error('Postgres restarting'));
  assert.deepEqual(await first, { ok: false, detail: 'database unreachable' });
  assert.deepEqual(await second, await first);
  now = 4999;
  assert.deepEqual(await check(), await first);
  assert.equal(query.mock.callCount(), 1);
  assert.equal(clearError.mock.callCount(), 0);

  query.mock.mockImplementation(() => Promise.resolve());
  now = 5000;
  assert.deepEqual(await check(), { ok: true });
  assert.equal(query.mock.callCount(), 2);
  assert.equal(clearError.mock.callCount(), 1);
});

test('keeps a persistence failure while document writes are pending', async () => {
  const failure = { ok: false, detail: 'write failed' };
  const clearError = test.mock.fn();
  const check = createPersistenceHealthCheck({
    pool: { query: () => Promise.resolve() },
    health: { status: () => failure, clearError },
    hasPendingStores: () => true,
    timeoutMs: 1000,
  });

  assert.deepEqual(await check(), failure);
  assert.equal(clearError.mock.callCount(), 0);
});
