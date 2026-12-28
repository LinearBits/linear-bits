import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer as createHttpServer, request as httpRequest } from 'node:http';
import { createServer, connect as netConnect } from 'node:net';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import * as Y from 'yjs';

// What a peer can cost the relay before it has proved who it is. Hocuspocus
// queues every frame that arrives ahead of a document's Auth message with no
// size or count bound and never closes a socket that does not authenticate, so
// these run the real server.mjs and talk to it over a real socket: the limits
// live in how server.mjs wires the library, which no unit test of policy.mjs sees.

const SERVER = fileURLToPath(new URL('./server.mjs', import.meta.url));
// Not a credential: only the throwaway relays started below ever see it.
const SECRET = 'preauth-test-secret';
const DOC = 'room-under-test';
const ALLOWED_ORIGIN = 'https://app.example.test';
// The smallest document ceiling the relay honours, so the default frame bound
// (ceiling + 1 MiB) stays small enough to cross in a test.
const MAX_DOCUMENT_BYTES = 64 * 1024;
const DEFAULT_FRAME_BOUND = MAX_DOCUMENT_BYTES + 1024 * 1024;
const OVERRIDE_FRAME_BOUND = 256 * 1024;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- wire format -----------------------------------------------------------
// A Hocuspocus frame is varString(document) + varUint(message type) + body.
const SYNC = 0;
const AWARENESS = 1;
const AUTH = 2;
const QUERY_AWARENESS = 3;
const STATELESS = 5;
const BROADCAST_STATELESS = 6;
const CLOSE = 7;
const SYNC_STATUS = 8;
const YJS_UPDATE = 2;

function varUint(value) {
  const bytes = [];
  let rest = value;
  while (rest > 127) {
    bytes.push((rest & 127) | 128);
    rest = Math.floor(rest / 128);
  }
  bytes.push(rest);
  return Buffer.from(bytes);
}

function varString(text) {
  const bytes = Buffer.from(text);
  return Buffer.concat([varUint(bytes.length), bytes]);
}

function readHeader(frame) {
  let at = 0;
  const readUint = () => {
    let value = 0;
    let shift = 0;
    let byte;
    do {
      byte = frame[at++];
      value += (byte & 127) * 2 ** shift;
      shift += 7;
    } while (byte & 128);
    return value;
  };
  const length = readUint();
  at += length;
  const type = readUint();
  return { type, subtype: at < frame.length ? readUint() : undefined };
}

function authFrame(token) {
  return Buffer.concat([varString(DOC), varUint(AUTH), varUint(0), varString(token)]);
}

function syncStepOneFrame(doc = DOC) {
  // An empty state vector: the peer is asking for the whole document.
  return Buffer.concat([varString(doc), varUint(SYNC), varUint(0), varUint(1), Buffer.from([0])]);
}

// A frame of exactly `size` bytes that is not an Auth message, which is what
// the library queues for later instead of acting on.
function queuedFrame(size) {
  const header = Buffer.concat([varString(DOC), varUint(SYNC)]);
  return Buffer.concat([header, Buffer.alloc(size - header.length, 0x41)]);
}

function collabToken(secret, { doc = DOC, ...extra } = {}) {
  const claims = { v: 1, sub: 'user-1', doc, exp: Math.floor(Date.now() / 1000) + 600, ...extra };
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

// --- harness ---------------------------------------------------------------
const children = new Set();
const sockets = new Set();
const rawSockets = new Set();

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// The real server.mjs on a loopback port. The environment is built from scratch
// so nothing a developer exported (DATABASE_URL, RAILWAY_*, HOCUSPOCUS_*) can
// reach it.
async function startRelay(env) {
  const port = await freePort();
  const child = spawn(process.execPath, [SERVER], {
    env: {
      PATH: process.env.PATH,
      HOCUSPOCUS_PORT: String(port),
      HOCUSPOCUS_BIND: '127.0.0.1',
      HOCUSPOCUS_AUTH_SECRET: SECRET,
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.add(child);
  let output = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`relay did not start:\n${output}`)), 10_000);
    const onOutput = (chunk) => {
      output += chunk;
      if (!output.includes('listening on')) return;
      clearTimeout(timer);
      resolve();
    };
    child.stdout.on('data', onOutput);
    child.stderr.on('data', onOutput);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`relay exited with ${code} before listening:\n${output}`));
    });
  });
  return { url: `ws://127.0.0.1:${port}` };
}

async function stopRelay(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  const killer = setTimeout(() => child.kill('SIGKILL'), 5_000);
  await exited;
  clearTimeout(killer);
}

// Resolves with the socket once the handshake completes, or with the HTTP status
// when the server refuses it.
function handshake(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    sockets.add(ws);
    // A server that tears the socket down surfaces as an 'error' too; the close
    // code is what each test asserts on.
    ws.on('error', reject);
    ws.once('open', () => resolve({ ws }));
    ws.once('unexpected-response', (_request, response) => {
      response.resume();
      resolve({ status: response.statusCode });
    });
  });
}

async function connect(url, headers) {
  const result = await handshake(url, headers);
  assert.ok(result.ws, `expected the handshake to succeed, got HTTP ${result.status}`);
  return result.ws;
}

function closes(ws, withinMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`socket still open ${withinMs}ms after it should have been closed`)),
      withinMs,
    );
    ws.once('close', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

function receives(ws, matches, withinMs = 3_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMessage);
      reject(new Error(`no matching message within ${withinMs}ms`));
    }, withinMs);
    function onMessage(frame) {
      const header = readHeader(frame);
      if (!matches(header)) return;
      clearTimeout(timer);
      ws.off('message', onMessage);
      resolve({ ...header, frame });
    }
    ws.on('message', onMessage);
  });
}

const isAuthenticated = (header) => header.type === AUTH && header.subtype === 2;
const isPermissionDenied = (header) => header.type === AUTH && header.subtype === 1;
const isSyncStepTwo = (header) => header.type === SYNC && header.subtype === 1;
const isClose = (header) => header.type === CLOSE;
const closeReason = ({ frame }) => frame.toString('latin1');

// A socket that has authenticated `doc` with a token for it.
async function joinRoom(url, doc, claims = {}) {
  const ws = await connect(url);
  const accepted = receives(ws, isAuthenticated);
  ws.send(authFrameFor(doc, collabToken(SECRET, { doc, ...claims })));
  await accepted;
  return ws;
}

// A websocket opened by hand, so a frame can be left half sent.
function rawWebSocket(url) {
  const { port } = new URL(url);
  return new Promise((resolve, reject) => {
    const socket = netConnect(Number(port), '127.0.0.1');
    rawSockets.add(socket);
    // The relay resets the connection while this side is still writing.
    socket.on('error', () => {});
    let head = '';
    const onData = (chunk) => {
      head += chunk.toString('latin1');
      if (!head.includes('\r\n\r\n')) return;
      socket.off('data', onData);
      if (head.startsWith('HTTP/1.1 101')) resolve(socket);
      else reject(new Error(`handshake refused: ${head.split('\r\n')[0]}`));
    };
    socket.on('data', onData);
    socket.once('connect', () =>
      socket.write(
        [
          'GET / HTTP/1.1',
          `Host: 127.0.0.1:${port}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
          'Sec-WebSocket-Version: 13',
          '',
          '',
        ].join('\r\n'),
      ),
    );
  });
}

const relays = {};

before(async () => {
  const [deadline, limits, override, allowlist, hosted, crowd, perAddress, rate] =
    await Promise.all([
      // Short deadline so waiting it out stays cheap.
      startRelay({ HOCUSPOCUS_AUTH_TIMEOUT_MS: '1000' }),
      // Frame bound derived from the document ceiling; a long deadline so only the
      // byte budget can be what closes a socket here.
      startRelay({
        HOCUSPOCUS_MAX_DOCUMENT_BYTES: String(MAX_DOCUMENT_BYTES),
        HOCUSPOCUS_AUTH_TIMEOUT_MS: '60000',
      }),
      startRelay({
        HOCUSPOCUS_MAX_PAYLOAD_BYTES: String(OVERRIDE_FRAME_BOUND),
        HOCUSPOCUS_AUTH_TIMEOUT_MS: '60000',
      }),
      // Production shape: an origin allowlist makes the durable-store and live
      // authorization guards mandatory. Nothing here ever queries the database.
      startRelay({
        HOCUSPOCUS_ALLOWED_ORIGINS: ALLOWED_ORIGIN,
        HOCUSPOCUS_AUTHZ_URL: 'http://127.0.0.1:9/api/collab/authz',
        DATABASE_URL: 'postgres://127.0.0.1:9/relay_preauth_test',
      }),
      // The same shape, marked hosted the way the pad API marks the relay it
      // spawns: the allowlist is the whole origin policy.
      startRelay({
        HOCUSPOCUS_HOSTED: '1',
        HOCUSPOCUS_ALLOWED_ORIGINS: ALLOWED_ORIGIN,
        HOCUSPOCUS_AUTHZ_URL: 'http://127.0.0.1:9/api/collab/authz',
        DATABASE_URL: 'postgres://127.0.0.1:9/relay_preauth_test',
      }),
      // The smallest relay-wide cap on unauthenticated sockets.
      startRelay({ HOCUSPOCUS_MAX_PREAUTH_SOCKETS: '16', HOCUSPOCUS_AUTH_TIMEOUT_MS: '60000' }),
      startRelay({
        HOCUSPOCUS_MAX_PREAUTH_SOCKETS_PER_IP: '2',
        HOCUSPOCUS_AUTH_TIMEOUT_MS: '60000',
        HOCUSPOCUS_TRUST_PROXY_HEADERS: 'true',
      }),
      // The smallest rates: 100 frames and 8 KiB of awareness in a burst.
      startRelay({ HOCUSPOCUS_MESSAGES_PER_SEC: '20', HOCUSPOCUS_AWARENESS_BYTES_PER_SEC: '1024' }),
    ]);
  Object.assign(relays, {
    deadline,
    limits,
    override,
    allowlist,
    hosted,
    crowd,
    perAddress,
    rate,
  });
});

after(async () => {
  for (const ws of sockets) ws.terminate();
  for (const socket of rawSockets) socket.destroy();
  await Promise.all([...children].map(stopRelay));
});

// --- frame bound -----------------------------------------------------------
// Sent after authenticating: before that, the pre-auth budget closes a socket
// long before a frame this size is complete.

test('a frame over the default bound closes the socket with 1009, one at the bound does not', async () => {
  const atBound = await joinRoom(relays.limits.url, DOC);
  atBound.send(queuedFrame(DEFAULT_FRAME_BOUND));
  await sleep(300);
  assert.equal(atBound.readyState, WebSocket.OPEN, 'a frame exactly at the bound is accepted');

  const overBound = await joinRoom(relays.limits.url, DOC);
  const closed = closes(overBound, 3_000);
  overBound.send(queuedFrame(DEFAULT_FRAME_BOUND + 1));
  assert.equal(await closed, 1009);
});

test('HOCUSPOCUS_MAX_PAYLOAD_BYTES replaces the default frame bound', async () => {
  const ws = await joinRoom(relays.override.url, DOC);
  const closed = closes(ws, 3_000);
  ws.send(queuedFrame(OVERRIDE_FRAME_BOUND + 1));
  assert.equal(await closed, 1009);
});

// --- before authentication -------------------------------------------------

test('frames sent without authenticating are not buffered past the budget', async () => {
  const ws = await connect(relays.limits.url);
  // The default budget is 64 KiB: a token, a state vector and some typing, not
  // content. 5 x 20 kB is 100 kB, and each frame alone is inside the budget, so
  // only a running total for the socket can refuse this.
  const closed = closes(ws, 3_000);
  for (let sent = 0; sent < 5; sent += 1) ws.send(queuedFrame(20_000));
  await closed;
});

test('a frame still being received counts against the budget before it is complete', async () => {
  const socket = await rawWebSocket(relays.limits.url);
  const closed = new Promise((resolve) => socket.once('close', resolve));
  // The header of a 512 KiB binary frame (inside the frame bound), masked with a
  // zero key, then only its first 128 KiB: `ws` holds that until the rest
  // arrives, and no complete frame is ever delivered to count.
  const header = Buffer.alloc(14);
  header[0] = 0x82;
  header[1] = 0x80 | 127;
  header.writeBigUInt64BE(512n * 1024n, 2);
  socket.write(Buffer.concat([header, Buffer.alloc(128 * 1024)]));
  const outcome = await Promise.race([
    closed.then(() => 'closed'),
    sleep(3_000).then(() => 'open'),
  ]);
  assert.equal(outcome, 'closed');
});

test('a flood of tiny frames is charged for what it costs, not for its payload', async () => {
  const ws = await connect(relays.limits.url);
  // The library holds each frame as its own object in an unbounded queue: about
  // 260 bytes of memory for a frame that is a few bytes on the wire. 1000 of
  // these are 17 kB of payload, far under the byte budget, and over 250 kB held.
  const closed = closes(ws, 5_000);
  const tiny = queuedFrame(17);
  for (let sent = 0; sent < 1_000; sent += 1) ws.send(tiny);
  await closed;
});

test('unauthenticated sockets past the relay-wide cap are refused at the handshake', async () => {
  const waiting = [];
  for (let opened = 0; opened < 16; opened += 1) waiting.push(await connect(relays.crowd.url));
  const refused = await handshake(relays.crowd.url);
  assert.equal(refused.status, 503);

  // Authenticating hands the slot to the next socket.
  const accepted = receives(waiting[0], isAuthenticated);
  waiting[0].send(authFrame(collabToken(SECRET)));
  await accepted;
  assert.equal((await handshake(relays.crowd.url)).status, undefined);
});

test('one address cannot hold more than its share of unauthenticated sockets', async () => {
  // The relay keys the limit on the hop its proxy appended to X-Forwarded-For.
  const from = (forwardedFor) =>
    handshake(relays.perAddress.url, { 'X-Forwarded-For': forwardedFor });
  const first = await from('203.0.113.7');
  assert.ok(first.ws);
  assert.ok((await from('203.0.113.7')).ws);
  assert.equal((await from('203.0.113.7')).status, 429);
  // A value the client wrote itself is not the key; the appended hop is.
  assert.ok((await from('203.0.113.7, 198.51.100.4')).ws, 'another client is still admitted');

  // Without a forwarded hop, a loopback peer is the proxy (the pad API, embedded):
  // keying on it would lock every browser out together, so only the global cap applies.
  for (let opened = 0; opened < 3; opened += 1) {
    assert.ok((await handshake(relays.perAddress.url)).ws);
  }

  // A socket that goes away gives its slot back.
  const gone = closes(first.ws, 3_000);
  first.ws.close();
  await gone;
  await sleep(100);
  assert.ok((await from('203.0.113.7')).ws);
});

test('a socket that has not authenticated by the deadline is closed, one that has is kept', async () => {
  const idle = await connect(relays.deadline.url);
  const rejected = await connect(relays.deadline.url);
  const authed = await connect(relays.deadline.url);
  const startedAt = Date.now();

  // A rejected token leaves the library holding the document as "authenticating",
  // so it queues everything after it and never lets this socket try again.
  const denied = receives(rejected, isPermissionDenied);
  rejected.send(authFrame('not.a-token'));
  await denied;

  const accepted = receives(authed, isAuthenticated);
  authed.send(authFrame(collabToken(SECRET)));
  await accepted;

  const [idleCode, rejectedCode] = await Promise.all([
    closes(idle, 5_000),
    closes(rejected, 5_000),
  ]);
  assert.ok(idleCode && rejectedCode);
  assert.ok(Date.now() - startedAt >= 800, 'closed at the deadline, not on connect');

  // Same deadline, started a moment later than the sockets above: had it not
  // been cleared by the accepted token this one would be gone by now.
  await sleep(400);
  assert.equal(authed.readyState, WebSocket.OPEN);
  const reply = receives(authed, isSyncStepTwo);
  authed.send(syncStepOneFrame());
  await reply;
});

// --- origin ----------------------------------------------------------------

test('a disallowed or missing Origin is refused at the handshake with 403', async () => {
  const foreign = await handshake(relays.allowlist.url, { Origin: 'https://evil.example' });
  assert.equal(foreign.status, 403, 'foreign Origin must not get a websocket');

  const missing = await handshake(relays.allowlist.url);
  assert.equal(missing.status, 403, 'an allowlist admits browser Origins only');
});

test('a loopback Origin outside the allowlist is admitted locally and refused on a hosted deploy', async () => {
  // The pad API mints a collab token for this origin outside hosted deploys
  // (localLoopbackOrigin); the relay has to take the socket for it as well.
  const local = await handshake(relays.allowlist.url, { Origin: 'http://localhost:4321' });
  assert.equal(local.status, undefined, 'a local relay must admit a loopback origin');
  assert.equal(local.ws.readyState, WebSocket.OPEN);

  const hosted = await handshake(relays.hosted.url, { Origin: 'http://localhost:4321' });
  assert.equal(hosted.status, 403, 'HOCUSPOCUS_HOSTED keeps the relay on the allowlist only');
  const listed = await handshake(relays.hosted.url, { Origin: ALLOWED_ORIGIN });
  assert.equal(listed.status, undefined, 'the allowlist still admits on a hosted deploy');
});

test('an allowlisted Origin still gets its websocket, however it is cased or terminated', async () => {
  const { ws, status } = await handshake(relays.allowlist.url, {
    Origin: 'https://App.Example.Test/',
  });
  assert.equal(status, undefined);
  assert.equal(ws.readyState, WebSocket.OPEN);
});

// --- read-only tokens --------------------------------------------------------
// A view-only peer (a spectator, a guest on a locked board) is minted `ro`. The
// client gates already stop a well-behaved client from writing; this is what
// stops a modified one.

function authFrameFor(doc, token) {
  return Buffer.concat([varString(doc), varUint(AUTH), varUint(0), varString(token)]);
}

function updateFrameFor(doc) {
  const ydoc = new Y.Doc();
  ydoc.getMap('cards').set('note', 'written by this peer');
  const update = Buffer.from(Y.encodeStateAsUpdate(ydoc));
  return Buffer.concat([
    varString(doc),
    varUint(SYNC),
    varUint(YJS_UPDATE),
    varUint(update.length),
    update,
  ]);
}

test('a read-only token opens a read-only connection whose updates are refused', async () => {
  for (const [ro, scope, saved] of [
    [true, 'readonly', 0],
    [false, 'read-write', 1],
  ]) {
    const doc = `room-${scope}`;
    const ws = await connect(relays.deadline.url);
    const accepted = receives(ws, isAuthenticated);
    ws.send(authFrameFor(doc, collabToken(SECRET, { doc, ...(ro ? { ro } : {}) })));
    const { frame } = await accepted;
    assert.ok(frame.toString('latin1').endsWith(scope), `ro=${ro}: authenticated as ${scope}`);

    const status = receives(ws, (header) => header.type === SYNC_STATUS);
    ws.send(updateFrameFor(doc));
    assert.equal((await status).subtype, saved, `ro=${ro}: update saved=${saved}`);
  }
});

function mapUpdateFrameFor(doc, root) {
  const ydoc = new Y.Doc();
  ydoc.getMap(root).set('entry', 'written by this peer');
  const update = Buffer.from(Y.encodeStateAsUpdate(ydoc));
  return Buffer.concat([
    varString(doc),
    varUint(SYNC),
    varUint(YJS_UPDATE),
    varUint(update.length),
    update,
  ]);
}

// A guest the host has not let move panels holds a token denying the canvas
// graph. Its comments land; a graph write is refused without closing the
// socket, and so is everything after it until the next re-check.
test('a token that denies root types refuses an update that writes one', async () => {
  const doc = 'room-scoped';
  const ws = await connect(relays.deadline.url);
  const accepted = receives(ws, isAuthenticated);
  ws.send(authFrameFor(doc, collabToken(SECRET, { doc, deny: ['nodes', 'edges', 'meta'] })));
  await accepted;

  let status = receives(ws, (header) => header.type === SYNC_STATUS);
  ws.send(mapUpdateFrameFor(doc, 'comments'));
  assert.equal((await status).subtype, 1, 'a comment is saved');

  status = receives(ws, (header) => header.type === SYNC_STATUS);
  ws.send(mapUpdateFrameFor(doc, 'nodes'));
  assert.equal((await status).subtype, 0, 'a graph write is refused');
  assert.equal(ws.readyState, WebSocket.OPEN, 'the socket stays open');
});

// --- client ID ownership ---------------------------------------------------
// Yjs takes a struct's client id on trust. A struct under the host's id at the
// host's next clock, in a root the guest may write, made the relay drop the
// host's real edit at that clock as one it already held.

const GRAPH = ['nodes', 'edges', 'meta'];

/** The Yjs update a sync step 2 frame carries. */
function syncPayload(frame) {
  let at = 0;
  const readUint = () => {
    let value = 0;
    let shift = 0;
    let byte;
    do {
      byte = frame[at++];
      value += (byte & 127) * 2 ** shift;
      shift += 7;
    } while (byte & 128);
    return value;
  };
  const nameLength = readUint();
  at += nameLength;
  readUint();
  readUint();
  const length = readUint();
  return new Uint8Array(frame.subarray(at, at + length));
}

/** The document as the relay holds it, read by a spectator syncing it. */
async function relayDocument(url, doc) {
  const ws = await joinRoom(url, doc, { sub: 'spectator', ro: true });
  const reply = receives(ws, isSyncStepTwo);
  ws.send(syncStepOneFrame(doc));
  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, syncPayload((await reply).frame));
  ws.close();
  return ydoc;
}

/** Applies `change` to `ydoc`, sends it as a live update, and resolves 1 if the relay saved it, 0 if not. */
async function edit(ws, doc, ydoc, change) {
  const before = Y.encodeStateVector(ydoc);
  change(ydoc);
  const status = receives(ws, (header) => header.type === SYNC_STATUS);
  ws.send(updateFrame(doc, Buffer.from(Y.encodeStateAsUpdate(ydoc, before))));
  return (await status).subtype;
}

test("a guest cannot take the host's next clock and drop the host's edit", async () => {
  const doc = 'room-preempt';
  const { url } = relays.deadline;
  const host = await joinRoom(url, doc, { sub: 'host' });
  const guest = await joinRoom(url, doc, { sub: 'guest', deny: GRAPH });
  const hostDoc = new Y.Doc();
  assert.equal(await edit(host, doc, hostDoc, (d) => d.getMap('nodes').set('n1', 'placed')), 1);

  // The guest's synced copy, writing a comment under the host's client id.
  const forger = new Y.Doc();
  Y.applyUpdate(forger, Y.encodeStateAsUpdate(hostDoc));
  forger.clientID = hostDoc.clientID;
  const forged = await edit(guest, doc, forger, (d) => d.getMap('comments').set('c1', 'forged'));

  assert.equal(await edit(host, doc, hostDoc, (d) => d.getMap('nodes').set('n2', 'moved')), 1);
  const stored = await relayDocument(url, doc);
  assert.equal(stored.getMap('nodes').get('n2'), 'moved', "the host's edit reached the room");
  assert.equal(stored.getMap('comments').get('c1'), undefined, 'the forged comment did not');
  assert.equal(forged, 0, 'the forged update is refused');
  assert.equal(guest.readyState, WebSocket.OPEN, 'the socket stays open');
});

test("a guest's own edits, its reconnect and the host's edits still land", async () => {
  const doc = 'room-owned';
  const { url } = relays.deadline;
  const host = await joinRoom(url, doc, { sub: 'host' });
  const hostDoc = new Y.Doc();
  assert.equal(await edit(host, doc, hostDoc, (d) => d.getMap('nodes').set('n1', 'placed')), 1);

  const guestDoc = new Y.Doc();
  Y.applyUpdate(guestDoc, Y.encodeStateAsUpdate(hostDoc));
  let guest = await joinRoom(url, doc, { sub: 'guest', deny: GRAPH });
  assert.equal(await edit(guest, doc, guestDoc, (d) => d.getMap('comments').set('c1', 'first')), 1);
  assert.equal(
    await edit(guest, doc, guestDoc, (d) => d.getMap('comments').set('c1', 'edited')),
    1,
  );

  // A reconnect is a new socket for the same user and the same Y.Doc, so the
  // same client id.
  guest.close();
  guest = await joinRoom(url, doc, { sub: 'guest', deny: GRAPH });
  assert.equal(
    await edit(guest, doc, guestDoc, (d) => d.getMap('comments').set('c2', 'reconnected')),
    1,
  );
  assert.equal(await edit(host, doc, hostDoc, (d) => d.getMap('nodes').set('n2', 'moved')), 1);

  const stored = await relayDocument(url, doc);
  assert.deepEqual(stored.getMap('comments').toJSON(), { c1: 'edited', c2: 'reconnected' });
  assert.deepEqual(stored.getMap('nodes').toJSON(), { n1: 'placed', n2: 'moved' });
});

// Hocuspocus relays a client's BroadcastStateless to every connection of the
// document verbatim, and the relay's own persistence signals travel the same
// way. Read-only or not, no peer may speak for the relay.
test('a peer cannot broadcast stateless messages to the room', async () => {
  const doc = 'room-stateless';
  const join = async () => {
    const ws = await connect(relays.deadline.url);
    const accepted = receives(ws, isAuthenticated);
    ws.send(authFrameFor(doc, collabToken(SECRET, { doc, ro: true })));
    await accepted;
    return ws;
  };
  const sender = await join();
  const listener = await join();
  const heard = receives(listener, (header) => header.type === STATELESS, 750).then(
    () => true,
    () => false,
  );
  const closed = receives(sender, (header) => header.type === CLOSE);
  sender.send(
    Buffer.concat([
      varString(doc),
      varUint(BROADCAST_STATELESS),
      varString(JSON.stringify({ type: 'persistence-recovered' })),
    ]),
  );
  await closed;
  assert.equal(await heard, false, 'the room must not hear a forged relay signal');
});

test('an authenticated socket sending frames for another document is closed, not queued', async () => {
  const ws = await joinRoom(relays.limits.url, 'room-bound');
  ws.send(syncStepOneFrame('room-bound'));
  await sleep(200);
  assert.equal(ws.readyState, WebSocket.OPEN, 'frames for its own document are handled');
  // Without an Auth for it the library would queue these forever.
  ws.send(queuedFrame(32 * 1024));
  assert.ok(await closes(ws, 3_000), 'a frame for an unbound name closes the socket');

  // The library reads a leading BOM as part of the name: another document.
  const bom = await joinRoom(relays.limits.url, 'room-bound-bom');
  bom.send(syncStepOneFrame('﻿room-bound-bom'));
  assert.ok(await closes(bom, 3_000), 'a BOM-prefixed bound name is another document');
});

// A document the relay closes leaves the socket open, and the library queues
// whatever arrives for it next, with no limit, until a new Auth.
test('a socket whose document the relay closed goes back on the pre-auth clock', async () => {
  const doc = 'room-rearmed';
  const ws = await joinRoom(relays.deadline.url, doc);
  const closedDoc = receives(ws, isClose);
  ws.send(Buffer.concat([varString(doc), varUint(BROADCAST_STATELESS), varString('{"type":"x"}')]));
  await closedDoc;
  assert.ok(await closes(ws, 3_000), 'not authenticated again within the deadline');
});

// Each authentication is a live authz call to the pad API, and closing the
// document frees the socket to authenticate it again at once.
test('a socket that closes its document and authenticates it again is paced', async () => {
  const doc = 'room-reauth-loop';
  const ws = await joinRoom(relays.limits.url, doc);
  const closeDocument = async () => {
    const closed = receives(ws, isClose);
    ws.send(Buffer.concat([varString(doc), varUint(CLOSE)]));
    await closed;
  };
  // joinRoom spent one of the socket's four; three more go through.
  for (let pass = 0; pass < 3; pass += 1) {
    await closeDocument();
    const accepted = receives(ws, isAuthenticated);
    ws.send(authFrameFor(doc, collabToken(SECRET, { doc })));
    await accepted;
  }
  await closeDocument();
  const denied = receives(ws, isPermissionDenied);
  ws.send(authFrameFor(doc, collabToken(SECRET, { doc })));
  assert.match(closeReason(await denied), /rate-limited/);
});

// --- document ceiling ------------------------------------------------------
// The limits relay keeps documents to 64 KiB.

function contentUpdate(chars) {
  const ydoc = new Y.Doc();
  ydoc.getText('notes').insert(0, 'x'.repeat(chars));
  return Buffer.from(Y.encodeStateAsUpdate(ydoc));
}

function updateFrame(doc, update) {
  return Buffer.concat([
    varString(doc),
    varUint(SYNC),
    varUint(YJS_UPDATE),
    varUint(update.length),
    update,
  ]);
}

const isUpdate = (header) => header.type === SYNC && header.subtype === YJS_UPDATE;

test('an update that would take a document past its ceiling is refused before anyone sees it', async () => {
  const doc = 'room-ceiling';
  const writer = await joinRoom(relays.limits.url, doc);
  const listener = await joinRoom(relays.limits.url, doc);

  const saved = receives(writer, (header) => header.type === SYNC_STATUS);
  const relayed = receives(listener, isUpdate);
  writer.send(updateFrame(doc, contentUpdate(40_000)));
  assert.equal((await saved).subtype, 1, 'the first 40 kB fits');
  await relayed;

  // Another 40 kB would make 80 kB of a 64 KiB document.
  const heard = receives(listener, isUpdate, 750).then(
    () => true,
    () => false,
  );
  const refused = receives(writer, isClose);
  writer.send(updateFrame(doc, contentUpdate(40_000)));
  assert.match(closeReason(await refused), /document-too-large$/);
  assert.equal(await heard, false, 'the room never received it');

  // The room keeps working for everyone else, and one update alone past the
  // ceiling is refused too.
  const next = await joinRoom(relays.limits.url, doc);
  const small = receives(next, (header) => header.type === SYNC_STATUS);
  next.send(updateFrame(doc, contentUpdate(100)));
  assert.equal((await small).subtype, 1);
  const tooBig = receives(next, isClose);
  next.send(updateFrame(doc, contentUpdate(70_000)));
  assert.match(closeReason(await tooBig), /document-too-large$/);
});

// --- after authentication --------------------------------------------------
// The rate relay allows a burst of 100 frames and 8 KiB of awareness.

function awarenessFrame(doc, clientId, state) {
  const json = Buffer.from(JSON.stringify(state));
  const update = Buffer.concat([
    varUint(1),
    varUint(clientId),
    varUint(1),
    varUint(json.length),
    json,
  ]);
  return Buffer.concat([varString(doc), varUint(AWARENESS), varUint(update.length), update]);
}

test("a read-only peer's oversized awareness never reaches the room", async () => {
  const doc = 'room-awareness';
  const spectator = await joinRoom(relays.rate.url, doc, { ro: true });
  const listener = await joinRoom(relays.rate.url, doc);

  const presence = receives(listener, (header) => header.type === AWARENESS);
  spectator.send(awarenessFrame(doc, 4242, { name: 'spectator' }));
  assert.match((await presence).frame.toString('latin1'), /spectator/, 'presence still flows');

  const heard = receives(listener, (header) => header.type === AWARENESS, 750).then(
    ({ frame }) => frame.length > 16_000,
    () => false,
  );
  const refused = receives(spectator, isClose);
  spectator.send(awarenessFrame(doc, 4242, { name: 'x'.repeat(16_000) }));
  assert.match(closeReason(await refused), /awareness-rate-limited$/);
  assert.equal(await heard, false, 'the room never received it');
});

test('an authenticated peer flooding frames has its connection closed', async () => {
  const doc = 'room-flood';
  const ws = await joinRoom(relays.rate.url, doc);
  const synced = receives(ws, isSyncStepTwo);
  ws.send(syncStepOneFrame(doc));
  await synced;

  const refused = receives(ws, isClose);
  const query = Buffer.concat([varString(doc), varUint(QUERY_AWARENESS)]);
  for (let sent = 0; sent < 300; sent += 1) ws.send(query);
  assert.match(closeReason(await refused), /rate-limited$/);
});

// --- HTTP routes -----------------------------------------------------------
function httpGet(url, path) {
  const { port } = new URL(url);
  return new Promise((resolve, reject) => {
    const socket = netConnect(Number(port), '127.0.0.1');
    rawSockets.add(socket);
    let reply = '';
    socket.on('data', (chunk) => {
      reply += chunk.toString('latin1');
    });
    socket.once('error', reject);
    socket.once('close', () => resolve(reply.split('\r\n')[0]));
    socket.once('connect', () =>
      socket.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`),
    );
  });
}

test('a /revoke whose body is cut off mid-read does not take the relay down', async () => {
  const { url } = relays.allowlist;
  const { port } = new URL(url);
  const caller = netConnect(Number(port), '127.0.0.1');
  rawSockets.add(caller);
  caller.on('error', () => {});
  await new Promise((resolve) => caller.once('connect', resolve));
  caller.write(
    [
      'POST /revoke HTTP/1.1',
      'Host: 127.0.0.1',
      `X-Collab-Secret: ${SECRET}`,
      'Content-Type: application/json',
      'Content-Length: 200',
      '',
      '{"document":"room-',
    ].join('\r\n'),
  );
  await sleep(100);
  caller.destroy();
  await sleep(300);

  assert.equal(await httpGet(url, '/'), 'HTTP/1.1 200 OK', 'the relay is still serving');
});

// Posts 4 MiB to /revoke, far over its 4 KiB limit, in chunks and without a
// Content-Length, the way a client streams a body it has not measured.
function postOversizedRevoke(url) {
  const { port } = new URL(url);
  return new Promise((resolve, reject) => {
    const request = httpRequest({
      host: '127.0.0.1',
      port: Number(port),
      method: 'POST',
      path: '/revoke',
      agent: false,
      headers: { 'X-Collab-Secret': SECRET, 'Content-Type': 'application/json' },
    });
    request.once('response', (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        text += chunk;
      });
      response.once('end', () =>
        resolve({ status: response.statusCode, connection: response.headers.connection, text }),
      );
    });
    request.once('error', reject);
    const chunk = Buffer.alloc(64 * 1024, 'a');
    let remaining = 64;
    const pump = () => {
      while (remaining > 0) {
        remaining -= 1;
        if (!request.write(chunk)) {
          request.once('drain', pump);
          return;
        }
      }
      request.end();
    };
    pump();
  });
}

test('a /revoke body that crosses the limit mid-stream still gets its 413', async () => {
  // Cutting the connection while the body is still arriving lost the 413 to a
  // reset only some of the time, so one request can get lucky.
  for (let round = 0; round < 5; round += 1) {
    assert.deepEqual(await postOversizedRevoke(relays.allowlist.url), {
      status: 413,
      connection: 'close',
      text: 'too large',
    });
  }
});

test('a /revoke that declares an oversized body is refused before it is sent', async () => {
  const { port } = new URL(relays.allowlist.url);
  const caller = netConnect(Number(port), '127.0.0.1');
  rawSockets.add(caller);
  caller.on('error', () => {});
  await new Promise((resolve) => caller.once('connect', resolve));
  const head = new Promise((resolve, reject) => {
    let reply = '';
    const timer = setTimeout(
      () => reject(new Error(`no reply, got ${JSON.stringify(reply)}`)),
      2_000,
    );
    caller.on('data', (chunk) => {
      reply += chunk.toString('latin1');
      if (!reply.includes('\r\n\r\n')) return;
      clearTimeout(timer);
      resolve(reply.split('\r\n')[0]);
    });
  });
  caller.write(
    [
      'POST /revoke HTTP/1.1',
      'Host: 127.0.0.1',
      `X-Collab-Secret: ${SECRET}`,
      'Content-Type: application/json',
      'Content-Length: 1000000',
      '',
      '',
    ].join('\r\n'),
  );

  assert.equal(await head, 'HTTP/1.1 413 Payload Too Large');
  caller.destroy();
});

test('connect-time auth fails closed when HOCUSPOCUS_AUTHZ_URL is unreachable', async () => {
  const ws = await connect(relays.allowlist.url, { Origin: ALLOWED_ORIGIN });
  const denied = receives(ws, isPermissionDenied, 3_000);
  ws.send(authFrameFor(DOC, collabToken(SECRET, { doc: DOC })));
  await denied;
});

test('a socket whose post-auth document load fails is closed cleanly instead of staying open', async () => {
  const authzStub = createHttpServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ allowed: true }));
  });
  await new Promise((resolve) => authzStub.listen(0, '127.0.0.1', resolve));
  const { port: authzPort } = authzStub.address();
  const relay = await startRelay({
    HOCUSPOCUS_ALLOWED_ORIGINS: ALLOWED_ORIGIN,
    HOCUSPOCUS_AUTHZ_URL: `http://127.0.0.1:${authzPort}/api/collab/authz`,
    DATABASE_URL: 'postgres://127.0.0.1:9/relay_preauth_test',
  });
  try {
    const ws = await connect(relay.url, { Origin: ALLOWED_ORIGIN });
    const closed = closes(ws, 3_000);
    ws.send(authFrameFor(DOC, collabToken(SECRET, { doc: DOC })));
    const closeCode = await closed;
    assert.equal(closeCode, 4500);
  } finally {
    await stopRelay(relay);
    children.delete(relay.child);
    await new Promise((resolve) => authzStub.close(resolve));
  }
});
