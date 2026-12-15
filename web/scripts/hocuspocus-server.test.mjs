import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { OutgoingMessage } from '@hocuspocus/server';
import * as Y from 'yjs';
import { createSelfHostedServerOptions, verifyCollabToken } from './hocuspocus-server.mjs';

function signToken(secret, claims) {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

test('self-hosted hocuspocus enforces ro and deny claims, Origin allowlist, and stateless broadcast guard', async () => {
  const secret = 'test-collab-secret';
  const options = createSelfHostedServerOptions({
    HOCUSPOCUS_PORT: '1234',
    HOCUSPOCUS_AUTH_SECRET: secret,
    HOCUSPOCUS_ALLOWED_ORIGINS: 'https://learn.linearbits.com',
    NODE_ENV: 'production',
  });

  await assert.rejects(
    () => options.onConnect({ request: { headers: { origin: 'https://evil.example' } } }),
    /origin not allowed/,
  );
  await assert.doesNotReject(() =>
    options.onConnect({ request: { headers: { origin: 'https://learn.linearbits.com' } } }),
  );

  const roToken = signToken(secret, {
    v: 1,
    sub: 'spectator-1',
    doc: 'room-1',
    exp: Math.floor(Date.now() / 1000) + 300,
    ro: true,
  });
  const roConfig = { readOnly: false };
  const roAuth = await options.onAuthenticate({
    token: roToken,
    documentName: 'room-1',
    connectionConfig: roConfig,
  });
  assert.equal(roConfig.readOnly, true);
  assert.equal(roAuth.user.ro, true);

  const denyToken = signToken(secret, {
    v: 1,
    sub: 'guest-1',
    doc: 'room-1',
    exp: Math.floor(Date.now() / 1000) + 300,
    deny: ['nodes', 'edges'],
  });
  const parsed = verifyCollabToken(secret, denyToken, 'room-1');
  assert.deepEqual(parsed.deny, ['nodes', 'edges']);

  const broadcast = new OutgoingMessage('room-1')
    .writeBroadcastStateless('{"type":"persistence-recovered"}')
    .toUint8Array();
  await assert.rejects(
    () =>
      options.beforeHandleMessage({
        update: broadcast,
        connection: { readOnly: false },
        document: new Y.Doc(),
        context: { user: { id: 'guest-1', deny: [] } },
      }),
    /may not broadcast/,
  );

  const serverDoc = new Y.Doc();
  const guestDoc = new Y.Doc();
  guestDoc.getMap('nodes').set('n1', { id: 'n1' });
  const syncFrame = new OutgoingMessage('room-1')
    .createSyncMessage()
    .writeUpdate(Y.encodeStateAsUpdate(guestDoc))
    .toUint8Array();
  const guestConn = { readOnly: false };
  await options.beforeHandleMessage({
    update: syncFrame,
    connection: guestConn,
    document: serverDoc,
    context: { user: { id: 'guest-1', deny: ['nodes', 'edges'] } },
  });
  assert.equal(guestConn.readOnly, true);
});

test('the dev relay accepts and refuses the same tokens as the production relay', async () => {
  const { verifyCollabToken: verifyProduction } =
    await import('../../linear-services/hocuspocus/auth.mjs');
  const secret = 'parity-secret';
  const exp = Math.floor(Date.now() / 1000) + 300;
  const base = { v: 1, sub: 'p1', doc: 'room-1', exp };
  const cases = [
    [signToken(secret, base), 'room-1'],
    [signToken(secret, base), ' room-1'],
    [signToken(secret, base), 'room-1\n'],
    [signToken(secret, { ...base, sub: { id: 'p1' } }), 'room-1'],
    [signToken(secret, { ...base, sub: 7 }), 'room-1'],
    [signToken(secret, { ...base, ro: 'false' }), 'room-1'],
    [signToken(secret, { ...base, gth: 12 }), 'room-1'],
    [signToken(secret, { ...base, deny: 'nodes' }), 'room-1'],
    [signToken(secret, { ...base, deny: ['nodes', 3] }), 'room-1'],
    [signToken(secret, { ...base, deny: ['nodes'], ro: true }), 'room-1'],
    [signToken(secret, { ...base, exp: 'soon' }), 'room-1'],
    ['', 'room-1'],
    [signToken(secret, base), ''],
  ];
  const verdict = (verify, token, doc) => {
    try {
      verify(secret, token, doc);
      return 'ok';
    } catch (err) {
      return err.message;
    }
  };
  for (const [token, doc] of cases) {
    assert.equal(verdict(verifyCollabToken, token, doc), verdict(verifyProduction, token, doc));
  }
  assert.throws(() => verifyCollabToken('', signToken('', base), 'room-1'), /secret unset/);
});
