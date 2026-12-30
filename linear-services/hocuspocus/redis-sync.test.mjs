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
