import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as Y from 'yjs';
import { createDocumentPersistence, isDocumentTooLarge, mergeState } from './persistence.mjs';
import { createStoreScheduler } from './store-scheduler.mjs';

/**
 * An in-memory yjs_documents table behind the two pg entry points the module uses.
 * It models the row digest Postgres computes (`encode(sha256(data), 'base64')`).
 * `faults.stores` makes every store statement fail while plain reads still work
 * (a lock or query timeout on the write path). `statements` logs the store path.
 */
function fakePool(rows = {}) {
  const table = new Map(Object.entries(rows));
  const faults = { stores: false };
  const statements = [];
  const rowDigest = (name) => createHash('sha256').update(table.get(name)).digest('base64');
  const run = async (text, values) => {
    const verb = text.trim().split(/\s+/)[0];
    if (verb === 'INSERT') {
      if (table.has(values[0])) return { rowCount: 0, rows: [] };
      table.set(values[0], Buffer.from(values[1]));
      return { rowCount: 1, rows: [] };
    }
    if (verb === 'SELECT') {
      if (!table.has(values[0])) return { rowCount: 0, rows: [] };
      if (text.includes('IS DISTINCT FROM')) {
        const data = rowDigest(values[0]) !== values[1] ? table.get(values[0]) : null;
        return { rowCount: 1, rows: [{ data }] };
      }
      return { rowCount: 1, rows: [{ data: table.get(values[0]) }] };
    }
    if (verb === 'UPDATE') {
      if (!table.has(values[0])) return { rowCount: 0, rows: [] };
      if (text.includes('sha256') && rowDigest(values[0]) !== values[2]) {
        return { rowCount: 0, rows: [] };
      }
      table.set(values[0], Buffer.from(values[1]));
      return { rowCount: 1, rows: [] };
    }
    return { rowCount: 0, rows: [] };
  };
  const client = {
    query: ({ text, values }) => {
      statements.push(text.trim().split(/\s+/)[0]);
      return faults.stores ? Promise.reject(new Error('lock timeout')) : run(text, values);
    },
    release() {},
  };
  return { table, faults, statements, pool: { query: run, connect: async () => client } };
}

function docWith(texts, base) {
  const doc = new Y.Doc();
  if (base) Y.applyUpdate(doc, base);
  for (const text of texts) doc.getArray('items').push([text]);
  return doc;
}

const items = (bytes) => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, bytes);
  return doc.getArray('items').toArray().sort();
};

function persistenceFor(pool) {
  const merges = [];
  const persistence = createDocumentPersistence({
    pool,
    connectTimeoutMs: 1000,
    queryTimeoutMs: 1000,
    log: { warn() {} },
    merge(stored, incoming) {
      merges.push(true);
      return mergeState(stored, incoming);
    },
  });
  return { persistence, merges };
}

test('an unchanged row is overwritten directly, without a merge', async () => {
  const loaded = Y.encodeStateAsUpdate(docWith(['a']));
  const { table, statements, pool } = fakePool({ room: Buffer.from(loaded) });
  const { persistence, merges } = persistenceFor(pool);

  const initial = await persistence.fetch('room');
  const live = docWith(['b'], initial);
  await persistence.store('room', Y.encodeStateAsUpdate(live));
  live.getArray('items').push(['c']);
  await persistence.store('room', Y.encodeStateAsUpdate(live));

  assert.equal(merges.length, 0);
  assert.deepEqual(items(table.get('room')), ['a', 'b', 'c']);
  assert.deepEqual(statements, ['UPDATE', 'UPDATE'], 'one compare-and-write per store');
});

test('storing an identical acknowledged document does not borrow a database connection', async () => {
  const loaded = Y.encodeStateAsUpdate(docWith(['a']));
  const { table, statements, pool } = fakePool({ room: Buffer.from(loaded) });
  const connect = pool.connect;
  let checkouts = 0;
  pool.connect = async () => {
    checkouts += 1;
    return connect();
  };
  const { persistence } = persistenceFor(pool);
  const initial = await persistence.fetch('room');
  await persistence.store('room', initial);

  const peer = Y.encodeStateAsUpdate(docWith(['peer'], initial));
  table.set('room', Buffer.from(peer));
  await persistence.store('room', initial);

  assert.equal(checkouts, 0);
  assert.deepEqual(statements, []);
  assert.deepEqual(items(table.get('room')), ['a', 'peer']);
});

test('a row another writer changed is merged, and later stores keep merging', async () => {
  const loaded = Y.encodeStateAsUpdate(docWith(['a']));
  const { table, pool } = fakePool({ room: Buffer.from(loaded) });
  const { persistence, merges } = persistenceFor(pool);

  const initial = await persistence.fetch('room');
  // A second container (deploy overlap) writes its own edit to the row.
  table.set('room', Buffer.from(Y.encodeStateAsUpdate(docWith(['foreign'], initial))));

  const live = docWith(['mine'], initial);
  await persistence.store('room', Y.encodeStateAsUpdate(live));
  assert.equal(merges.length, 1);
  assert.deepEqual(items(table.get('room')), ['a', 'foreign', 'mine']);

  // The live document still lacks the foreign edit, so a direct write would drop it.
  live.getArray('items').push(['more']);
  await persistence.store('room', Y.encodeStateAsUpdate(live));
  assert.equal(merges.length, 2);
  assert.deepEqual(items(table.get('room')), ['a', 'foreign', 'mine', 'more']);
});

test('a new document is inserted and then stored directly', async () => {
  const { table, statements, pool } = fakePool();
  const { persistence, merges } = persistenceFor(pool);

  assert.equal(await persistence.fetch('room'), null);
  const live = docWith(['a']);
  await persistence.store('room', Y.encodeStateAsUpdate(live));
  live.getArray('items').push(['b']);
  await persistence.store('room', Y.encodeStateAsUpdate(live));

  assert.equal(merges.length, 0);
  assert.deepEqual(statements, ['INSERT', 'UPDATE']);
  assert.deepEqual(items(table.get('room')), ['a', 'b']);
});

test('a row created by someone else after an empty load is merged', async () => {
  const { table, pool } = fakePool();
  const { persistence, merges } = persistenceFor(pool);

  await persistence.fetch('room');
  table.set('room', Buffer.from(Y.encodeStateAsUpdate(docWith(['foreign']))));
  await persistence.store('room', Y.encodeStateAsUpdate(docWith(['mine'])));

  assert.equal(merges.length, 1);
  assert.deepEqual(items(table.get('room')), ['foreign', 'mine']);
});

test('a load carrying an unwritten state merges it in and keeps merging', async () => {
  const row = Y.encodeStateAsUpdate(docWith(['a']));
  const { table, pool } = fakePool({ room: Buffer.from(row) });
  const { persistence, merges } = persistenceFor(pool);
  const unwritten = Y.encodeStateAsUpdate(docWith(['unsaved'], row));

  const initial = await persistence.fetch('room', { unwritten });
  assert.deepEqual(items(initial), ['a', 'unsaved']);

  await persistence.store('room', Y.encodeStateAsUpdate(docWith(['b'], initial)));
  assert.deepEqual(items(table.get('room')), ['a', 'b', 'unsaved']);
  assert.equal(merges.length, 2, 'the load merge, then a store that could not trust the row');
});

/**
 * The relay's reload path as server.mjs wires it: settle the previous session's
 * pending store, then load with whatever it could not write.
 */
function relayFor(pool) {
  const { persistence } = persistenceFor(pool);
  const pendingStores = new Map();
  const timers = [];
  const scheduler = createStoreScheduler({
    pendingStores,
    runStore: (name, state) => persistence.store(name, state),
    debounceMs: 10,
    setTimer(fn) {
      const timer = { fn, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer(timer) {
      timer.cleared = true;
    },
  });
  const load = async (name) => persistence.fetch(name, { unwritten: await scheduler.settle(name) });
  const fireRetry = async () => {
    const timer = timers.findLast((candidate) => !candidate.cleared);
    timer.cleared = true;
    timer.fn();
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { persistence, scheduler, load, fireRetry };
}

test('server.mjs loads documents the way relayFor models it', () => {
  const server = readFileSync(new URL('./server.mjs', import.meta.url), 'utf8');
  assert.match(
    server,
    /persistence\.fetch\(documentName, \{\s*unwritten: await storeScheduler\.settle\(documentName\),?\s*\}\)/,
  );
  assert.match(
    server,
    /afterUnloadDocument\(\{ documentName \}\) \{\s*persistence\?\.forget\(documentName\)/,
  );
});

for (const retryFirst of [false, true]) {
  test(`a session's unstored edits survive a reload whose settle fails${retryFirst ? ' (retry lands first)' : ''}`, async () => {
    const { table, faults, pool } = fakePool({
      room: Buffer.from(Y.encodeStateAsUpdate(docWith(['a']))),
    });
    const relay = relayFor(pool);

    // Session one edits; its store fails, the room empties and unloads.
    const first = docWith(['old-session'], await relay.load('room'));
    faults.stores = true;
    relay.scheduler.schedule('room', Buffer.from(Y.encodeStateAsUpdate(first)));
    await relay.scheduler.settle('room');
    relay.persistence.forget('room');

    // A client rejoins while writes still fail; the plain read succeeds.
    const second = docWith([], await relay.load('room'));
    faults.stores = false;
    // Either the old state's retry lands first (and must not re-trust the row for a
    // live document without it), or the new session's store replaces it pending.
    if (retryFirst) await relay.fireRetry();
    second.getArray('items').push(['new-session']);
    relay.scheduler.schedule('room', Buffer.from(Y.encodeStateAsUpdate(second)));
    second.getArray('items').push(['later']);
    relay.scheduler.schedule('room', Buffer.from(Y.encodeStateAsUpdate(second)));
    if (await relay.scheduler.settle('room')) await relay.fireRetry();

    assert.deepEqual(items(table.get('room')), ['a', 'later', 'new-session', 'old-session']);
  });
}

test('a store that lands after the unload leaves no digest behind', async () => {
  const loaded = Y.encodeStateAsUpdate(docWith(['a']));
  const { table, pool } = fakePool({ room: Buffer.from(loaded) });
  const { persistence, merges } = persistenceFor(pool);

  // The last client leaves; the debounced store of its final edit commits after the unload.
  const live = docWith(['b'], await persistence.fetch('room'));
  persistence.forget('room');
  await persistence.store('room', Y.encodeStateAsUpdate(live));
  assert.equal(merges.length, 1);
  live.getArray('items').push(['c']);
  await persistence.store('room', Y.encodeStateAsUpdate(live));
  assert.equal(merges.length, 2, 'nothing vouches for a document that is not loaded');

  // Loading it again seeds a fresh digest, so the fast path comes back.
  const reloaded = docWith(['d'], await persistence.fetch('room'));
  await persistence.store('room', Y.encodeStateAsUpdate(reloaded));
  assert.equal(merges.length, 2);
  assert.deepEqual(items(table.get('room')), ['a', 'b', 'c', 'd']);
});

test('store rejects merged documents that exceed maxDocumentBytes', async () => {
  const existing = Y.encodeStateAsUpdate(docWith(['a'.repeat(64)]));
  const incoming = Y.encodeStateAsUpdate(docWith(['b'.repeat(64)]));
  const { pool, faults } = fakePool({ room: Buffer.from(existing) });
  const client = await pool.connect();
  const releases = [];
  client.release = (err) => releases.push(err);
  const persistence = createDocumentPersistence({
    pool,
    connectTimeoutMs: 50,
    queryTimeoutMs: 50,
    maxDocumentBytes: Math.max(existing.byteLength, incoming.byteLength) + 5,
    log: { warn() {} },
  });
  await assert.rejects(
    persistence.store('room', incoming),
    /above the \d+-byte ceiling/,
  );
  // Rolled back cleanly: the connection is healthy and goes back to the pool.
  assert.deepEqual(releases, [undefined]);

  faults.stores = true;
  await assert.rejects(persistence.store('room', incoming), /lock timeout/);
  assert.equal(releases[1]?.message, 'lock timeout');
});

test('an oversized merge is a room-level refusal that never fails replica health', async () => {
  const existing = Y.encodeStateAsUpdate(docWith(['a'.repeat(64)]));
  const incoming = Y.encodeStateAsUpdate(docWith(['b'.repeat(64)]));
  const { pool } = fakePool({ room: Buffer.from(existing) });
  const persistence = createDocumentPersistence({
    pool,
    connectTimeoutMs: 50,
    queryTimeoutMs: 50,
    maxDocumentBytes: Math.max(existing.byteLength, incoming.byteLength) + 5,
    log: { warn() {} },
  });
  const error = await persistence.store('room', incoming).then(
    () => assert.fail('expected the merged store to be refused'),
    (err) => err,
  );
  assert.equal(isDocumentTooLarge(error), true);
  assert.equal(isDocumentTooLarge(new Error('lock timeout')), false);

  // Retrying never shrinks the merge, so server.mjs must keep it out of
  // failedStores and health, which would otherwise stay red for every room.
  const server = readFileSync(new URL('./server.mjs', import.meta.url), 'utf8');
  assert.match(server, /if \(!isDocumentTooLarge\(err\)\) health\.recordError\(/);
  assert.match(
    server,
    /onFailure\(documentName, error\) \{[\s\S]*?if \(isDocumentTooLarge\(error\)\) \{[\s\S]*?return;\s*\}\s*failedStores\.set\(/,
  );
});

test('an oversized merge waits for the next edit instead of retrying, and unloading drops it', async () => {
  const existing = Y.encodeStateAsUpdate(docWith(['a'.repeat(64)]));
  const incoming = Y.encodeStateAsUpdate(docWith(['b'.repeat(64)]));
  const { pool, statements } = fakePool({ room: Buffer.from(existing) });
  const persistence = createDocumentPersistence({
    pool,
    connectTimeoutMs: 50,
    queryTimeoutMs: 50,
    maxDocumentBytes: Math.max(existing.byteLength, incoming.byteLength) + 5,
    log: { warn() {} },
  });
  const timers = [];
  const discarded = [];
  const scheduler = createStoreScheduler({
    pendingStores: new Map(),
    runStore: (name, state) => persistence.store(name, state),
    debounceMs: 10,
    setTimer: (fn) => timers.push(fn),
    clearTimer() {},
    isPermanentFailure: isDocumentTooLarge,
    onDiscard: (name) => discarded.push(name),
  });

  scheduler.schedule('room', incoming);
  timers.shift()();
  // Waits for the store the timer started without starting another.
  assert.equal(await scheduler.settle('room'), incoming);
  assert.deepEqual(statements, ['BEGIN', 'SELECT', 'ROLLBACK'], 'one locked merge, refused');
  assert.equal(timers.length, 0, 'no retry is armed for the same state');
  const flushLog = [];
  await scheduler.flush({ onError: (message) => flushLog.push(message) });
  assert.equal(statements.length, 3, 'the shutdown flush does not try it again');
  assert.match(flushLog[0], new RegExp(`skipped doc:[0-9a-f]{10}: its ${incoming.byteLength}-byte state`));
  scheduler.documentUnloaded('room');
  assert.deepEqual(discarded, ['room']);

  // server.mjs wires the scheduler the same way.
  const server = readFileSync(new URL('./server.mjs', import.meta.url), 'utf8');
  assert.match(server, /isPermanentFailure: isDocumentTooLarge,/);
  assert.match(
    server,
    /afterUnloadDocument\([^)]*\) \{[^}]*storeScheduler\.documentUnloaded\(documentName\)/,
  );
  assert.match(
    server,
    /hasPendingStores: \(\) => storeScheduler\.activeCount\(\) > 0 \|\| failedStores\.size > 0,/,
  );
});

test('fetch bounds slow pool.query calls with timeout', async () => {
  const hungPool = {
    query() {
      return new Promise(() => {});
    },
  };
  const persistence = createDocumentPersistence({
    pool: hungPool,
    connectTimeoutMs: 10,
    queryTimeoutMs: 10,
    log: { warn() {} },
  });
  await assert.rejects(
    persistence.fetch('room'),
    /Postgres fetch timed out after 20ms/,
  );
});

test('an older save cannot vouch for a newly loaded document', async () => {
  const { table, pool } = fakePool({ room: Buffer.from(Y.encodeStateAsUpdate(docWith(['base']))) });
  const { persistence } = persistenceFor(pool);
  const oldDoc = docWith(['old edit'], await persistence.fetch('room'));
  const connect = pool.connect;
  let unblock;
  const blocked = new Promise((resolve) => { unblock = resolve; });
  pool.connect = async () => { await blocked; return connect(); };
  const oldSave = persistence.store('room', Y.encodeStateAsUpdate(oldDoc));
  persistence.forget('room');
  const newDoc = docWith(['new edit'], await persistence.fetch('room'));
  unblock();
  await oldSave;
  await persistence.store('room', Y.encodeStateAsUpdate(newDoc));
  assert.deepEqual(items(table.get('room')), ['base', 'new edit', 'old edit']);
});
