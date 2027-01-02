import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import * as Y from 'yjs';
import { RedisSyncExtension } from './redis-sync.mjs';

function createFakeBus() {
  const subs = new Map();
  return function factory() {
    const client = new EventEmitter();
    const myChannels = new Set();
    client.subscribe = async (ch) => {
      myChannels.add(ch);
      if (!subs.has(ch)) subs.set(ch, new Set());
      subs.get(ch).add(client);
    };
    client.unsubscribe = async (ch) => {
      myChannels.delete(ch);
      subs.get(ch)?.delete(client);
    };
    client.publish = async (ch, payload) => {
      for (const peer of subs.get(ch) || []) {
        queueMicrotask(() => peer.emit('message', ch, payload));
      }
    };
    client.quit = async () => {
      for (const ch of myChannels) subs.get(ch)?.delete(client);
    };
    return client;
  };
}

test('RedisSyncExtension replicates Yjs updates and control messages across replicas without echo loops', async () => {
  const bus = createFakeBus();
  const evicted = [];
  const rechecked = [];

  const a = new RedisSyncExtension({
    instanceId: 'replica-a',
    prefix: 'test:hp',
    clientFactory: bus,
  });
  const b = new RedisSyncExtension({
    instanceId: 'replica-b',
    prefix: 'test:hp',
    clientFactory: bus,
    onEvict: (doc, meta) => evicted.push({ doc, meta }),
    onRecheck: (doc, meta) => rechecked.push({ doc, meta }),
  });

  await a.onConfigure();
  await b.onConfigure();

  const docA = new Y.Doc();
  const docB = new Y.Doc();
  await a.onLoadDocument({ documentName: 'room-1', document: docA });
  await b.onLoadDocument({ documentName: 'room-1', document: docB });

  docA.getText('content').insert(0, 'hello replica');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(docB.getText('content').toString(), 'hello replica');

  await a.publishControl('evict', 'room-1');
  await a.publishControl('recheck', 'room-1');
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(evicted, [{ doc: 'room-1', meta: { remote: true } }]);
  assert.deepEqual(rechecked, [{ doc: 'room-1', meta: { remote: true } }]);

  await a.afterUnloadDocument({ documentName: 'room-1' });
  await b.afterUnloadDocument({ documentName: 'room-1' });
  await a.onDestroy();
  await b.onDestroy();
});

test('RedisSyncExtension gates incoming remote updates through documentSize before applying', async () => {
  const bus = createFakeBus();
  let admitted = 0;
  const a = new RedisSyncExtension({ instanceId: 'a', prefix: 'test:sz', clientFactory: bus });
  const b = new RedisSyncExtension({
    instanceId: 'b',
    prefix: 'test:sz',
    clientFactory: bus,
    log: { error() {} },
    documentSize: {
      maxDocumentBytes: 8,
      admitUpdate(_doc, bytes) {
        admitted += 1;
        if (bytes > 8) throw new Error('document-too-large');
      },
    },
  });
  await a.onConfigure();
  await b.onConfigure();
  const docA = new Y.Doc();
  const docB = new Y.Doc();
  await a.onLoadDocument({ documentName: 'room-sz', document: docA });
  await b.onLoadDocument({ documentName: 'room-sz', document: docB });

  docA.getText('content').insert(0, 'way larger than eight bytes');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(docB.getText('content').toString(), '');
  assert.equal(admitted, 0); // rejected pre-decode when base64 exceeds cap

  await a.onDestroy();
  await b.onDestroy();
});

test('RedisSyncExtension unsubscribes and skips listener when unloaded during subscribe', async () => {
  const events = [];
  let resolveSub;
  const fakeSub = new EventEmitter();
  fakeSub.subscribe = () =>
    new Promise((resolve) => {
      resolveSub = resolve;
    });
  fakeSub.unsubscribe = async (ch) => {
    events.push(`unsub:${ch}`);
  };
  fakeSub.quit = async () => {};
  const fakePub = new EventEmitter();
  fakePub.publish = async () => {
    events.push('pub');
  };
  fakePub.quit = async () => {};
  let idx = 0;
  const ext = new RedisSyncExtension({
    instanceId: 'r',
    prefix: 'test:race',
    clientFactory: () => (idx++ === 0 ? fakePub : fakeSub),
  });
  const cfg = ext.onConfigure();
  resolveSub();
  await cfg;

  const doc = new Y.Doc();
  const loadPromise = ext.onLoadDocument({ documentName: 'room-race', document: doc });
  await ext.afterUnloadDocument({ documentName: 'room-race' });
  resolveSub();
  await loadPromise;

  assert.equal(ext.updateHandlers.has('room-race'), false);
  assert.ok(events.includes('unsub:test:race:doc:room-race'));
  doc.getText('content').insert(0, 'after unload');
  assert.equal(events.includes('pub'), false);
  await ext.onDestroy();
});

test('RedisSyncExtension catches rejecting control callbacks without unhandled rejection', async () => {
  const bus = createFakeBus();
  const errors = [];
  const a = new RedisSyncExtension({ instanceId: 'a', prefix: 'test:err', clientFactory: bus });
  const b = new RedisSyncExtension({
    instanceId: 'b',
    prefix: 'test:err',
    clientFactory: bus,
    log: { error: (...args) => errors.push(args) },
    onEvict: async () => {
      throw new Error('evict boom');
    },
    onRecheck: async () => {
      throw new Error('recheck boom');
    },
  });
  await a.onConfigure();
  await b.onConfigure();

  await a.publishControl('evict', 'room-err');
  await a.publishControl('recheck', 'room-err');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(errors.length, 2);

  await a.onDestroy();
  await b.onDestroy();
});
