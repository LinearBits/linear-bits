import assert from 'node:assert/strict';
import test from 'node:test';
import * as Y from 'yjs';
import { createRelayHooks, wrapLoadDocument } from './server-hooks.mjs';

function makeMalformedSyncUpdate() {
  // Hocuspocus wire frame: [docNameLen, ...docName, messageType=0 (sync), syncType=2 (update), len, invalid Yjs bytes].
  const name = Buffer.from('doc-1', 'utf8');
  return Uint8Array.from([name.length, ...name, 0, 2, 4, 0xff, 0xff, 0xff, 0xff]);
}

function makeHooks() {
  const warnings = [];
  const hooks = createRelayHooks({
    authSecret: 'test-secret',
    messageRateLimit: { charge() {} },
    clientOwnership: {
      recordAwareness() {},
      admit() {
        return new Set();
      },
    },
    documentSize: { admit() {} },
    connectionMessageQueues: new Map(),
    warnScope(msg) {
      warnings.push(msg);
    },
  });
  return { hooks, warnings };
}

test('beforeHandleMessage drops malformed updates uniformly without latching readOnly', async () => {
  for (const deny of [[], ['secret-root']]) {
    const { hooks, warnings } = makeHooks();
    const doc = new Y.Doc();
    doc.name = 'doc-1';
    const connection = { readOnly: false, request: {}, close() {} };
    await assert.rejects(
      hooks.beforeHandleMessage({
        update: makeMalformedSyncUpdate(),
        connection,
        document: doc,
        context: { user: { id: 'u-1', deny } },
      }),
      /malformed update/,
    );
    assert.equal(connection.readOnly, false);
    assert.equal(warnings.length, 1);
  }
});

test('beforeHandleMessage holds connection read-only when writing a denied root', async () => {
  const { hooks, warnings } = makeHooks();
  const doc = new Y.Doc();
  doc.name = 'doc-1';
  doc.getMap('secret-root');
  const writer = new Y.Doc();
  writer.getMap('secret-root').set('k', 'v');
  const updateBytes = Y.encodeStateAsUpdate(writer);
  // Hocuspocus wire frame: [docNameLen, ...docName, msgType=0 (sync), syncType=2 (update), varuint len, ...bytes]
  const name = Buffer.from('doc-1', 'utf8');
  const lenBytes = [];
  let n = updateBytes.length;
  while (n > 0x7f) {
    lenBytes.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  lenBytes.push(n);
  const frame = Uint8Array.from([name.length, ...name, 0, 2, ...lenBytes, ...updateBytes]);
  const connection = { readOnly: false, request: {}, close() {} };
  await hooks.beforeHandleMessage({
    update: frame,
    connection,
    document: doc,
    context: { user: { id: 'u-1', deny: ['secret-root'] } },
  });
  assert.equal(connection.readOnly, true);
  assert.equal(warnings.length, 1);
});

test('wrapLoadDocument cleans up evicted and failed loads and closes pending sockets', async () => {
  for (const mode of ['evicted', 'error']) {
    const docs = new Map();
    const loadingDocs = new Map();
    const evictedDocs = new Set(mode === 'evicted' ? ['doc-1'] : []);
    const fakeDoc = { isDestroyed: false, destroyed: false, destroy() { this.destroyed = true; } };
    const calls = { evicted: 0, forgotten: 0, closed: null, unloaded: null };
    const server = {
      hocuspocus: {
        documents: docs,
        async loadDocument(name) {
          docs.set(name, fakeDoc);
          loadingDocs.set(name, fakeDoc);
          if (mode === 'error') throw new Error('boom');
          return fakeDoc;
        },
      },
    };
    wrapLoadDocument({
      server,
      loadingDocs,
      evictedDocs,
      storeScheduler: { evict() { calls.evicted += 1; } },
      persistence: { forget() { calls.forgotten += 1; } },
      closePendingDocSockets(docName, code, reason) { calls.closed = { docName, code, reason }; },
      async onAfterUnload(payload) { calls.unloaded = payload; },
    });
    await assert.rejects(
      server.hocuspocus.loadDocument('doc-1'),
      mode === 'evicted' ? /document-deleted/ : /boom/,
    );
    assert.equal(docs.has('doc-1'), false);
    assert.equal(loadingDocs.has('doc-1'), false);
    assert.equal(fakeDoc.destroyed, true);
    assert.deepEqual(calls.unloaded, { documentName: 'doc-1' });
    if (mode === 'evicted') {
      assert.equal(calls.evicted, 1);
      assert.equal(calls.forgotten, 1);
      assert.deepEqual(calls.closed, { docName: 'doc-1', code: 4404, reason: 'document-deleted' });
    } else {
      assert.deepEqual(calls.closed, { docName: 'doc-1', code: 4500, reason: 'document-load-failed' });
    }
  }
});
