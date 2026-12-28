import assert from 'node:assert/strict';
import test from 'node:test';
import * as Y from 'yjs';
import { createRelayHooks } from './server-hooks.mjs';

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
