import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { OutgoingMessage } from '@hocuspocus/server';
import * as Y from 'yjs';
import {
  AUTHZ_UNKNOWN_DENY_AFTER,
  applyConnectionAccess,
  assertClientMessage,
  clientAddress,
  connectionReadOnly,
  createAuthRateLimit,
  createAuthzHealthTracker,
  createClientOwnership,
  createConnectionRegistry,
  createDocumentAuthz,
  createDocumentSizeGuard,
  createLogThrottle,
  createMessageRateLimit,
  createNonOverlappingSweep,
  createOriginGuard,
  createPersistenceHealth,
  createPreAuthGuard,
  createPreAuthSlots,
  createUpgradeAdmission,
  connectionDeny,
  documentNameOf,
  documentUpdateBytes,
  documentUpdateOf,
  hasUnsafeClientBlocksV1,
  holdConnectionForScope,
  isHostedDeploy,
  isLiveUpdate,
  isLoopbackOrigin,
  messageTypeOf,
  normalizeOrigin,
  pruneAwarenessMeta,
  resolveAuthTimeoutMs,
  resolveIntSetting,
  resolveListenPort,
  resolveMaxPayloadBytes,
  serializeByKey,
  sweepRevocations,
  updateWritesRoots,
  writtenDeniedRoots,
  settledWrittenDeniedRoots,
} from './policy.mjs';

for (const root of ['idea-board-links-v1', 'nodes']) {
  test(`a nested ${root} edit waits for its preceding parent update without relaxing access`, async () => {
    const server = new Y.Doc();
    const guest = new Y.Doc();
    const updates = [];
    guest.on('update', (update) => updates.push(update));
    const link = new Y.Map();
    link.set('label', new Y.Text());
    guest.getMap(root).set('link', link);
    link.get('label').insert(0, 'explains');
    const denied = new Set(['nodes', 'edges', 'meta']);
    assert.deepEqual([...writtenDeniedRoots(server, updates[1], denied)], ['*']);
    queueMicrotask(() => Y.applyUpdate(server, updates[0]));
    assert.deepEqual(
      [...(await settledWrittenDeniedRoots(server, updates[1], denied))],
      root === 'nodes' ? ['nodes'] : [],
    );
  });
}

test('unresolved update parents remain denied after the bounded retry', async () => {
  const guest = new Y.Doc();
  const updates = [];
  guest.on('update', (update) => updates.push(update));
  const nested = new Y.Map();
  guest.getMap('comments').set('comment', nested);
  nested.set('body', 'pending');
  assert.deepEqual(
    [...(await settledWrittenDeniedRoots(new Y.Doc(), updates[1], new Set(['nodes'])))],
    ['*'],
  );
});

test('normalizeOrigin collapses trailing slash and case', () => {
  assert.equal(normalizeOrigin('https://Learn.Example.com/'), 'https://learn.example.com');
  assert.equal(normalizeOrigin('  '), '');
});

test('origin guard throws for an origin outside the allowlist', () => {
  const guard = createOriginGuard(['https://learn.example.com']);
  // Hocuspocus only rejects a connection when the hook throws; returning false
  // admits the socket, so a guard that returns must fail this test.
  assert.throws(() => guard.assertAllowed('https://evil.example.com'), /origin not allowed/);
  assert.throws(() => guard.assertAllowed(undefined), /origin not allowed/);
});

test('origin guard admits an allowlisted origin regardless of case or trailing slash', () => {
  const guard = createOriginGuard(['https://learn.example.com', '']);
  assert.equal(guard.size, 1);
  guard.assertAllowed('https://Learn.example.com/');
});

test('origin guard with an empty allowlist admits only Origin-less clients', () => {
  const guard = createOriginGuard([]);
  guard.assertAllowed('');
  assert.throws(() => guard.assertAllowed('https://evil.example.com'), /origin not allowed/);
});

test('a loopback origin outside the allowlist is admitted only when the guard allows loopback', () => {
  const strict = createOriginGuard(['https://learn.example.com']);
  assert.throws(() => strict.assertAllowed('http://localhost:4493'), /origin not allowed/);
  const local = createOriginGuard(['https://learn.example.com'], { allowLoopback: true });
  local.assertAllowed('http://localhost:4493');
  local.assertAllowed('http://127.0.0.1:4493/');
  local.assertAllowed('http://[::1]:4493');
  local.assertAllowed('https://learn.example.com');
  assert.throws(() => local.assertAllowed('http://localhost.evil.example'), /origin not allowed/);
  assert.throws(() => local.assertAllowed('http://evil.example/localhost'), /origin not allowed/);
  assert.throws(() => local.assertAllowed(''), /origin not allowed/);
});

test('isLoopbackOrigin only matches http(s) origins on this machine', () => {
  assert.equal(isLoopbackOrigin('http://localhost:4321'), true);
  assert.equal(isLoopbackOrigin('HTTP://LOCALHOST'), true);
  assert.equal(isLoopbackOrigin('ws://localhost:4321'), false);
  assert.equal(isLoopbackOrigin('http://localhost.example.com'), false);
  assert.equal(isLoopbackOrigin('http://10.0.0.5:4321'), false);
  assert.equal(isLoopbackOrigin(''), false);
});

test('local insecure mode with no allowlist admits the browser origin', () => {
  const guard = createOriginGuard([], { allowAny: true });
  guard.assertAllowed('http://localhost:4321');
  guard.assertAllowed('http://127.0.0.1:4321');
});

const MIB = 1024 * 1024;

test('the frame bound defaults to the document ceiling plus 1 MiB of headroom', () => {
  assert.equal(resolveMaxPayloadBytes(undefined, 8 * MIB), 9 * MIB);
  assert.equal(resolveMaxPayloadBytes(undefined, 64 * 1024), 64 * 1024 + MIB);
  // A blank variable is how an operator "unsets" one in the Railway dashboard.
  assert.equal(resolveMaxPayloadBytes('', 8 * MIB), 9 * MIB);
  assert.equal(resolveMaxPayloadBytes('   ', 8 * MIB), 9 * MIB);
});

test('the frame bound can be overridden but a typo cannot break every update', () => {
  assert.equal(resolveMaxPayloadBytes('2097152', 8 * MIB), 2 * MIB);
  assert.equal(resolveMaxPayloadBytes(' 2097152.9 ', 8 * MIB), 2 * MIB);
  // Below 64 KiB, or not a number: every real update would close with 1009 and
  // the clients would reconnect into the same wall forever, so use the default.
  assert.equal(resolveMaxPayloadBytes('1024', 8 * MIB), 9 * MIB);
  assert.equal(resolveMaxPayloadBytes('0', 8 * MIB), 9 * MIB);
  assert.equal(resolveMaxPayloadBytes('-5', 8 * MIB), 9 * MIB);
  assert.equal(resolveMaxPayloadBytes('lots', 8 * MIB), 9 * MIB);
  assert.equal(resolveMaxPayloadBytes('Infinity', 8 * MIB), 9 * MIB);
  // Never past the largest document ceiling plus headroom, whatever is asked for.
  assert.equal(resolveMaxPayloadBytes('999999999999', 8 * MIB), 65 * MIB);
});

test('the authentication deadline defaults to 10 s and stays within 1 s to 60 s', () => {
  assert.equal(resolveAuthTimeoutMs(undefined), 10_000);
  assert.equal(resolveAuthTimeoutMs(''), 10_000);
  assert.equal(resolveAuthTimeoutMs('soon'), 10_000);
  assert.equal(resolveAuthTimeoutMs('15000'), 15_000);
  assert.equal(resolveAuthTimeoutMs('1500.7'), 1_500);
  assert.equal(resolveAuthTimeoutMs('1'), 1_000);
  assert.equal(resolveAuthTimeoutMs('0'), 1_000);
  assert.equal(resolveAuthTimeoutMs('86400000'), 60_000);
});

// The part of a net.Socket the upgrade refusal touches.
function fakeUpgradeSocket() {
  const socket = new EventEmitter();
  socket.written = null;
  socket.destroyed = false;
  socket.end = (data) => {
    socket.written = data;
    queueMicrotask(() => socket.emit('finish'));
  };
  socket.destroy = () => {
    socket.destroyed = true;
  };
  return socket;
}

test('an upgrade from a disallowed Origin is answered 403 and the hook ends the chain', async () => {
  const refused = [];
  const onUpgrade = createUpgradeAdmission({
    originGuard: createOriginGuard(['https://learn.example.com']),
    onRefused: (err) => refused.push(err.message),
  });
  const socket = fakeUpgradeSocket();

  // Hocuspocus stops quietly only when the hook rejects with nothing; any error
  // would be re-thrown out of the upgrade listener and take the process down.
  await assert.rejects(
    onUpgrade({ request: { headers: { origin: 'https://evil.example.com' } }, socket }),
    (reason) => reason === undefined,
  );
  assert.match(socket.written, /^HTTP\/1\.1 403 Forbidden\r\n/);
  assert.match(socket.written, /\r\nConnection: close\r\n/);
  assert.deepEqual(refused, ['origin not allowed: https://evil.example.com']);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(socket.destroyed, true, 'the connection is dropped once the refusal is flushed');
});

test('a refused upgrade survives the peer resetting the connection mid-refusal', async () => {
  const onUpgrade = createUpgradeAdmission({
    originGuard: createOriginGuard(['https://learn.example.com']),
  });
  const socket = fakeUpgradeSocket();
  await assert.rejects(onUpgrade({ request: { headers: {} }, socket }));
  // An EventEmitter throws on an 'error' nobody listens for, and nothing else
  // listens on a socket Node has already handed over as upgraded.
  assert.doesNotThrow(() => socket.emit('error', new Error('read ECONNRESET')));
  assert.equal(socket.destroyed, true);
});

test('an upgrade from an allowed Origin is left alone for the websocket server', async () => {
  const onUpgrade = createUpgradeAdmission({
    originGuard: createOriginGuard(['https://learn.example.com']),
    onRefused: () => assert.fail('nothing should be refused'),
  });
  const socket = fakeUpgradeSocket();
  await onUpgrade({ request: { headers: { origin: 'https://Learn.example.com/' } }, socket });
  assert.equal(socket.written, null);
  assert.equal(socket.destroyed, false);
});

test('without an allowlist an upgrade needs no Origin, matching the connect-time check', async () => {
  const onUpgrade = createUpgradeAdmission({ originGuard: createOriginGuard([]) });
  await onUpgrade({ request: { headers: {} }, socket: fakeUpgradeSocket() });
  await assert.rejects(
    onUpgrade({
      request: { headers: { origin: 'http://localhost:4321' } },
      socket: fakeUpgradeSocket(),
    }),
  );
});

// An upgrade request as the slots see it: the socket it arrived on, its peer,
// and the headers the platform's proxy added.
function upgradeRequest({ peer = '10.1.2.3', forwardedFor } = {}) {
  const socket = fakeUpgradeSocket();
  socket.remoteAddress = peer;
  return { headers: forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}, socket };
}

test('the client address is the hop the proxy appended, never one a client wrote', () => {
  const forwarded = (value) =>
    clientAddress(upgradeRequest({ forwardedFor: value }), { trustProxyHeaders: true });
  assert.equal(forwarded('203.0.113.7'), '203.0.113.7');
  // A client may send its own X-Forwarded-For; the proxy appends the real peer.
  assert.equal(forwarded('198.51.100.1, 203.0.113.7'), '203.0.113.7');
  assert.equal(forwarded('203.0.113.7, not-an-ip'), '203.0.113.7');
  assert.equal(forwarded('::ffff:203.0.113.7'), '203.0.113.7');
  // IPv6 is keyed by its /64: one host can source every socket from a fresh address in it.
  assert.equal(forwarded('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(forwarded('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64');
  assert.equal(forwarded('2001:db8:1:2::ffff'), forwarded('2001:db8:1:2:1::'));
  assert.notEqual(forwarded('2001:db8:1:2::1'), forwarded('2001:db8:1:3::1'));
  assert.equal(forwarded('2001:0db8:0000:0001::1'), '2001:db8:0:1::/64');
  assert.equal(forwarded('2001:db8::1.2.3.4'), '2001:db8:0:0::/64');
  assert.equal(forwarded('1:2:3:4:5:6:7:8'), '1:2:3:4::/64');
  assert.equal(forwarded('1:2::8'), '1:2:0:0::/64');
  assert.equal(forwarded('1:2:3:4:5::'), '1:2:3:4::/64');
  assert.equal(clientAddress(upgradeRequest({ peer: '2001:db8:5:6::9' })), '2001:db8:5:6::/64');

  const ignored = upgradeRequest({ peer: '198.51.100.9', forwardedFor: '203.0.113.7' });
  assert.equal(clientAddress(ignored, { trustProxyHeaders: false }), '198.51.100.9');
  assert.equal(clientAddress(upgradeRequest({ peer: '::ffff:198.51.100.9' })), '198.51.100.9');

  // Without a forwarded hop, a loopback or private peer is the proxy (the pad
  // API on loopback, the platform's network): no per-client key at all.
  for (const peer of [
    '127.0.0.1',
    '::1',
    '::ffff:127.0.0.1',
    '10.1.2.3',
    '100.64.0.9',
    'fd00::5',
  ]) {
    assert.equal(clientAddress(upgradeRequest({ peer })), '', peer);
  }
  assert.equal(clientAddress({ headers: {} }), '');
});

test('unauthenticated sockets are capped across the relay and per address', () => {
  const slots = createPreAuthSlots({
    maxSockets: 3,
    maxPerAddress: 2,
    addressOf: (req) => clientAddress(req, { trustProxyHeaders: true }),
  });
  const first = upgradeRequest({ forwardedFor: '203.0.113.7' });
  assert.equal(slots.acquire(first), null);
  assert.equal(slots.acquire(upgradeRequest({ forwardedFor: '203.0.113.7' })), null);
  assert.equal(slots.acquire(upgradeRequest({ forwardedFor: '203.0.113.7' })).status, 429);
  // Another client is still admitted, and a peer with no key only meets the global cap.
  assert.equal(slots.acquire(upgradeRequest({ forwardedFor: '203.0.113.8' })), null);
  assert.equal(slots.size, 3);
  assert.equal(slots.acquire(upgradeRequest()).status, 503);

  // Authenticating gives the slot back, once.
  slots.release(first);
  slots.release(first);
  assert.equal(slots.size, 2);
  assert.equal(slots.acquire(upgradeRequest({ forwardedFor: '203.0.113.7' })), null);

  // Unknown/empty-address sockets are bounded under their own cap (defaulting to
  // half of maxSockets) so they cannot starve real-IP peers out of the global pool.
  const unknownSlots = createPreAuthSlots({
    maxSockets: 10,
    maxPerAddress: 2,
    addressOf: (req) => clientAddress(req, { trustProxyHeaders: true }),
  });
  for (let i = 0; i < 5; i += 1) {
    assert.equal(unknownSlots.acquire(upgradeRequest()), null);
  }
  assert.equal(unknownSlots.acquire(upgradeRequest()).status, 429);
  assert.equal(unknownSlots.acquire(upgradeRequest({ forwardedFor: '198.51.100.9' })), null);
});

test('serializeByKey runs per-connection async hooks sequentially without leaking rejected chains', async () => {
  const queues = new WeakMap();
  const conn = {};
  const order = [];
  let releaseFirst;
  const first = serializeByKey(queues, conn, async () => {
    order.push('start-1');
    await new Promise((r) => {
      releaseFirst = r;
    });
    order.push('end-1');
    throw new Error('frame-1-rejected');
  });
  const second = serializeByKey(queues, conn, async () => {
    order.push('start-2');
    return 'ok-2';
  });
  await Promise.resolve();
  assert.deepEqual(order, ['start-1']);
  releaseFirst();
  await assert.rejects(first, /frame-1-rejected/);
  assert.equal(await second, 'ok-2');
  assert.deepEqual(order, ['start-1', 'end-1', 'start-2']);
});

test('a socket that closes before authenticating gives its slot back', () => {
  const slots = createPreAuthSlots({ maxSockets: 1, maxPerAddress: 1 });
  const request = upgradeRequest({ forwardedFor: '203.0.113.7' });
  assert.equal(slots.acquire(request), null);
  assert.equal(slots.acquire(upgradeRequest()).status, 503);

  request.socket.emit('close');
  assert.equal(slots.size, 0);
  assert.equal(request.socket.listenerCount('close'), 0);
  assert.equal(slots.acquire(upgradeRequest({ forwardedFor: '203.0.113.7' })), null);
});

test('an upgrade past the socket caps is refused before the handshake', async () => {
  const refused = [];
  const onUpgrade = createUpgradeAdmission({
    originGuard: createOriginGuard([]),
    slots: createPreAuthSlots({ maxSockets: 1, maxPerAddress: 1 }),
    onRefused: (err) => refused.push(err.message),
  });
  const admitted = upgradeRequest();
  await onUpgrade({ request: admitted, socket: admitted.socket });
  assert.equal(admitted.socket.written, null);

  const extra = upgradeRequest();
  await assert.rejects(
    onUpgrade({ request: extra, socket: extra.socket }),
    (reason) => reason === undefined,
  );
  assert.match(extra.socket.written, /^HTTP\/1\.1 503 Service Unavailable\r\n/);
  assert.deepEqual(refused, ['too many unauthenticated sockets']);
});

// A websocket as the guard sees it, with timers that only fire when told to. The
// budget is exactly 1000 bytes of payload (no per-frame charge) so the
// arithmetic in the tests reads at a glance.
function preAuthHarness(options) {
  const timers = [];
  const expired = [];
  const guard = createPreAuthGuard({
    deadlineMs: 10_000,
    budgetBytes: 1000,
    frameOverheadBytes: 0,
    onExpire: (info) => expired.push(info),
    setTimer: (fn, ms) => {
      const timer = { fn, ms, cleared: false, unref() {} };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      timer.cleared = true;
    },
    ...options,
  });
  const watch = ({ socket } = {}) => {
    const ws = new EventEmitter();
    ws.terminated = 0;
    ws.terminate = () => {
      ws.terminated += 1;
    };
    const request = socket ? { socket } : {};
    guard.watch(ws, request);
    return { ws, request, timer: timers.at(-1) };
  };
  return { guard, watch, expired };
}

test('a socket that has not authenticated by the deadline is terminated', () => {
  const { watch, expired } = preAuthHarness();
  const { ws, timer } = watch();
  assert.equal(timer.ms, 10_000);
  assert.equal(ws.terminated, 0);

  timer.fn();

  assert.equal(ws.terminated, 1);
  assert.deepEqual(expired, [{ reason: 'deadline', bytes: 0, frames: 0, limit: 1000 }]);
  assert.equal(ws.listenerCount('message'), 0);
  assert.equal(ws.listenerCount('close'), 0);
});

test('authenticating takes a socket off the clock for good', () => {
  const { guard, watch, expired } = preAuthHarness();
  const { ws, request, timer } = watch();

  guard.authenticated(request);

  assert.equal(timer.cleared, true);
  assert.equal(ws.listenerCount('message'), 0, 'no per-frame cost once authenticated');
  assert.equal(ws.listenerCount('close'), 0);
  // The budget no longer applies: a room's updates are bound by the frame limit alone.
  ws.emit('message', Buffer.alloc(5_000));
  assert.equal(ws.terminated, 0);
  assert.deepEqual(expired, []);
});

test('frames sent without authenticating are held to the budget, not just the deadline', () => {
  const { watch, expired } = preAuthHarness();
  const { ws } = watch();

  ws.emit('message', Buffer.alloc(400));
  ws.emit('message', Buffer.alloc(600));
  assert.equal(ws.terminated, 0, 'exactly the budget is still within it');

  ws.emit('message', Buffer.alloc(1));
  assert.equal(ws.terminated, 1);
  assert.deepEqual(expired, [{ reason: 'budget', bytes: 1001, frames: 3, limit: 1000 }]);
});

test('a single frame past the budget terminates the socket and releases its timer', () => {
  const { watch, expired } = preAuthHarness();
  const { ws, timer } = watch();

  ws.emit('message', Buffer.alloc(5_000));

  assert.equal(ws.terminated, 1);
  assert.equal(timer.cleared, true);
  assert.deepEqual(expired, [{ reason: 'budget', bytes: 5_000, frames: 1, limit: 1000 }]);
});

test('every frame is charged for more than its payload', () => {
  const { watch, expired } = preAuthHarness({ frameOverheadBytes: 100 });
  const { ws } = watch();

  // Nine one-byte frames are 909 against a budget of 1000...
  for (let sent = 0; sent < 9; sent += 1) ws.emit('message', Buffer.alloc(1));
  assert.equal(ws.terminated, 0);

  // ...and the tenth is 1010, though the payload is ten bytes in all.
  ws.emit('message', Buffer.alloc(1));
  assert.equal(ws.terminated, 1);
  assert.deepEqual(expired, [{ reason: 'budget', bytes: 10, frames: 10, limit: 1000 }]);
});

test('by default a handshake fits but a document-sized update or a flood of tiny frames does not', () => {
  const { watch, expired } = preAuthHarness({
    budgetBytes: undefined,
    frameOverheadBytes: undefined,
  });

  // What a legitimate client sends before the server has answered: the token, the
  // state vector of a document thousands of sessions have edited, its awareness,
  // and what it types while its token is minted and checked.
  const client = watch();
  const typing = Array.from({ length: 40 }, () => 40);
  for (const size of [600, 20_000, 500, ...typing]) client.ws.emit('message', Buffer.alloc(size));
  assert.equal(client.ws.terminated, 0);

  // Budgets are per socket: each starts from zero whatever the client above sent.
  const update = watch();
  update.ws.emit('message', Buffer.alloc(MIB));
  assert.equal(update.ws.terminated, 1, 'a document-sized update waits for authentication');

  const flood = watch();
  const tiny = Buffer.alloc(3);
  for (let sent = 0; sent < 1_000_000 && flood.ws.terminated === 0; sent += 1) {
    flood.ws.emit('message', tiny);
  }
  assert.equal(flood.ws.terminated, 1);
  const { frames } = expired.findLast((info) => info.reason === 'budget');
  assert.ok(frames > 100, `a handful of frames must never be refused, stopped at ${frames}`);
  assert.ok(frames < 1_000, `a million tiny frames must not be held, stopped at ${frames}`);
});

test('bytes still arriving count against the budget before their frame is complete', () => {
  const { guard, watch, expired } = preAuthHarness();
  const socket = new EventEmitter();
  const { ws } = watch({ socket });

  // A complete frame is read off the socket first and then delivered: charged once.
  socket.emit('data', Buffer.alloc(600));
  ws.emit('message', Buffer.alloc(590));
  assert.equal(ws.terminated, 0);

  // The header of a large frame and its first bytes: no message yet, and still too much.
  socket.emit('data', Buffer.alloc(401));
  assert.equal(ws.terminated, 1);
  assert.deepEqual(expired, [{ reason: 'budget', bytes: 1001, frames: 1, limit: 1000 }]);
  assert.equal(socket.listenerCount('data'), 0);

  const authed = watch({ socket });
  guard.authenticated(authed.request);
  assert.equal(socket.listenerCount('data'), 0, 'no per-chunk cost once authenticated');
});

test('watching a socket again replaces its clock instead of adding one', () => {
  const { guard, watch } = preAuthHarness();
  const socket = new EventEmitter();
  const first = watch({ socket });
  guard.watch(first.ws, first.request);
  assert.equal(first.timer.cleared, true);
  assert.equal(first.ws.listenerCount('message'), 1);
  assert.equal(socket.listenerCount('data'), 1);
});

test('a socket that closes on its own leaves nothing behind', () => {
  const { watch, expired } = preAuthHarness();
  const { ws, timer } = watch();

  ws.emit('close', 1006);

  assert.equal(timer.cleared, true);
  assert.equal(ws.listenerCount('message'), 0);
  assert.equal(ws.listenerCount('close'), 0);
  assert.equal(ws.terminated, 0);
  assert.deepEqual(expired, []);
});

test('each socket is on its own clock', () => {
  const { guard, watch, expired } = preAuthHarness();
  const first = watch();
  const second = watch();

  guard.authenticated(first.request);
  second.timer.fn();

  assert.equal(first.ws.terminated, 0);
  assert.equal(first.timer.cleared, true);
  assert.equal(second.ws.terminated, 1);
  assert.deepEqual(expired, [{ reason: 'deadline', bytes: 0, frames: 0, limit: 1000 }]);
});

test('authenticating a socket the guard has already dropped, or never saw, is harmless', () => {
  const { guard, watch } = preAuthHarness();
  const { ws, request, timer } = watch();
  timer.fn();

  assert.doesNotThrow(() => guard.authenticated(request));
  assert.doesNotThrow(() => guard.authenticated({}));
  assert.equal(ws.terminated, 1);
});

test('log lines are throttled to one per interval and carry the count they held back', () => {
  let clock = 1_000;
  const lines = [];
  const warn = createLogThrottle((line) => lines.push(line), { everyMs: 10_000, now: () => clock });

  warn('refused a');
  warn('refused b');
  clock += 9_999;
  warn('refused c');
  assert.deepEqual(lines, ['refused a']);

  clock += 1;
  warn('refused d');
  assert.deepEqual(lines, ['refused a', 'refused d (2 more since the last line)']);

  clock += 10_000;
  warn('refused e');
  assert.equal(lines.at(-1), 'refused e', 'a quiet interval resets the count');
});

test('one document is never the replica health: there is no per-document state to fail on', () => {
  // An oversized room used to fail /healthz for good, which restarted the relay
  // (and, embedded, failed the pad API's /readyz) and dropped every other room.
  const health = createPersistenceHealth();
  assert.equal('recordOversized' in health, false);
  assert.equal(health.status().ok, true);
});

// A client frame carrying `size` bytes of document content: varString(document),
// message type, sync step, then the update as a varUint8Array.
function contentFrame(size, { type = 0, step = 2, name = 'room-1' } = {}) {
  const varUint = (value) => {
    const bytes = [];
    let rest = value;
    while (rest > 127) {
      bytes.push((rest & 127) | 128);
      rest = Math.floor(rest / 128);
    }
    bytes.push(rest);
    return Buffer.from(bytes);
  };
  const doc = Buffer.from(name);
  return Buffer.concat([
    varUint(doc.length),
    doc,
    varUint(type),
    varUint(step),
    varUint(size),
    Buffer.alloc(size),
  ]);
}

test('only sync step 2 and update frames carry document content', () => {
  assert.equal(documentUpdateBytes(contentFrame(300)), 300);
  assert.equal(documentUpdateBytes(contentFrame(300, { step: 1 })), 300, 'sync step 2');
  assert.equal(documentUpdateBytes(contentFrame(300, { type: 4 })), 300, 'a sync reply');
  assert.equal(documentUpdateBytes(contentFrame(300, { step: 0 })), 0, 'sync step 1');
  assert.equal(documentUpdateBytes(contentFrame(300, { type: 1 })), 0, 'awareness');
  assert.equal(documentUpdateBytes(new Uint8Array([])), 0);
});

test('an update that would take a document past the ceiling is refused before it applies', () => {
  let size = 600;
  let measured = 0;
  const guard = createDocumentSizeGuard({
    maxDocumentBytes: 1000,
    measure: () => {
      measured += 1;
      return size;
    },
  });
  const room = { name: 'room-1' };

  // One update over the ceiling on its own needs no measuring.
  assert.throws(() => guard.admit(room, contentFrame(1001)), { reason: 'document-too-large' });
  assert.equal(measured, 0);

  guard.admit(room, contentFrame(300));
  assert.equal(measured, 1, 'measured once, on the first update after load');
  guard.admit(room, contentFrame(50));
  assert.equal(measured, 1, 'then estimated');
  // 600 + 300 + 50 + 100 crosses the ceiling: measure, and refuse on the real size.
  size = 960;
  assert.throws(() => guard.admit(room, contentFrame(100)), { reason: 'document-too-large' });
  assert.equal(measured, 2);

  // An estimate that overstated the document is corrected, not refused.
  size = 700;
  guard.admit(room, contentFrame(250));
  assert.equal(measured, 3);

  // Nothing that is not content is measured or refused.
  guard.admit(room, contentFrame(5000, { step: 0 }));
  assert.equal(measured, 3);
});

test('a stored size replaces the estimate, and an unloaded document starts over', () => {
  let size = 900;
  let measured = 0;
  const guard = createDocumentSizeGuard({
    maxDocumentBytes: 1000,
    measure: () => {
      measured += 1;
      return size;
    },
  });
  const room = { name: 'room-1' };
  assert.throws(() => guard.admit(room, contentFrame(200)), { reason: 'document-too-large' });
  assert.equal(measured, 1);

  // A store wrote the room at 100 bytes (say an earlier measure was stale).
  size = 100;
  guard.measured('room-1', 100);
  guard.admit(room, contentFrame(200));
  assert.equal(measured, 1, 'the stored size was used, not a fresh measure');

  guard.forget('room-1');
  guard.admit(room, contentFrame(200));
  assert.equal(measured, 2, 'a reloaded document is measured again');
});

test('an authenticated socket is held to a byte and a frame rate', () => {
  let clock = 0;
  const limit = createMessageRateLimit({
    bytesPerSecond: 1000,
    burstBytes: 4000,
    framesPerSecond: 10,
    burstFrames: 20,
    awarenessBytesPerSecond: 100,
    awarenessBurstBytes: 800,
    now: () => clock,
  });
  const socket = {};
  // One frame of the largest legal size always fits a full bucket.
  limit.charge(socket, contentFrame(3900));
  assert.throws(() => limit.charge(socket, contentFrame(200)), { reason: 'rate-limited' });
  clock += 1000;
  limit.charge(socket, contentFrame(200));

  // Sockets are charged separately; frames have their own budget.
  const other = {};
  for (let sent = 0; sent < 20; sent += 1) limit.charge(other, contentFrame(1));
  assert.throws(() => limit.charge(other, contentFrame(1)), { reason: 'rate-limited' });
  clock += 100;
  limit.charge(other, contentFrame(1));
});

test('a socket cannot re-authenticate in a loop, and an address only so fast', () => {
  let clock = 0;
  const limit = createAuthRateLimit({
    socketBurst: 2,
    socketPerSecond: 1,
    addressBurst: 3,
    addressPerSecond: 1,
    now: () => clock,
    addressOf: (req) => clientAddress(req, { trustProxyHeaders: true }),
  });
  // Close-then-Auth on one socket: every pass would be another authz call.
  const looping = upgradeRequest({ forwardedFor: '203.0.113.7' });
  limit.charge(looping);
  limit.charge(looping);
  assert.throws(() => limit.charge(looping), { reason: 'rate-limited' });

  // Fresh sockets from the same address share its budget; another address has its own.
  limit.charge(upgradeRequest({ forwardedFor: '203.0.113.7' }));
  assert.throws(() => limit.charge(upgradeRequest({ forwardedFor: '203.0.113.7' })), {
    reason: 'rate-limited',
  });
  limit.charge(upgradeRequest({ forwardedFor: '203.0.113.8' }));
  // An IPv6 host rotating addresses inside its /64 is one address.
  limit.charge(upgradeRequest({ forwardedFor: '2001:db8:1:2::1' }));
  limit.charge(upgradeRequest({ forwardedFor: '2001:db8:1:2::2' }));
  limit.charge(upgradeRequest({ forwardedFor: '2001:db8:1:2::3' }));
  assert.throws(() => limit.charge(upgradeRequest({ forwardedFor: '2001:db8:1:2::4' })), {
    reason: 'rate-limited',
  });

  // A socket with no address to key on (the proxy itself) is only paced per socket.
  const proxied = upgradeRequest({ peer: '127.0.0.1' });
  limit.charge(proxied);
  limit.charge(proxied);
  assert.throws(() => limit.charge(proxied), { reason: 'rate-limited' });

  clock += 2000;
  limit.charge(looping);
  limit.charge(upgradeRequest({ forwardedFor: '203.0.113.7' }));
});

test('a wall clock stepping backwards does not put an address in debt', () => {
  let clock = 1_000_000;
  const limit = createAuthRateLimit({
    socketBurst: 100,
    addressBurst: 3,
    addressPerSecond: 1,
    now: () => clock,
  });
  limit.charge(upgradeRequest({ forwardedFor: '203.0.113.9' }));
  clock -= 60_000;
  limit.charge(upgradeRequest({ forwardedFor: '203.0.113.9' }));
  limit.charge(upgradeRequest({ forwardedFor: '203.0.113.9' }));
});

test('the per-address auth budget forgets idle addresses before it grows past its cap', () => {
  let clock = 0;
  const limit = createAuthRateLimit({
    addressBurst: 2,
    addressPerSecond: 1,
    maxAddresses: 3,
    now: () => clock,
    addressOf: (req) => clientAddress(req, { trustProxyHeaders: true }),
  });
  const from = (address) => limit.charge(upgradeRequest({ forwardedFor: address }));
  from('203.0.113.1');
  from('203.0.113.2');
  from('203.0.113.3');
  from('203.0.113.4');
  assert.equal(limit.addressCount, 3);
  clock += 5000;
  from('203.0.113.5');
  assert.equal(limit.addressCount, 1, 'idle addresses, back to a full budget, are dropped');
});

test('awareness has a small budget of its own, which also caps one awareness frame', () => {
  let clock = 0;
  const limit = createMessageRateLimit({
    bytesPerSecond: 1_000_000,
    burstBytes: 1_000_000,
    framesPerSecond: 1000,
    burstFrames: 1000,
    awarenessBytesPerSecond: 100,
    awarenessBurstBytes: 800,
    now: () => clock,
  });
  const awareness = (size) => contentFrame(size, { type: 1 });
  assert.throws(() => limit.charge({}, awareness(900)), { reason: 'awareness-rate-limited' });

  const spectator = {};
  limit.charge(spectator, awareness(500));
  assert.throws(() => limit.charge(spectator, awareness(500)), {
    reason: 'awareness-rate-limited',
  });
  // Updates are not charged to awareness.
  limit.charge(spectator, contentFrame(50_000));
  clock += 5000;
  limit.charge(spectator, awareness(500));
});

test('a transient store error clears once the store recovers', () => {
  const health = createPersistenceHealth();
  health.recordError('connection terminated at secret-db.internal');
  const failed = health.status();
  assert.equal(failed.ok, false);
  assert.doesNotMatch(failed.detail, /secret-db/);
  health.clearError();
  assert.equal(health.status().ok, true);
});

test('authorization health stays red until an authoritative sweep recovers it', () => {
  const health = createPersistenceHealth();
  health.recordAuthzError('live authorization unavailable beyond its grace period');
  assert.equal(health.status().ok, false);
  assert.match(health.status().detail, /authorization degraded/);

  health.clearError();
  assert.equal(health.status().ok, false);
  health.clearAuthzError();
  assert.equal(health.status().ok, true);
});

test('authorization health degrades only after consecutive indeterminate sweeps', () => {
  const health = createPersistenceHealth();
  const tracker = createAuthzHealthTracker(health);
  assert.equal(AUTHZ_UNKNOWN_DENY_AFTER, 2);

  // One blip of the pad API: the connections are retried, /healthz stays green.
  assert.equal(tracker.record({ checked: 3, unknown: 1 }), false);
  assert.equal(health.status().ok, true);
  // The second in a row is what starts denying connections; now it is reported.
  assert.equal(tracker.record({ checked: 3, unknown: 3 }), true);
  assert.equal(health.status().ok, false);
  assert.match(health.status().detail, /authorization degraded/);
  assert.equal(tracker.record({ checked: 3, unknown: 1 }), true);

  // An authoritative sweep recovers it and resets the streak.
  assert.equal(tracker.record({ checked: 3, unknown: 0 }), false);
  assert.equal(health.status().ok, true);
  assert.equal(tracker.record({ checked: 3, unknown: 1 }), false);
  assert.equal(health.status().ok, true);
});

test('a sweep with nothing to check counts as authoritative', () => {
  const health = createPersistenceHealth();
  const tracker = createAuthzHealthTracker(health, { degradeAfter: 1 });
  assert.equal(tracker.record({ checked: 1, unknown: 1 }), true);
  assert.equal(health.status().ok, false);
  assert.equal(tracker.record({ checked: 0, unknown: 0 }), false);
  assert.equal(health.status().ok, true);
});

test('a hosted deploy is recognised from the same markers the pad API reads', () => {
  assert.equal(isHostedDeploy({}), false);
  assert.equal(isHostedDeploy({ APP_ENV: 'development', NODE_ENV: 'test' }), false);
  assert.equal(isHostedDeploy({ RAILWAY_ENVIRONMENT: 'production' }), true);
  assert.equal(isHostedDeploy({ RAILWAY_ENVIRONMENT_ID: 'abc' }), true);
  assert.equal(isHostedDeploy({ NODE_ENV: 'production' }), true);
  for (const name of ['APP_ENV', 'GO_ENV', 'ENVIRONMENT']) {
    assert.equal(isHostedDeploy({ [name]: 'production' }), true, name);
    assert.equal(isHostedDeploy({ [name]: 'prod' }), true, name);
    assert.equal(isHostedDeploy({ [name]: 'staging' }), false, name);
  }
  // The explicit flag the pad API forwards to the relay it spawns.
  assert.equal(isHostedDeploy({ HOCUSPOCUS_HOSTED: '1' }), true);
  assert.equal(isHostedDeploy({ HOCUSPOCUS_HOSTED: 'true' }), true);
  assert.equal(isHostedDeploy({ HOCUSPOCUS_HOSTED: '0' }), false);
  assert.equal(isHostedDeploy({ HOCUSPOCUS_HOSTED: '' }), false);
});

test('authz is disabled when no endpoint or secret is configured', () => {
  assert.equal(createDocumentAuthz({ endpoint: '', secret: 's' }), null);
  assert.equal(createDocumentAuthz({ endpoint: 'https://api/authz', secret: '' }), null);
});

test('authz denies on an explicit allowed:false and never leaks the sub into the URL', async () => {
  const calls = [];
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    origin: 'https://learn.example.com',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ allowed: false, reason: 'locked' }) };
    },
  });
  const verdict = await authz.check('interview:abc', 'profile-9');
  assert.deepEqual(verdict, { allowed: false, reason: 'locked' });
  assert.equal(calls[0].url, 'https://api.example.com/api/collab/authz');
  assert.equal(calls[0].init.headers['X-Collab-Secret'], 'shh');
  // The pad API 403s an Origin-less POST as a CSRF defense.
  assert.equal(calls[0].init.headers.Origin, 'https://learn.example.com');
  assert.deepEqual(JSON.parse(calls[0].init.body), { document: 'interview:abc', sub: 'profile-9' });
});

test('authz fails open when the pad API is unreachable or erroring', async () => {
  const down = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED https://secret-api.internal/authz?token=secret-marker');
    },
  });
  const downVerdict = await down.check('doc', 'sub');
  assert.equal(downVerdict.allowed, true);
  assert.equal(downVerdict.indeterminate, true);
  assert.equal(downVerdict.reason, 'authz unreachable');
  assert.doesNotMatch(downVerdict.reason, /secret-api|secret-marker/);

  const broken = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  });
  const brokenVerdict = await broken.check('doc', 'sub');
  assert.equal(brokenVerdict.allowed, true);
  assert.equal(brokenVerdict.indeterminate, true);
});

test('authz fails closed after a second consecutive unknown check', async () => {
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
  });
  const first = await authz.check('doc', 'sub');
  assert.equal(first.allowed, true);
  assert.equal(first.indeterminate, true);
  const second = await authz.check('doc', 'sub');
  assert.equal(second.allowed, false);
  assert.match(second.reason, /after retries/);
  // The API never answered: the denial is still an unknown for health reporting.
  assert.equal(second.indeterminate, true);
});

test('a pad API outage degrades authorization health on the sweep that starts denying', async () => {
  const registry = createConnectionRegistry();
  registry.track({ documentName: 'doc', sub: 'guest', connection: {} });
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => ({ ok: false, status: 503, body: null, json: async () => ({}) }),
  });
  const health = createPersistenceHealth();
  const tracker = createAuthzHealthTracker(health);
  // The same per-verdict accounting server.mjs runs for every sweep.
  const sweep = async () => {
    let checked = 0;
    let unknown = 0;
    const revoked = await sweepRevocations(registry, authz, (_entry, verdict) => {
      checked += 1;
      if (verdict.indeterminate) unknown += 1;
    });
    tracker.record({ checked, unknown });
    return revoked;
  };

  assert.equal(await sweep(), 0);
  assert.equal(health.status().ok, true);
  assert.equal(await sweep(), 1);
  assert.equal(health.status().ok, false);
  assert.match(health.status().detail, /authorization degraded/);
});

test('connect-time admission refuses a revoked token and leaves the sweep streak alone', async () => {
  let answer = {
    ok: true,
    status: 200,
    json: async () => ({ allowed: false, reason: 'removed from the interview' }),
  };
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => answer,
  });
  assert.equal(await authz.admits('interview:abc', 'guest', 'gth-1'), false);
  answer = { ok: false, status: 403, body: null, json: async () => ({}) };
  assert.equal(await authz.admits('interview:abc', 'guest', 'gth-1'), false);
  answer = { ok: true, status: 200, json: async () => ({ allowed: true }) };
  assert.equal(await authz.admits('interview:abc', 'guest', 'gth-1'), true);

  // Connect-time admission fails closed on an outage while leaving the live
  // connection sweep's retry budget untouched.
  answer = { ok: false, status: 503, body: null, json: async () => ({}) };
  assert.equal(await authz.admits('interview:abc', 'guest', 'gth-1'), false);
  assert.equal(await authz.admits('interview:abc', 'guest', 'gth-1'), false);
  const first = await authz.check('interview:abc', 'guest', 'gth-1');
  assert.equal(first.allowed, true);
  assert.equal(first.indeterminate, true);
});

test('authz reads readOnly from an allowed verdict, and only from an allowed one', async () => {
  let body = { allowed: true, readOnly: true };
  let status = 200;
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => ({ ok: status < 400, status, body: null, json: async () => body }),
  });
  assert.deepEqual(await authz.check('room', 'guest'), { allowed: true, readOnly: true });
  assert.deepEqual(await authz.admission('room', 'guest'), {
    allowed: true,
    readOnly: true,
    deny: [],
  });
  // Only a boolean true counts; a writable verdict carries no flag at all.
  for (const readOnly of ['true', 1, false, undefined]) {
    body = { allowed: true, readOnly };
    assert.deepEqual(await authz.check('room', 'guest'), { allowed: true }, String(readOnly));
    assert.deepEqual(await authz.admission('room', 'guest'), {
      allowed: true,
      readOnly: false,
      deny: [],
    });
  }
  body = { allowed: false, readOnly: true, reason: 'canvas locked' };
  assert.deepEqual(await authz.check('room', 'guest'), { allowed: false, reason: 'canvas locked' });
  assert.deepEqual(await authz.admission('room', 'guest'), { allowed: false, readOnly: false });
  // Connect-time admission fails closed on an outage (indeterminate: true so
  // live-connection /revoke callers can distinguish an outage from a denial).
  status = 503;
  const unknown = await authz.check('room', 'guest');
  assert.equal(unknown.indeterminate, true);
  assert.equal(unknown.readOnly, undefined);
  assert.deepEqual(await authz.admission('room', 'guest'), {
    allowed: false,
    indeterminate: true,
    readOnly: false,
  });
});

test('a connection follows the room: an authoritative verdict decides read-only both ways', () => {
  assert.equal(connectionReadOnly({ allowed: true }), false);
  assert.equal(connectionReadOnly({ allowed: true, readOnly: true }), true);
  // Nothing to change on a denial (the connection closes) or an unknown answer.
  assert.equal(connectionReadOnly({ allowed: false, reason: 'revoked' }), undefined);
  assert.equal(
    connectionReadOnly({ allowed: true, indeterminate: true, reason: 'authz unreachable' }),
    undefined,
  );
  assert.equal(connectionReadOnly(undefined), undefined);
});

test('lifting read-only asks the client to resync what the relay refused', () => {
  const resynced = [];
  const resync = (connection) => resynced.push(connection);
  const connection = { readOnly: true };
  applyConnectionAccess(connection, undefined, resync);
  assert.equal(connection.readOnly, true, 'an unknown verdict changes nothing');
  applyConnectionAccess(connection, true, resync);
  assert.deepEqual(resynced, []);
  applyConnectionAccess(connection, false, resync);
  assert.equal(connection.readOnly, false);
  assert.deepEqual(
    resynced,
    [connection],
    'refused updates are pending until the client resends them',
  );
  applyConnectionAccess(connection, false, resync);
  assert.equal(resynced.length, 1, 'an already writable connection is not resynced again');
  applyConnectionAccess(connection, true, resync);
  assert.equal(connection.readOnly, true);
  assert.equal(resynced.length, 1, 'a lock needs no resync');
});

test('the sweep makes a guest read-only when the host locks, and writable again on unlock', async () => {
  const registry = createConnectionRegistry();
  const room = 'BOARDROOM123';
  const guest = { documentName: room, sub: 'guest', ro: false, connection: { readOnly: false } };
  const watcher = { documentName: room, sub: 'watcher', ro: true, connection: { readOnly: true } };
  registry.track(guest);
  registry.track(watcher);
  let locked = true;
  let down = false;
  const verdict = () => (locked ? { allowed: true, readOnly: true } : { allowed: true });
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () =>
      down
        ? { ok: false, status: 503, body: null, json: async () => ({}) }
        : { ok: true, status: 200, json: async () => verdict() },
  });
  const resynced = [];
  // The same per-verdict step server.mjs runs for every allowed connection.
  const sweep = () =>
    sweepRevocations(registry, authz, (entry, verdict) => {
      applyConnectionAccess(entry.connection, connectionReadOnly(verdict), (connection) =>
        resynced.push(connection),
      );
    });

  await sweep();
  assert.equal(guest.connection.readOnly, true);
  locked = false;
  down = true;
  await sweep();
  assert.equal(guest.connection.readOnly, true, 'an unknown answer changes nothing');
  down = false;
  await sweep();
  assert.equal(guest.connection.readOnly, false);
  // Minted `ro` while the board was locked: the unlock reaches it too, instead
  // of leaving it unable to save until its socket happens to reconnect.
  assert.equal(watcher.connection.readOnly, false, 'a stale read-only token is lifted');
  assert.deepEqual(new Set(resynced), new Set([guest.connection, watcher.connection]));
});

test('a client frame of a type no client sends is refused', () => {
  const doc = new Y.Doc();
  const frame = (message) => message.toUint8Array();
  const sync = frame(
    new OutgoingMessage('BOARDROOM123').createSyncMessage().writeFirstSyncStepFor(doc),
  );
  const broadcast = frame(
    new OutgoingMessage('BOARDROOM123').writeBroadcastStateless('{"type":"x"}'),
  );
  const stateless = frame(new OutgoingMessage('BOARDROOM123').writeStateless('{"type":"x"}'));
  assert.equal(messageTypeOf(sync), 0);
  assert.equal(messageTypeOf(stateless), 5);
  assert.equal(messageTypeOf(broadcast), 6);
  // A long document name moves the type past a multi-byte length prefix.
  const longName = 'interview:'.padEnd(300, 'x');
  assert.equal(messageTypeOf(frame(new OutgoingMessage(longName).writeBroadcastStateless('x'))), 6);
  assert.equal(messageTypeOf(new Uint8Array([])), undefined);
  assert.equal(messageTypeOf(new Uint8Array([5, 1, 2])), undefined, 'cut short');

  assert.doesNotThrow(() => assertClientMessage(sync));
  assert.doesNotThrow(() => assertClientMessage(stateless));
  assert.doesNotThrow(() => assertClientMessage(new Uint8Array([])));
  assert.throws(() => assertClientMessage(broadcast), /may not broadcast/);
});

test('documentNameOf reads a frame name exactly as the library does', () => {
  const named = (bytes) => new Uint8Array([bytes.length, ...bytes, 0]);
  const sync = new OutgoingMessage('BOARDROOM123').createSyncMessage().toUint8Array();
  assert.equal(documentNameOf(sync), 'BOARDROOM123');
  // lib0 keeps a leading BOM, so this is another document to the library and
  // must not read as the bound one.
  assert.equal(documentNameOf(named([0xef, 0xbb, 0xbf, 0x58])), '﻿X');
  // lib0 refuses invalid UTF-8; it must not decode to some other name here.
  assert.equal(documentNameOf(named([0x58, 0xff])), undefined);
  assert.equal(documentNameOf(new Uint8Array([5, 0x58])), undefined, 'cut short');
});

test('authz treats a malformed success response as indeterminate', async () => {
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({}) }),
  });
  const verdict = await authz.check('doc', 'sub');
  assert.equal(verdict.allowed, true);
  assert.equal(verdict.indeterminate, true);
  assert.match(verdict.reason, /invalid response/);
});

test('authz fails closed immediately on 401/403', async () => {
  for (const status of [401, 403]) {
    const authz = createDocumentAuthz({
      endpoint: 'https://api.example.com/api/collab/authz',
      secret: 'shh',
      fetchImpl: async () => ({ ok: false, status, json: async () => ({}) }),
    });
    const verdict = await authz.check('doc', 'sub');
    assert.equal(verdict.allowed, false, `status ${status} must revoke`);
    assert.equal(verdict.indeterminate, undefined);
    assert.match(verdict.reason, /authz denied/);
  }
});

test('the revocation sweep closes only the connections the pad API now denies', async () => {
  const registry = createConnectionRegistry();
  const host = { documentName: 'interview:abc', sub: 'owner' };
  const guest = { documentName: 'interview:abc', sub: 'guest' };
  registry.track(host);
  const untrackGuest = registry.track(guest);

  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async (_url, init) => {
      const { sub } = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        json: async () =>
          sub === 'guest' ? { allowed: false, reason: 'canvas locked' } : { allowed: true },
      };
    },
  });

  const closed = [];
  const revoked = await sweepRevocations(registry, authz, (entry, verdict) => {
    if (!verdict.allowed) closed.push([entry.sub, verdict.reason]);
  });
  assert.equal(revoked, 1);
  assert.deepEqual(closed, [['guest', 'canvas locked']]);

  untrackGuest();
  assert.equal(registry.size, 1);
  const survivors = await sweepRevocations(registry, authz, (_entry, verdict) => {
    assert.equal(verdict.allowed, true, 'host must survive');
  });
  assert.equal(survivors, 0);
});

test('the revocation sweep is a no-op when authz is not configured', async () => {
  const registry = createConnectionRegistry();
  registry.track({ documentName: 'doc', sub: 'guest' });
  assert.equal(await sweepRevocations(registry, null, () => assert.fail('nothing to revoke')), 0);
});

test('a document recheck checks its current members together and skips other rooms', async () => {
  const registry = createConnectionRegistry();
  const room = 'classroom';
  for (const sub of ['first', 'second', 'second']) {
    registry.track({ documentName: room, sub });
  }
  registry.track({ documentName: 'other-room', sub: 'another' });
  const remove = registry.track({ documentName: room, sub: 'left' });
  remove();
  const calls = [];
  const released = [];
  const seen = [];
  const checking = sweepRevocations(
    registry,
    {
      check(documentName, sub) {
        calls.push([documentName, sub]);
        return new Promise((resolve) => released.push(() => resolve({ allowed: true })));
      },
    },
    (entry) => seen.push(entry.sub),
    { documentName: room, concurrency: 2 },
  );
  try {
    assert.deepEqual(calls, [
      [room, 'first'],
      [room, 'second'],
    ]);
  } finally {
    for (const release of released) release();
  }
  await checking;
  assert.deepEqual(seen.sort(), ['first', 'second', 'second']);
});

test('the revocation sweep checks connections with bounded concurrency', async () => {
  const registry = createConnectionRegistry();
  for (let index = 0; index < 7; index += 1) {
    registry.track({ documentName: `doc-${index}`, sub: `guest-${index}` });
  }
  let active = 0;
  let maxActive = 0;
  const authz = {
    async check() {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setImmediate(resolve));
      active -= 1;
      return { allowed: true };
    },
  };

  await sweepRevocations(registry, authz, () => undefined, { concurrency: 3 });

  assert.equal(maxActive, 3);
  assert.equal(active, 0);
});

test('an indeterminate verdict is reported before slower checks finish', async () => {
  const registry = createConnectionRegistry();
  registry.track({ documentName: 'slow-doc', sub: 'slow' });
  registry.track({ documentName: 'down-doc', sub: 'down' });
  let releaseSlow;
  const slow = new Promise((resolve) => {
    releaseSlow = resolve;
  });
  const authz = {
    async check(_documentName, sub) {
      if (sub === 'slow') await slow;
      return sub === 'down'
        ? { allowed: true, indeterminate: true, reason: 'unreachable' }
        : { allowed: true };
    },
  };
  const seen = [];
  let finished = false;
  const sweep = sweepRevocations(registry, authz, (_entry, verdict) => seen.push(verdict), {
    concurrency: 2,
  }).then(() => {
    finished = true;
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(finished, false);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].indeterminate, true);
  releaseSlow();
  await sweep;
});

test('overlapping authorization timer ticks share one bounded sweep', async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const sweep = createNonOverlappingSweep(async () => {
    calls += 1;
    await gate;
    return calls;
  });

  const first = sweep();
  const overlapping = sweep();
  assert.equal(first, overlapping);
  assert.equal(calls, 0);
  await Promise.resolve();
  assert.equal(calls, 1);
  release();
  await first;
  await sweep();
  assert.equal(calls, 2);
});

test('the revocation sweep checks each document and user once, however many tabs are open', async () => {
  const registry = createConnectionRegistry();
  const tabs = [1, 2, 3].map((tab) => ({ documentName: 'room', sub: 'guest', gth: '', tab }));
  for (const tab of tabs) registry.track(tab);
  registry.track({ documentName: 'room', sub: 'host', gth: '' });
  const calls = [];
  const authz = {
    async check(documentName, sub) {
      calls.push(`${documentName}/${sub}`);
      return sub === 'guest' ? { allowed: false, reason: 'canvas locked' } : { allowed: true };
    },
  };

  const closed = [];
  const revoked = await sweepRevocations(registry, authz, (entry, verdict) => {
    if (!verdict.allowed) closed.push(entry.tab);
  });

  assert.deepEqual(calls.sort(), ['room/guest', 'room/host']);
  assert.equal(revoked, 3, 'every tab of the revoked guest is closed');
  assert.deepEqual(closed.sort(), [1, 2, 3]);
});

test('one unreachable sweep does not deny a learner with two tabs open', async () => {
  const registry = createConnectionRegistry();
  registry.track({ documentName: 'room', sub: 'guest', gth: '' });
  registry.track({ documentName: 'room', sub: 'guest', gth: '' });
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });

  const verdicts = [];
  await sweepRevocations(registry, authz, (_entry, verdict) => verdicts.push(verdict));
  assert.equal(verdicts.length, 2);
  assert.ok(verdicts.every((verdict) => verdict.allowed && verdict.indeterminate));
});

test('forgetting a document and user resets its retry streak', async () => {
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  const registry = createConnectionRegistry();
  const untrack = registry.track({ documentName: 'room', sub: 'guest' });

  assert.equal((await authz.check('room', 'guest')).allowed, true);
  untrack();
  assert.equal(registry.has('room', 'guest'), false);
  authz.forget('room', 'guest');
  assert.equal((await authz.check('room', 'guest')).allowed, true, 'the streak starts over');
});

function unreachableAuthz(onCheck = () => {}) {
  return createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => {
      onCheck();
      throw new Error('offline');
    },
  });
}

test('one unreachable sweep does not deny a user holding two guest tokens in a room', async () => {
  const registry = createConnectionRegistry();
  // The host's own tab, and the guest link opened in a second tab by the same user.
  registry.track({ documentName: 'room', sub: 'owner', gth: '' });
  registry.track({ documentName: 'room', sub: 'owner', gth: 'guest-link' });

  const verdicts = [];
  await sweepRevocations(registry, unreachableAuthz(), (_entry, verdict) => verdicts.push(verdict));

  assert.equal(verdicts.length, 2);
  assert.ok(verdicts.every((verdict) => verdict.allowed && verdict.indeterminate));
});

test('a streak re-created by a check that outlived its last connection is dropped', async () => {
  const registry = createConnectionRegistry();
  const untrack = registry.track({ documentName: 'room', sub: 'guest', gth: 'link' });
  let closeDuringCheck = true;
  // The tab closes (and its close forgets the streak) while the first check is in flight.
  const authz = unreachableAuthz(() => {
    if (!closeDuringCheck) return;
    closeDuringCheck = false;
    untrack();
    authz.forget('room', 'guest', 'link');
  });

  await sweepRevocations(registry, authz, () => undefined);

  registry.track({ documentName: 'room', sub: 'guest', gth: 'link' });
  const verdict = await authz.check('room', 'guest', 'link');
  assert.equal(verdict.allowed, true, 'a reconnect starts a fresh streak instead of being denied');
});

test('the registry still reports a key open until its last connection closes', () => {
  const registry = createConnectionRegistry();
  const closeFirst = registry.track({ documentName: 'room', sub: 'guest', gth: 'link' });
  const closeSecond = registry.track({ documentName: 'room', sub: 'guest', gth: 'link' });
  registry.track({ documentName: 'room', sub: 'guest', gth: '' });

  closeFirst();
  closeFirst();
  assert.equal(registry.has('room', 'guest', 'link'), true, 'a repeated close counts once');
  closeSecond();
  assert.equal(registry.has('room', 'guest', 'link'), false);
  assert.equal(registry.has('room', 'guest'), true);
  assert.equal(registry.size, 1);
});

test('integer settings treat blank and non-numeric values as unset, then clamp', () => {
  const bounds = { fallback: 60_000, min: 5_000, max: 300_000 };
  assert.equal(resolveIntSetting(undefined, bounds), 60_000);
  assert.equal(resolveIntSetting('', bounds), 60_000);
  assert.equal(resolveIntSetting('  ', bounds), 60_000);
  assert.equal(resolveIntSetting('soon', bounds), 60_000);
  assert.equal(resolveIntSetting('0', bounds), 5_000);
  assert.equal(resolveIntSetting(' 12345.9 ', bounds), 12_345);
  assert.equal(resolveIntSetting('9999999', bounds), 300_000);
});

test('authz releases the body of a non-2xx response it does not read', async () => {
  const cancelled = [];
  const response = (status) => ({
    ok: false,
    status,
    body: { cancel: async () => cancelled.push(status) },
    json: async () => {
      throw new Error('unexpected read');
    },
  });
  for (const status of [403, 503]) {
    const authz = createDocumentAuthz({
      endpoint: 'https://api/authz',
      secret: 's',
      fetchImpl: async () => response(status),
    });
    await authz.check('doc', 'u1');
  }
  assert.deepEqual(cancelled, [403, 503]);
});

/** A server document the host built, and a guest's copy of it whose updates are captured. */
function boardWithGuest() {
  const server = new Y.Doc();
  server.getMap('nodes').set('n1', { id: 'n1' });
  server.getMap('nodes').set('n-old', { id: 'n-old' });
  server.getMap('nodes').delete('n-old');
  server.getMap('comments').set('c1', { id: 'c1' });
  const panel = new Y.Map();
  server.getMap('subdocs').set('wb', panel);
  panel.set('kind', 'whiteboard');
  const guest = new Y.Doc();
  Y.applyUpdate(guest, Y.encodeStateAsUpdate(server));
  const updates = [];
  guest.on('update', (update) => updates.push(update));
  const last = () => updates[updates.length - 1];
  return { server, guest, last };
}

const GRAPH = new Set(['nodes', 'edges', 'meta']);

test('updateWritesRoots finds writes to the canvas graph however the update names them', () => {
  const { server, guest, last } = boardWithGuest();
  guest.getMap('comments').set('c2', { id: 'c2' });
  assert.equal(updateWritesRoots(server, last(), GRAPH), false, 'a new comment');
  guest.getMap('comments').set('c1', { id: 'c1', resolved: true });
  assert.equal(updateWritesRoots(server, last(), GRAPH), false, 'an overwritten comment');
  guest.getMap('subdocs').get('wb').set('strokes', 3);
  assert.equal(updateWritesRoots(server, last(), GRAPH), false, 'panel content, nested');
  guest.transact(() => {
    const fresh = new Y.Map();
    guest.getMap('subdocs').set('wb2', fresh);
    fresh.set('kind', 'notes');
  });
  assert.equal(updateWritesRoots(server, last(), GRAPH), false, 'a new nested panel');

  // Overwriting a key names no parent: it is the previous value's neighbour.
  guest.getMap('nodes').set('n1', { id: 'n1', x: 9 });
  assert.equal(updateWritesRoots(server, last(), GRAPH), true, 'an overwritten node');
  guest.getMap('edges').set('e1', { id: 'e1' });
  assert.equal(updateWritesRoots(server, last(), GRAPH), true, 'a new edge');
  const fresh = boardWithGuest();
  fresh.guest.getMap('nodes').delete('n1');
  assert.equal(updateWritesRoots(fresh.server, fresh.last(), GRAPH), true, 'a deleted node');
  assert.equal(updateWritesRoots(fresh.server, fresh.last(), new Set()), false, 'nothing denied');
  assert.equal(updateWritesRoots(server, new Uint8Array([1, 2, 3]), GRAPH), true, 'malformed');
});

test("updateWritesRoots ignores deletions the server already has in a guest's sync step 2", () => {
  const { server, guest } = boardWithGuest();
  guest.getMap('comments').set('c3', { id: 'c3' });
  // A sync step 2 carries the guest's whole delete set, the host's old
  // deletion of n-old included.
  const step2 = Y.encodeStateAsUpdate(guest, Y.encodeStateVector(server));
  assert.equal(updateWritesRoots(server, step2, GRAPH), false);
  guest.getMap('meta').set('rev', 2);
  assert.equal(
    updateWritesRoots(server, Y.encodeStateAsUpdate(guest, Y.encodeStateVector(server)), GRAPH),
    true,
  );
});

function varUintBytes(value) {
  const bytes = [];
  while (value > 127) {
    bytes.push((value & 127) | 128);
    value = Math.floor(value / 128);
  }
  bytes.push(value);
  return bytes;
}

test('updateWritesRoots refuses a delete aimed at clocks the update does not insert', () => {
  const host = new Y.Doc();
  host.getMap('nodes').set('n1', 'existing');
  const server = new Y.Doc();
  Y.applyUpdate(server, Y.encodeStateAsUpdate(host));
  const state = Y.getState(server.store, host.clientID);
  // No structs; a delete set of the host's next million clocks. Yjs would park
  // it as a pending delete and delete the host's next node on arrival.
  const forged = new Uint8Array([
    0,
    1,
    ...varUintBytes(host.clientID),
    1,
    ...varUintBytes(state),
    ...varUintBytes(1_000_000),
  ]);
  assert.deepEqual([...writtenDeniedRoots(server, forged, GRAPH)], ['*']);
  // Deleting what the same update inserts stays allowed.
  const guest = new Y.Doc();
  Y.applyUpdate(guest, Y.encodeStateAsUpdate(server));
  const before = Y.encodeStateVector(guest);
  guest.getMap('comments').set('c1', 'draft');
  guest.getMap('comments').delete('c1');
  assert.deepEqual(
    [...writtenDeniedRoots(server, Y.encodeStateAsUpdate(guest, before), GRAPH)],
    [],
  );
});

test('updateWritesRoots resolves stored ids through the document, not a decoy in the update', () => {
  const host = new Y.Doc();
  host.getMap('nodes').set('n1', { id: 'n1', x: 1 });
  const server = new Y.Doc();
  Y.applyUpdate(server, Y.encodeStateAsUpdate(host));
  const guest = new Y.Doc();
  Y.applyUpdate(guest, Y.encodeStateAsUpdate(server));
  const before = Y.encodeStateVector(guest);
  guest.getMap('nodes').set('n1', { id: 'n1', x: 999 });
  const write = Y.encodeStateAsUpdate(guest, before);
  // Drop the write's delete set (Yjs deletes the old value by itself) and add
  // a struct reusing the stored node's id, parented to an allowed root.
  const ds = Buffer.from([1, ...varUintBytes(host.clientID), 1, 0, 1]);
  assert.ok(
    Buffer.from(write)
      .subarray(write.length - ds.length)
      .equals(ds),
  );
  const structsOnly = new Uint8Array([...write.subarray(0, write.length - ds.length), 0]);
  const decoy = new Y.Doc();
  decoy.clientID = host.clientID;
  decoy.getMap('comments').set('decoy', 'x');
  const forged = Y.mergeUpdates([Y.encodeStateAsUpdate(decoy), structsOnly]);
  assert.deepEqual([...writtenDeniedRoots(server, forged, GRAPH)], ['nodes']);
});

test('documentUpdateOf reads the update out of a sync update or step 2 frame only', () => {
  const doc = new Y.Doc();
  doc.getMap('comments').set('c1', 1);
  const update = Y.encodeStateAsUpdate(doc);
  const frame = new OutgoingMessage('BOARDROOM123').createSyncMessage().writeUpdate(update);
  assert.deepEqual(documentUpdateOf(frame.toUint8Array()), update);
  const step1 = new OutgoingMessage('BOARDROOM123').createSyncMessage().writeFirstSyncStepFor(doc);
  assert.equal(documentUpdateOf(step1.toUint8Array()), null);
  assert.equal(documentUpdateOf(new Uint8Array([])), null);
});

test('authz carries the deny list of an allowed verdict, and only of an authoritative one', async () => {
  let body = { allowed: true, deny: ['nodes', 'edges', 7] };
  const authz = createDocumentAuthz({
    endpoint: 'https://api.example.com/api/collab/authz',
    secret: 'shh',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => body }),
  });
  const verdict = await authz.check('room', 'guest');
  assert.deepEqual(verdict, { allowed: true, deny: ['nodes', 'edges'] });
  assert.deepEqual(connectionDeny(verdict), ['nodes', 'edges']);
  assert.deepEqual(await authz.admission('room', 'guest'), {
    allowed: true,
    readOnly: false,
    deny: ['nodes', 'edges'],
  });
  body = { allowed: true };
  assert.deepEqual(
    connectionDeny(await authz.check('room', 'guest')),
    [],
    'an allowed verdict lifts it',
  );
  assert.equal(connectionDeny({ allowed: true, indeterminate: true }), undefined);
  assert.equal(connectionDeny({ allowed: false }), undefined);
});

test('a scope-violation hold stays read-only across sweeps until the violated root is allowed', () => {
  const { server, guest, last } = boardWithGuest();
  guest.getMap('nodes').set('n-denied', { id: 'n-denied' });
  const violated = writtenDeniedRoots(server, last(), GRAPH);
  assert.deepEqual([...violated], ['nodes']);

  const resynced = [];
  const resync = (c) => resynced.push(c);
  const connection = { readOnly: false };
  holdConnectionForScope(connection, violated);
  assert.equal(connection.readOnly, true);

  // Next 60s sweep: guest is still writable overall, but `nodes` is still denied.
  // Lifting readOnly here would make SyncStep2 re-send `n-denied` and loop forever.
  applyConnectionAccess(connection, false, resync, ['nodes', 'edges', 'meta']);
  assert.equal(connection.readOnly, true);
  assert.equal(resynced.length, 0);

  // Host grants node moves (`deny: []`): hold lifts cleanly and resyncs once.
  applyConnectionAccess(connection, false, resync, []);
  assert.equal(connection.readOnly, false);
  assert.equal(resynced.length, 1);

  // A malformed / unplaceable update (`*`) names no root: an honest client's
  // update only referenced structs the relay refused, so the next writable
  // verdict lifts it and resyncs instead of wedging the socket read-only.
  const malformedConn = { readOnly: false };
  holdConnectionForScope(
    malformedConn,
    writtenDeniedRoots(server, new Uint8Array([1, 2, 3]), GRAPH),
  );
  assert.equal(malformedConn.readOnly, true);
  applyConnectionAccess(malformedConn, false, resync, ['nodes', 'edges', 'meta']);
  assert.equal(malformedConn.readOnly, false);
  assert.equal(resynced.length, 2);

  // `*` alongside a still-denied root stays held by that root.
  const mixedConn = { readOnly: false };
  holdConnectionForScope(mixedConn, ['*', 'nodes']);
  applyConnectionAccess(mixedConn, false, resync, ['nodes']);
  assert.equal(mixedConn.readOnly, true);
  assert.equal(resynced.length, 2);
});

test('updateWritesRoots follows a >64-deep chain of separate Y.Text structs without false quarantine', () => {
  const server = new Y.Doc();
  server.getText('notes').insert(0, 'seed');
  const guest = new Y.Doc();
  Y.applyUpdate(guest, Y.encodeStateAsUpdate(server));
  // Prepends do not merge: each struct's only link is its right neighbour.
  const text = guest.getText('notes');
  for (let i = 0; i < 150; i += 1) text.insert(0, 'x');
  const step2 = Y.encodeStateAsUpdate(guest, Y.encodeStateVector(server));
  assert.ok(Y.decodeUpdate(step2).structs.length > 64);
  assert.equal(updateWritesRoots(server, step2, GRAPH), false);
});

test('updateWritesRoots handles >64 chained Y.Array / Y.Text insertions on allowed roots without false quarantine', () => {
  const server = new Y.Doc();
  const strokes = server.getArray('strokes');
  strokes.insert(0, ['seed']);
  const guest = new Y.Doc();
  Y.applyUpdate(guest, Y.encodeStateAsUpdate(server));

  // 150 separate single-item insertions produce a 150-deep origin chain in SyncStep2.
  const guestStrokes = guest.getArray('strokes');
  for (let i = 0; i < 150; i += 1) {
    guestStrokes.push([`pt-${i}`]);
  }
  const step2 = Y.encodeStateAsUpdate(guest, Y.encodeStateVector(server));
  assert.equal(updateWritesRoots(server, step2, GRAPH), false);
});

// --- client id ownership ----------------------------------------------------

const HOST = { owner: 'host', deny: new Set() };
const GUEST = { owner: 'guest', deny: GRAPH };

/** The relay's copy of a document; ownership keys documents by name. */
function relayDoc(name = 'room', state) {
  const doc = Object.assign(new Y.Doc(), { name });
  if (state) Y.applyUpdate(doc, state);
  return doc;
}

/** A peer synced to `server`, writing under `clientID` when one is given. */
function peerOf(server, clientID) {
  const peer = new Y.Doc();
  Y.applyUpdate(peer, Y.encodeStateAsUpdate(server));
  // Set after syncing: Yjs gives a doc a new id when a remote update moves its own.
  if (clientID !== undefined) peer.clientID = clientID;
  return peer;
}

/** Applies `change` to `peer` and returns the update it sends for it. */
function editOf(peer, change) {
  const before = Y.encodeStateVector(peer);
  change(peer);
  return Y.encodeStateAsUpdate(peer, before);
}

/** What the relay does with a writable connection's update: judge it, apply it if allowed. */
function relay(ownership, server, update, writer, { live = true } = {}) {
  const violated = ownership.admit(server, update, { ...writer, claim: live });
  if (violated.size === 0) Y.applyUpdate(server, update);
  return [...violated];
}

/** A peer's sync step 2 to `server`: everything it holds that the relay lacks. */
function stepTwoOf(peer, server) {
  return Y.encodeStateAsUpdate(peer, Y.encodeStateVector(server));
}

test("a guest cannot insert under the host's client id, however it places the structs", () => {
  const ownership = createClientOwnership();
  const server = relayDoc();
  const host = new Y.Doc();
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(host, (d) => d.getMap('nodes').set('n1', 1)),
      HOST,
    ),
    [],
  );
  assert.equal(ownership.ownerOf('room', host.clientID), 'host');
  const hostClock = Y.getState(server.store, host.clientID);

  // At the host's next clock, in a root the guest may write: the root check
  // alone passes it, and Yjs would then drop the host's real item there.
  const atNext = editOf(peerOf(server, host.clientID), (d) => d.getMap('comments').set('c1', 'x'));
  assert.deepEqual([...writtenDeniedRoots(server, atNext, GRAPH)], []);
  assert.deepEqual(relay(ownership, server, atNext, GUEST), ['*']);
  assert.deepEqual(
    relay(ownership, server, atNext, GUEST, { live: false }),
    ['*'],
    'in a sync step 2',
  );

  // Past it, leaving a gap Yjs parks the struct behind until the host fills it.
  const forger = peerOf(server, host.clientID);
  forger.getMap('comments').set('c1', 'unsent');
  const gap = editOf(forger, (d) => d.getMap('comments').set('c2', 'x'));
  assert.deepEqual(relay(ownership, server, gap, GUEST), ['*']);

  // A garbage-collected range, which names no root at all.
  const gc = new Uint8Array([
    1,
    1,
    ...varUintBytes(host.clientID),
    ...varUintBytes(hostClock),
    0,
    ...varUintBytes(1_000_000),
    0,
  ]);
  assert.deepEqual([...writtenDeniedRoots(server, gc, GRAPH)], []);
  assert.deepEqual(relay(ownership, server, gc, GUEST), ['*']);

  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(host, (d) => d.getMap('nodes').set('n2', 2)),
      HOST,
    ),
    [],
  );
  assert.deepEqual(server.getMap('nodes').toJSON(), { n1: 1, n2: 2 });
  assert.equal(server.getMap('comments').size, 0);
});

test("a guest's own client id stays its own across edits, reconnects and other guests", () => {
  const ownership = createClientOwnership();
  const server = relayDoc();
  const host = new Y.Doc();
  relay(
    ownership,
    server,
    editOf(host, (d) => d.getMap('nodes').set('n1', 1)),
    HOST,
  );

  const guest = peerOf(server);
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(guest, (d) => d.getMap('comments').set('c1', 'a')),
      GUEST,
    ),
    [],
  );
  assert.equal(ownership.ownerOf('room', guest.clientID), 'guest');
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(guest, (d) => d.getMap('comments').set('c1', 'b')),
      GUEST,
    ),
    [],
  );

  // Another guest cannot write under it.
  const other = peerOf(server, guest.clientID);
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(other, (d) => d.getMap('comments').set('c2', 'x')),
      {
        owner: 'other-guest',
        deny: GRAPH,
      },
    ),
    ['*'],
  );

  // A reconnect is the same user and the same client id: its sync step 2
  // carries what it wrote while away, and its next edit lands.
  guest.getMap('comments').set('c3', 'offline');
  assert.deepEqual(relay(ownership, server, stepTwoOf(guest, server), GUEST, { live: false }), []);
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(guest, (d) => d.getMap('comments').set('c4', 'back')),
      GUEST,
    ),
    [],
  );

  // The host's edits land throughout, comments included.
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(host, (d) => d.getMap('comments').set('h1', 'x')),
      HOST,
    ),
    [],
  );
  assert.deepEqual(server.getMap('comments').toJSON(), {
    c1: 'b',
    c3: 'offline',
    c4: 'back',
    h1: 'x',
  });
});

test('client owners outlive a document unload, so a reload keeps them', () => {
  const ownership = createClientOwnership();
  let server = relayDoc();
  // A host id whose history is only a comment: nothing in it says it is the host's.
  const host = new Y.Doc();
  relay(
    ownership,
    server,
    editOf(host, (d) => d.getMap('comments').set('h1', 'x')),
    HOST,
  );
  const guest = peerOf(server);
  relay(
    ownership,
    server,
    editOf(guest, (d) => d.getMap('comments').set('g1', 'x')),
    GUEST,
  );

  ownership.unloaded('room');
  server = relayDoc('room', Y.encodeStateAsUpdate(server));
  const forged = editOf(peerOf(server, host.clientID), (d) => d.getMap('comments').set('c2', 'x'));
  assert.deepEqual(relay(ownership, server, forged, GUEST), ['*']);
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(guest, (d) => d.getMap('comments').set('g2', 'x')),
      GUEST,
    ),
    [],
  );
});

test('after a restart a guest adopts its own client id again, not one that wrote what it is denied', () => {
  const before = createClientOwnership();
  const server = relayDoc();
  const host = new Y.Doc();
  relay(
    before,
    server,
    editOf(host, (d) => d.getMap('nodes').set('n1', 1)),
    HOST,
  );
  const guest = peerOf(server);
  relay(
    before,
    server,
    editOf(guest, (d) => d.getMap('comments').set('g1', 'x')),
    GUEST,
  );
  // A thread the guest deleted: the relay garbage-collects its contents.
  relay(
    before,
    server,
    editOf(guest, (d) => {
      const thread = new Y.Map();
      d.getMap('comments').set('thread', thread);
      thread.set('body', 'x');
    }),
    GUEST,
  );
  relay(
    before,
    server,
    editOf(guest, (d) => d.getMap('comments').delete('thread')),
    GUEST,
  );

  // Restarted: nobody owns anything, and the guest keeps its client id.
  const ownership = createClientOwnership();
  const restarted = relayDoc('room', Y.encodeStateAsUpdate(server));
  assert.ok(
    Y.decodeUpdate(Y.encodeStateAsUpdate(restarted)).structs.some((s) => s instanceof Y.GC),
  );

  // A sync step 2 is judged but claims nothing; the guest's next edit does.
  guest.getMap('comments').set('g2', 'offline');
  assert.deepEqual(
    relay(ownership, restarted, stepTwoOf(guest, restarted), GUEST, { live: false }),
    [],
  );
  assert.equal(ownership.ownerOf('room', guest.clientID), undefined);
  assert.deepEqual(
    relay(
      ownership,
      restarted,
      editOf(guest, (d) => d.getMap('comments').set('g3', 'x')),
      GUEST,
    ),
    [],
  );
  assert.equal(ownership.ownerOf('room', guest.clientID), 'guest');

  // The host's id wrote the canvas graph: a guest denied it cannot adopt it.
  const forged = editOf(peerOf(restarted, host.clientID), (d) =>
    d.getMap('comments').set('c1', 'x'),
  );
  assert.deepEqual(relay(ownership, restarted, forged, GUEST), ['*']);
  assert.deepEqual(
    relay(
      ownership,
      restarted,
      editOf(host, (d) => d.getMap('nodes').set('n2', 2)),
      HOST,
    ),
    [],
  );
  assert.equal(ownership.ownerOf('room', host.clientID), 'host');
  assert.deepEqual(restarted.getMap('nodes').toJSON(), { n1: 1, n2: 2 });
});

test("a guest's sync step 2 replaying structs the relay lost waits for their owner to restore them", () => {
  const before = createClientOwnership();
  const server = relayDoc();
  const host = new Y.Doc();
  relay(
    before,
    server,
    editOf(host, (d) => d.getMap('nodes').set('n1', 1)),
    HOST,
  );
  const guest = peerOf(server);
  relay(
    before,
    server,
    editOf(guest, (d) => d.getMap('comments').set('g1', 'x')),
    GUEST,
  );
  const stored = Y.encodeStateAsUpdate(server);

  // The last edits of each reach the other peer, then the relay dies before
  // storing them.
  const hostLost = editOf(host, (d) => d.getMap('nodes').set('n2', 2));
  const guestLost = editOf(guest, (d) => d.getMap('comments').set('g2', 'x'));
  Y.applyUpdate(guest, hostLost);
  Y.applyUpdate(host, guestLost);

  const ownership = createClientOwnership();
  const restarted = relayDoc('room', stored);
  // The guest is back first. Its sync step 2 carries the host's lost node:
  // refused, which costs the guest a resync.
  assert.deepEqual(
    relay(ownership, restarted, stepTwoOf(guest, restarted), GUEST, { live: false }),
    ['*'],
  );

  // The host's step 2 restores both edits, and claims neither id.
  assert.deepEqual(
    relay(ownership, restarted, stepTwoOf(host, restarted), HOST, { live: false }),
    [],
  );
  assert.equal(ownership.ownerOf('room', guest.clientID), undefined);
  assert.deepEqual(restarted.getMap('nodes').toJSON(), { n1: 1, n2: 2 });

  // The guest's resync goes through, and so does its next edit.
  guest.getMap('comments').set('g3', 'while held');
  assert.deepEqual(
    relay(ownership, restarted, stepTwoOf(guest, restarted), GUEST, { live: false }),
    [],
  );
  assert.deepEqual(
    relay(
      ownership,
      restarted,
      editOf(guest, (d) => d.getMap('comments').set('g4', 'x')),
      GUEST,
    ),
    [],
  );
  assert.deepEqual(Object.keys(restarted.getMap('comments').toJSON()).sort(), [
    'g1',
    'g2',
    'g3',
    'g4',
  ]);
});

test('retained client owners are dropped after retainMs, oldest unload first past the cap', () => {
  let t = 0;
  const ownership = createClientOwnership({ retainMs: 1000, maxRetainedClients: 2, now: () => t });
  const writers = {};
  const docs = {};
  for (const name of ['a', 'b', 'c', 'd']) {
    docs[name] = relayDoc(name);
    writers[name] = new Y.Doc();
    relay(
      ownership,
      docs[name],
      editOf(writers[name], (d) => d.getMap('comments').set('k', name)),
      {
        owner: `user-${name}`,
        deny: new Set(),
      },
    );
  }
  const ownerIn = (name) => ownership.ownerOf(name, writers[name].clientID);

  ownership.unloaded('a');
  ownership.unloaded('b');
  assert.equal(ownerIn('a'), 'user-a');
  ownership.unloaded('c');
  assert.equal(ownerIn('a'), undefined, 'three retained ids are past the cap of two');
  assert.equal(ownerIn('b'), 'user-b');

  // A reload takes a document's owners back; they are not retained any more.
  const reloaded = relayDoc('b', Y.encodeStateAsUpdate(docs.b));
  assert.deepEqual(
    relay(
      ownership,
      reloaded,
      editOf(writers.b, (d) => d.getMap('comments').set('k', 'again')),
      {
        owner: 'user-b',
        deny: new Set(),
      },
    ),
    [],
  );
  t = 1000;
  ownership.unloaded('d');
  assert.equal(ownerIn('c'), undefined, 'retained for retainMs');
  assert.equal(ownerIn('b'), 'user-b', 'loaded again');
  assert.equal(ownerIn('d'), 'user-d');
});

test('isLiveUpdate tells a sync update from a sync step 2 and other frames', () => {
  const doc = new Y.Doc();
  doc.getMap('comments').set('c1', 1);
  const update = Y.encodeStateAsUpdate(doc);
  const live = new OutgoingMessage('ROOM').createSyncMessage().writeUpdate(update).toUint8Array();
  assert.equal(isLiveUpdate(live), true);
  const step2 = new Uint8Array([
    4,
    ...Buffer.from('ROOM'),
    0,
    1,
    ...varUintBytes(update.length),
    ...update,
  ]);
  assert.deepEqual(documentUpdateOf(step2), update);
  assert.equal(isLiveUpdate(step2), false);
  const step1 = new OutgoingMessage('ROOM').createSyncMessage().writeFirstSyncStepFor(doc);
  assert.equal(isLiveUpdate(step1.toUint8Array()), false);
  assert.equal(isLiveUpdate(new Uint8Array([])), false);
});

test('a blank PORT counts as unset, so HOCUSPOCUS_PORT or the default still applies', () => {
  assert.equal(resolveListenPort({ PORT: '', HOCUSPOCUS_PORT: '4321' }), 4321);
  assert.equal(resolveListenPort({ PORT: '  ' }), 1234);
  assert.equal(resolveListenPort({}), 1234);
  assert.equal(resolveListenPort({ PORT: '8080', HOCUSPOCUS_PORT: '4321' }), 8080);
  assert.equal(resolveListenPort({ PORT: 'abc' }), null);
  assert.equal(resolveListenPort({ HOCUSPOCUS_PORT: '70000' }), null);
});

test('clientOwnership.recordAwareness claims clientIDs before first edit and blocks spoofing', () => {
  const ownership = createClientOwnership();
  const server = relayDoc('room');
  const host = new Y.Doc();
  const buildAwarenessFrame = (docName, clientId, state) => {
    const json = Buffer.from(JSON.stringify(state));
    const update = Buffer.concat([
      Buffer.from(varUintBytes(1)),
      Buffer.from(varUintBytes(clientId)),
      Buffer.from(varUintBytes(1)),
      Buffer.from(varUintBytes(json.length)),
      json,
    ]);
    const docBuf = Buffer.from(docName);
    return new Uint8Array(
      Buffer.concat([
        Buffer.from(varUintBytes(docBuf.length)),
        docBuf,
        Buffer.from(varUintBytes(1)),
        Buffer.from(varUintBytes(update.length)),
        update,
      ]),
    );
  };

  // Host only sends Awareness (e.g. cursor movement), never a Yjs edit.
  ownership.recordAwareness(server, buildAwarenessFrame('room', host.clientID, { cursor: 1 }), {
    owner: HOST.owner,
    deny: HOST.deny,
  });
  assert.equal(ownership.ownerOf('room', host.clientID), HOST.owner);

  // Restricted guest cannot forge Yjs edits under host.clientID or spoof Awareness.
  const forged = editOf(peerOf(server, host.clientID), (d) => d.getMap('comments').set('c1', 'x'));
  assert.deepEqual(relay(ownership, server, forged, GUEST), ['*']);
  assert.throws(
    () =>
      ownership.recordAwareness(server, buildAwarenessFrame('room', host.clientID, null), {
        owner: GUEST.owner,
        deny: GUEST.deny,
      }),
    /awareness-client-mismatch/,
  );

  // Spectator may broadcast its own unowned clientID without claiming or throwing.
  ownership.recordAwareness(server, buildAwarenessFrame('room', 987654, { cursor: 2 }), {
    owner: 'spectator',
    deny: new Set(),
    readOnly: true,
  });
  assert.equal(ownership.ownerOf('room', 987654), undefined);
  assert.throws(
    () =>
      ownership.recordAwareness(server, buildAwarenessFrame('room', host.clientID, { x: 1 }), {
        owner: 'spectator',
        deny: new Set(),
        readOnly: true,
      }),
    /awareness-client-mismatch/,
  );
});

test('clientOwnership caps awareness frame entries, per-owner clientIDs, and per-room retained entries', () => {
  const buildMultiAwarenessFrame = (docName, entries) => {
    const chunks = [Buffer.from(varUintBytes(entries.length))];
    for (const [clientId, state] of entries) {
      const json = Buffer.from(JSON.stringify(state));
      chunks.push(
        Buffer.from(varUintBytes(clientId)),
        Buffer.from(varUintBytes(1)),
        Buffer.from(varUintBytes(json.length)),
        json,
      );
    }
    const update = Buffer.concat(chunks);
    const docBuf = Buffer.from(docName);
    return new Uint8Array(
      Buffer.concat([
        Buffer.from(varUintBytes(docBuf.length)),
        docBuf,
        Buffer.from(varUintBytes(1)),
        Buffer.from(varUintBytes(update.length)),
        update,
      ]),
    );
  };

  const ownership = createClientOwnership({
    maxClientsPerOwner: 3,
    // Every id here is released as soon as it is stalest; idleness has its own test.
    releaseIdleMs: 0,
    maxAwarenessEntries: 2,
    maxRetainedClients: 4,
    maxRetainedPerDocument: 2,
  });
  const server = relayDoc('room');

  // A single awareness frame declaring more than maxAwarenessEntries is refused.
  assert.throws(
    () =>
      ownership.recordAwareness(
        server,
        buildMultiAwarenessFrame('room', [
          [101, { c: 1 }],
          [102, { c: 2 }],
          [103, { c: 3 }],
        ]),
        { owner: HOST.owner, deny: HOST.deny },
      ),
    /awareness-too-many-clients/,
  );
  assert.equal(ownership.ownerOf('room', 101), undefined);

  // Per-(document, owner) cap: a 4th distinct clientID releases the owner's stalest one.
  ownership.recordAwareness(
    server,
    buildMultiAwarenessFrame('room', [
      [1, { c: 1 }],
      [2, { c: 2 }],
    ]),
    { owner: GUEST.owner, deny: GUEST.deny },
  );
  ownership.recordAwareness(server, buildMultiAwarenessFrame('room', [[3, { c: 3 }]]), {
    owner: GUEST.owner,
    deny: GUEST.deny,
  });
  ownership.recordAwareness(server, buildMultiAwarenessFrame('room', [[4, { c: 4 }]]), {
    owner: GUEST.owner,
    deny: GUEST.deny,
  });
  assert.equal(ownership.ownerOf('room', 4), GUEST.owner);
  assert.equal(ownership.ownerOf('room', 1), undefined);

  // Restricted admit() claims a new clientID past the cap the same way.
  const extraGuest = peerOf(server, 444);
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(extraGuest, (d) => d.getMap('comments').set('x', 1)),
      GUEST,
    ),
    [],
  );
  assert.equal(ownership.ownerOf('room', 444), GUEST.owner);
  assert.equal(ownership.ownerOf('room', 2), undefined);

  // Unrestricted admit() caps stored ownership at maxClientsPerOwner without growing unbounded.
  for (let i = 1; i <= 5; i += 1) {
    const h = peerOf(server, 2000 + i);
    assert.deepEqual(
      relay(
        ownership,
        server,
        editOf(h, (d) => d.getMap('nodes').set(`n${i}`, i)),
        HOST,
      ),
      [],
    );
  }
  assert.equal(ownership.ownerOf('room', 2001), undefined);
  assert.equal(ownership.ownerOf('room', 2002), undefined);
  assert.equal(ownership.ownerOf('room', 2003), HOST.owner);
  assert.equal(ownership.ownerOf('room', 2005), HOST.owner);

  // Unloading a busy room caps its retained slice to maxRetainedPerDocument so unrelated rooms survive.
  const other = relayDoc('other-room');
  const otherHost = new Y.Doc();
  relay(
    ownership,
    other,
    editOf(otherHost, (d) => d.getMap('nodes').set('o1', 1)),
    {
      owner: 'other-host',
      deny: new Set(),
    },
  );
  ownership.unloaded('other-room');
  // 'room' has 6 live owners (3 guest + 3 host), but can contribute at most 2 to retained (cap=4).
  ownership.unloaded('room');
  assert.equal(
    ownership.ownerOf('other-room', otherHost.clientID),
    'other-host',
    'one unloaded room must not evict unrelated retained rooms',
  );
});

test('clientAddress ignores spoofed X-Forwarded-For from non-proxy peers, skips proxy hops, and unmaps uppercase ::FFFF:', () => {
  // Direct public peer: X-Forwarded-For is ignored even when trustProxyHeaders is true.
  const directSpoof = upgradeRequest({ peer: '198.51.100.9', forwardedFor: '203.0.113.7' });
  assert.equal(clientAddress(directSpoof, { trustProxyHeaders: true }), '198.51.100.9');

  // Missing socket remoteAddress must not trust X-Forwarded-For.
  assert.equal(
    clientAddress({ headers: { 'x-forwarded-for': '203.0.113.7' } }, { trustProxyHeaders: true }),
    '',
  );

  // Multi-hop internal proxy chain: walk right-to-left skipping PROXY_PEERS until first client IP.
  assert.equal(
    clientAddress(
      upgradeRequest({
        peer: '::FFFF:127.0.0.1',
        forwardedFor: '198.51.100.1, 203.0.113.7, 10.0.0.5, ::FFFF:127.0.0.1',
      }),
      { trustProxyHeaders: true },
    ),
    '203.0.113.7',
  );

  // Uppercase ::FFFF: mapped IPv4 in both peer and XFF is normalized cleanly.
  assert.equal(clientAddress(upgradeRequest({ peer: '::FFFF:198.51.100.9' })), '198.51.100.9');
  assert.equal(clientAddress(upgradeRequest({ peer: '::FFFF:127.0.0.1' })), '');
  assert.equal(
    clientAddress(upgradeRequest({ peer: '10.1.2.3', forwardedFor: '::FFFF:203.0.113.9' }), {
      trustProxyHeaders: true,
    }),
    '203.0.113.9',
  );
  // All-proxy XFF chain yields '' rather than bucketing every user under an internal proxy IP.
  assert.equal(
    clientAddress(upgradeRequest({ peer: '10.1.2.3', forwardedFor: '10.0.0.1, 127.0.0.1' })),
    '',
  );
});

test('clientOwnership releases an owner’s stalest client id instead of locking them out after many reloads', () => {
  let t = 0;
  const ownership = createClientOwnership({ maxClientsPerOwner: 4, now: () => t });
  const server = relayDoc('room');
  const awareness = (clientId) => {
    const json = Buffer.from(JSON.stringify({ cursor: 1 }));
    const update = Buffer.concat([
      Buffer.from(varUintBytes(1)),
      Buffer.from(varUintBytes(clientId)),
      Buffer.from(varUintBytes(1)),
      Buffer.from(varUintBytes(json.length)),
      json,
    ]);
    const name = Buffer.from('room');
    return new Uint8Array(
      Buffer.concat([
        Buffer.from(varUintBytes(name.length)),
        name,
        Buffer.from(varUintBytes(1)),
        Buffer.from(varUintBytes(update.length)),
        update,
      ]),
    );
  };

  // Each reload is a new random id; the first id stays in use (an open tab).
  ownership.recordAwareness(server, awareness(1000), { owner: HOST.owner, deny: HOST.deny });
  for (let id = 1001; id <= 1010; id += 1) {
    t += 20_000;
    ownership.recordAwareness(server, awareness(1000), { owner: HOST.owner, deny: HOST.deny });
    ownership.recordAwareness(server, awareness(id), { owner: HOST.owner, deny: HOST.deny });
  }
  assert.equal(ownership.ownerOf('room', 1000), HOST.owner);
  assert.equal(ownership.ownerOf('room', 1010), HOST.owner);
  assert.equal(ownership.ownerOf('room', 1001), undefined);

  // Ids still in use are never released, so a guest cannot adopt a live tab's
  // id: with every id renewed within releaseIdleMs, a new one is refused.
  for (const id of [1000, 1008, 1009, 1010]) {
    ownership.recordAwareness(server, awareness(id), { owner: HOST.owner, deny: HOST.deny });
  }
  assert.throws(
    () =>
      ownership.recordAwareness(server, awareness(2000), { owner: HOST.owner, deny: HOST.deny }),
    /awareness-client-limit/,
  );
  const burstTab = new Y.Doc();
  assert.deepEqual(
    relay(
      ownership,
      server,
      editOf(peerOf(server, burstTab.clientID), (d) => d.getMap('m').set('burst', 1)),
      HOST,
    ),
    [],
  );
  assert.equal(ownership.ownerOf('room', burstTab.clientID), undefined);
  for (const id of [1000, 1008, 1009, 1010]) {
    assert.equal(ownership.ownerOf('room', id), HOST.owner);
  }

  // Edits keep claiming past the cap once the other tabs have gone quiet, and
  // the cap holds after a reload of the document.
  t += 60_000;
  for (let i = 0; i < 6; i += 1) {
    t += 20_000;
    ownership.recordAwareness(server, awareness(1000), { owner: HOST.owner, deny: HOST.deny });
    const tab = new Y.Doc();
    assert.deepEqual(
      relay(
        ownership,
        server,
        editOf(peerOf(server, tab.clientID), (d) => d.getMap('m').set(`k${i}`, i)),
        HOST,
      ),
      [],
    );
    assert.equal(ownership.ownerOf('room', tab.clientID), HOST.owner);
  }
  ownership.unloaded('room');
  const guestTab = new Y.Doc();
  const edit = editOf(peerOf(server, guestTab.clientID), (d) => d.getMap('comments').set('c', 1));
  for (let i = 0; i < 6; i += 1) {
    t += 20_000;
    const tab = new Y.Doc();
    assert.deepEqual(
      relay(
        ownership,
        server,
        editOf(peerOf(server, tab.clientID), (d) => d.getMap('comments').set(`g${i}`, i)),
        GUEST,
      ),
      [],
    );
  }
  t += 20_000;
  assert.deepEqual(relay(ownership, server, edit, GUEST), []);
  assert.equal(ownership.ownerOf('room', guestTab.clientID), GUEST.owner);
  assert.equal(ownership.ownerOf('room', 1000), HOST.owner);
});

test('hasUnsafeClientBlocksV1 rejects duplicate client blocks including empty trailing block', () => {
  const doc = new Y.Doc();
  doc.getMap('comments').set('a', 'ok');
  const valid = Y.encodeStateAsUpdate(doc);
  assert.equal(hasUnsafeClientBlocksV1(valid), false);

  // Build an update with Block 1: GC(client=42, clock=0, len=3), Block 2: client=42, numStructs=0, DS=(42, 0, 3)
  const forged = new Uint8Array([
    2, // numStateUpdates = 2
    1, // block 1 numStructs = 1
    42, // client = 42
    0, // start clock = 0
    0, // info = GC
    3, // len = 3
    0, // block 2 numStructs = 0
    42, // duplicate client = 42
    0, // start clock = 0
    1, // delete set: 1 client
    42, // client = 42
    1, // 1 range
    0, // clock = 0
    3, // len = 3
  ]);
  assert.equal(hasUnsafeClientBlocksV1(forged), true);
  assert.deepEqual([...writtenDeniedRoots(relayDoc('room'), forged, new Set(['nodes']))], ['*']);
});

test('hasUnsafeClientBlocksV1 advances clock by actual struct length and catches overflow', () => {
  const doc = new Y.Doc();
  doc.getText('t').insert(0, 'aé😀');
  assert.equal(hasUnsafeClientBlocksV1(Y.encodeStateAsUpdate(doc)), false);

  // ContentString "ab" has len=2, starting near MAX_SAFE_INTEGER overflows clock.
  // start clock = 2^53 - 2 (9007199254740990) -> varUint encoding:
  const overflowStart = varUintBytes(Number.MAX_SAFE_INTEGER - 1);
  const forged = new Uint8Array([
    1, // numStateUpdates
    1, // numStructs
    7, // client
    ...overflowStart, // clock = MAX_SAFE_INTEGER - 1
    4, // info = ContentString (cantCopyParentInfo = 0, wait let's set parentYKey)
    1, // hasParentYKey = true
    1, 116, // "t"
    2, 97, 98, // "ab" (len = 2 -> clock becomes MAX_SAFE_INTEGER + 1)
    0, // delete set length = 0
  ]);
  assert.equal(hasUnsafeClientBlocksV1(forged), true);
});

test('recordAwareness blocks clock poisoning, read-only null tombstones, and prunes stale meta', () => {
  const ownership = createClientOwnership({ maxClientsPerOwner: 2 });
  const doc = relayDoc('room');
  const frame = (clientId, clock, state) => {
    const json = Buffer.from(JSON.stringify(state));
    const update = Buffer.concat([
      Buffer.from(varUintBytes(1)),
      Buffer.from(varUintBytes(clientId)),
      Buffer.from(varUintBytes(clock)),
      Buffer.from(varUintBytes(json.length)),
      json,
    ]);
    const name = Buffer.from('room');
    return new Uint8Array(
      Buffer.concat([
        Buffer.from(varUintBytes(name.length)),
        name,
        Buffer.from(varUintBytes(1)),
        Buffer.from(varUintBytes(update.length)),
        update,
      ]),
    );
  };
  assert.throws(
    () =>
      ownership.recordAwareness(doc, frame(101, 2_000_000_000, { c: 1 }), {
        owner: 'u1',
        readOnly: false,
      }),
    /invalid-awareness-clock/,
  );
  assert.throws(
    () =>
      ownership.recordAwareness(doc, frame(202, 1, null), {
        owner: 'spec',
        readOnly: true,
      }),
    /awareness-client-mismatch/,
  );
  ownership.recordAwareness(doc, frame(301, 1, { x: 1 }), { owner: 'spec', readOnly: true });
  ownership.recordAwareness(doc, frame(302, 1, { x: 2 }), { owner: 'spec', readOnly: true });
  assert.throws(
    () => ownership.recordAwareness(doc, frame(303, 1, { x: 3 }), { owner: 'spec', readOnly: true }),
    /awareness-client-limit/,
  );
  // Spectator may clear its own tracked ID cleanly, freeing the slot.
  ownership.recordAwareness(doc, frame(301, 2, null), { owner: 'spec', readOnly: true });
  ownership.recordAwareness(doc, frame(303, 1, { x: 3 }), { owner: 'spec', readOnly: true });

  const meta = new Map();
  for (let i = 0; i < 300; i += 1) meta.set(i, { lastUpdated: 0 });
  const states = new Map([[1, { active: true }]]);
  const removed = pruneAwarenessMeta(
    { awareness: { meta, states } },
    { maxEntries: 256, maxIdleMs: 1000, now: () => 5000 },
  );
  assert.equal(removed, 299);
  assert.equal(meta.size, 1);
});

test('createAuthRateLimit applies bounded fallback bucket when address is empty', () => {
  const lim = createAuthRateLimit({
    socketBurst: 100,
    addressBurst: 1,
    addressPerSecond: 0.001,
    addressOf: () => '',
  });
  for (let i = 0; i < 4; i += 1) lim.charge({});
  assert.throws(() => lim.charge({}), /rate-limited/);
});
