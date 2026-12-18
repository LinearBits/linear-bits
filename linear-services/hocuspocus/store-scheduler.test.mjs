import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer as createHttpServer, request as httpRequest } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { createStoreScheduler } from './store-scheduler.mjs';

function harness(runStore, options = {}) {
  const pendingStores = new Map();
  const timers = [];
  const failures = [];
  const recoveries = [];
  const discards = [];
  const scheduler = createStoreScheduler({
    ...options,
    pendingStores,
    runStore,
    debounceMs: 10,
    retryDelayMs: 20,
    setTimer(fn, ms) {
      const timer = { fn, ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer(timer) {
      timer.cleared = true;
    },
    onFailure: (name, error) => failures.push([name, error]),
    onRecovered: (name) => recoveries.push(name),
    onDiscard: (name, state, error) => discards.push([name, [...state], error]),
  });
  const fireNext = async () => {
    const timer = timers.find((candidate) => !candidate.cleared && !candidate.fired);
    assert.ok(timer, 'expected an armed timer');
    timer.fired = true;
    timer.fn();
    await new Promise((resolve) => setImmediate(resolve));
    return timer;
  };
  const armed = () => timers.filter((timer) => !timer.cleared && !timer.fired);
  return { pendingStores, timers, failures, recoveries, discards, scheduler, fireNext, armed };
}

function deferred() {
  let resolve;
  const promise = new Promise((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

test('a failed debounced store remains pending and retries until it succeeds', async () => {
  let attempts = 0;
  const h = harness(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('database unavailable');
  });

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();

  assert.equal(h.pendingStores.has('room-a'), true);
  assert.equal(h.failures.length, 1);
  assert.equal(h.recoveries.length, 0);
  assert.equal(h.timers.at(-1).ms, 20);

  await h.fireNext();
  assert.equal(h.pendingStores.has('room-a'), false);
  assert.deepEqual(h.recoveries, ['room-a']);
});

test('a reopened document carries its pending bytes without interrupting the database backoff', async () => {
  let attempts = 0;
  const h = harness(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('database unavailable');
  });
  const state = new Uint8Array([1, 2]);
  h.scheduler.schedule('room-a', state);
  await h.fireNext();

  assert.deepEqual(await h.scheduler.settle('room-a'), state);
  assert.equal(attempts, 1);
  assert.equal(h.armed()[0]?.ms, 20);

  await h.fireNext();
  assert.equal(await h.scheduler.settle('room-a'), null);
  assert.equal(attempts, 2);
});

test('a newer document state uses the original pending deadline', async () => {
  const states = [];
  const h = harness(async (_name, state) => states.push([...state]));

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  h.scheduler.schedule('room-a', new Uint8Array([2]));
  assert.equal(h.timers[0].cleared, false);

  await h.fireNext();
  assert.deepEqual(states, [[2]]);
  assert.equal(h.pendingStores.size, 0);
});

test('a newer state waits for the in-flight state and persists last without overlap', async () => {
  const firstWrite = deferred();
  const states = [];
  let activeWrites = 0;
  let maxActiveWrites = 0;
  const h = harness(async (_name, state) => {
    activeWrites += 1;
    maxActiveWrites = Math.max(maxActiveWrites, activeWrites);
    states.push([...state]);
    if (state[0] === 1) await firstWrite.promise;
    activeWrites -= 1;
  });

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();
  h.scheduler.schedule('room-a', new Uint8Array([2]));

  firstWrite.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  await h.fireNext();

  assert.deepEqual(states, [[1], [2]]);
  assert.equal(maxActiveWrites, 1);
  assert.equal(h.pendingStores.size, 0);
});

test('a busy store queue retains only the latest state per document', async () => {
  const first = deferred();
  const writes = [];
  const h = harness(
    async (name, state) => {
      writes.push([name, ...state]);
      if (name === 'busy') await first.promise;
    },
    { storeConcurrency: 1 },
  );
  h.scheduler.schedule('busy', new Uint8Array([1]));
  h.scheduler.schedule('queued', new Uint8Array([2]));
  await h.fireNext();
  await h.fireNext();
  assert.deepEqual(writes, [['busy', 1]]);
  assert.deepEqual(await h.scheduler.settle('queued'), new Uint8Array([2]));

  h.scheduler.schedule('queued', new Uint8Array([3]));
  assert.equal(h.armed().length, 0);
  first.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes, [
    ['busy', 1],
    ['queued', 3],
  ]);
  assert.equal(h.pendingStores.size, 0);
});

test('flush awaits an in-flight write and then drains the newest queued state', async () => {
  const firstWrite = deferred();
  const states = [];
  let flushSettled = false;
  const h = harness(async (_name, state) => {
    states.push([...state]);
    if (state[0] === 1) await firstWrite.promise;
  });

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();
  h.scheduler.schedule('room-a', new Uint8Array([2]));
  const flushing = h.scheduler.flush({ wait: async () => {} }).then(() => {
    flushSettled = true;
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(flushSettled, false);
  firstWrite.resolve();
  await flushing;

  assert.deepEqual(states, [[1], [2]]);
  assert.equal(h.pendingStores.size, 0);
});

test('flush starts stores only when a worker slot is free', async () => {
  const gates = Array.from({ length: 4 }, deferred);
  const started = [];
  const h = harness(
    async (_name, state) => {
      const id = state[0];
      started.push(id);
      await gates[id].promise;
    },
    { storeConcurrency: 2 },
  );
  for (let id = 0; id < gates.length; id += 1) {
    h.scheduler.schedule(`room-${id}`, new Uint8Array([id]));
  }

  const closing = h.scheduler.flush();
  try {
    await Promise.resolve();
    assert.deepEqual(started, [0, 1]);
    gates[1].resolve();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(started, [0, 1, 2]);
  } finally {
    for (const gate of gates) gate.resolve();
    await closing;
  }
  assert.deepEqual(started, [0, 1, 2, 3]);
  assert.equal(h.pendingStores.size, 0);
});

test('flush retries a transient failure and drains the document', async () => {
  let attempts = 0;
  const waits = [];
  const h = harness(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('transient failure');
  });
  h.scheduler.schedule('room-a', new Uint8Array([1]));

  await h.scheduler.flush({ wait: async (ms) => waits.push(ms) });

  assert.equal(attempts, 2);
  assert.deepEqual(waits, [100]);
  assert.equal(h.pendingStores.size, 0);
});

test('timed-out writes retain their slots and a later flush can drain the remaining edits', async () => {
  const stuck = deferred();
  const started = [];
  const h = harness(
    async (name) => {
      started.push(name);
      if (name === 'room-a') await stuck.promise;
    },
    { storeConcurrency: 1 },
  );
  for (const name of ['room-a', 'room-b', 'room-c']) {
    h.scheduler.schedule(name, new Uint8Array([1]));
  }
  await assert.rejects(h.scheduler.flush({ attemptTimeoutMs: 10, onError() {} }), AggregateError);
  assert.deepEqual(started, ['room-a']);
  assert.equal(h.pendingStores.size, 3);
  stuck.resolve();
  await h.scheduler.flush();
  assert.deepEqual(started, ['room-a', 'room-b', 'room-c']);
  assert.equal(h.pendingStores.size, 0);
});

test('flush drains other documents and reports a terminal store failure', async () => {
  const writes = [];
  const waits = [];
  const errors = [];
  const h = harness(async (documentName) => {
    writes.push(documentName);
    if (documentName === 'room-a') throw new Error('database unavailable');
  });
  h.scheduler.schedule('room-a', new Uint8Array([1]));
  h.scheduler.schedule('room-b', new Uint8Array([2]));

  await assert.rejects(
    h.scheduler.flush({
      wait: async (ms) => waits.push(ms),
      onError: (...args) => errors.push(args),
    }),
    (error) => error instanceof AggregateError && /1 pending document/.test(error.message),
  );

  assert.equal(writes.filter((documentName) => documentName === 'room-a').length, 3);
  assert.equal(writes.filter((documentName) => documentName === 'room-b').length, 1);
  assert.deepEqual(waits, [100, 200]);
  assert.deepEqual([...h.pendingStores.keys()], ['room-a']);
  assert.equal(errors.length, 1);
  assert.match(errors[0][0], /doc:[0-9a-f]{10}/);
});

test('flush times out a stuck store without dropping the newest queued state', async () => {
  const stuck = deferred();
  const h = harness(async () => stuck.promise);
  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();
  h.scheduler.schedule('room-a', new Uint8Array([2]));

  await assert.rejects(
    h.scheduler.flush({ attemptTimeoutMs: 10, onError: () => {} }),
    (error) => error instanceof AggregateError && error.errors[0]?.code === 'ETIMEDOUT',
  );

  assert.deepEqual([...h.pendingStores.get('room-a').state], [2]);
});

test('settle runs a pending store immediately and reports when nothing is left', async () => {
  const stored = [];
  const h = harness(async (name, state) => {
    stored.push([name, state[0]]);
  });

  assert.equal(await h.scheduler.settle('room-a'), null, 'nothing pending settles at once');

  h.scheduler.schedule('room-a', new Uint8Array([7]));
  assert.equal(await h.scheduler.settle('room-a'), null);
  assert.deepEqual(stored, [['room-a', 7]]);
  assert.equal(h.pendingStores.has('room-a'), false);
  assert.equal(h.timers.at(-1).cleared, true, 'the debounce timer is cancelled');
});

test('settle hands back the state it could not write and leaves it pending', async () => {
  const h = harness(async () => {
    throw new Error('database unavailable');
  });

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  assert.deepEqual([...(await h.scheduler.settle('room-a'))], [1]);
  assert.equal(h.pendingStores.has('room-a'), true);
});

test('an immediate store (last peer gone) skips the scheduler debounce', async () => {
  const states = [];
  const h = harness(async (_name, state) => states.push([...state]));

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  assert.equal(h.timers.at(-1).ms, 10);
  h.scheduler.schedule('room-a', new Uint8Array([2]), { immediate: true });
  assert.equal(h.timers.at(-1).ms, 0);
  await h.fireNext();
  assert.deepEqual(states, [[2]]);
  assert.equal(h.pendingStores.has('room-a'), false);
});

test('a state scheduled immediate while a store is in flight is written as soon as it lands', async () => {
  const states = [];
  const gate = deferred();
  const h = harness(async (_name, state) => {
    states.push([...state]);
    if (states.length === 1) await gate.promise;
  });

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();
  // The last peer leaves while [1] is still being written.
  h.scheduler.schedule('room-a', new Uint8Array([2]), { immediate: true });
  gate.resolve();
  await new Promise((resolve) => setImmediate(resolve));

  const rearmed = h.timers.find((timer) => !timer.cleared && !timer.fired);
  assert.ok(rearmed, 'the newer state must be re-armed');
  assert.equal(rearmed.ms, 0, 'no second debounce once no peer is left to resync');
  await h.fireNext();
  assert.deepEqual(states, [[1], [2]]);
  assert.equal(h.pendingStores.has('room-a'), false);
});

// --- parked stores: a failure retrying the same state cannot clear ----------

const tooLarge = () => Object.assign(new Error('over the ceiling'), { code: 'TOO_LARGE' });
const parking = { isPermanentFailure: (error) => error?.code === 'TOO_LARGE' };

test('a permanent failure parks the store: no timer retries the same state', async () => {
  let attempts = 0;
  const h = harness(async () => {
    attempts += 1;
    throw tooLarge();
  }, parking);

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();

  assert.equal(attempts, 1);
  assert.equal(h.failures.length, 1, 'the failure is still reported');
  assert.deepEqual(h.armed(), [], 'nothing is re-armed');
  assert.equal(h.pendingStores.has('room-a'), true, 'the unwritten state is kept');
  assert.equal(h.scheduler.activeCount(), 0, 'a parked store is not an active one');
  assert.deepEqual([...(await h.scheduler.settle('room-a'))], [1], 'a load still gets it back');
  assert.equal(attempts, 1, 'settle does not try the parked state again');
});

test('a newer state re-arms a parked store with the usual debounce', async () => {
  const h = harness(async (_name, state) => {
    if (state[0] === 1) throw tooLarge();
  }, parking);

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();
  h.scheduler.schedule('room-a', new Uint8Array([2]));

  assert.equal(h.scheduler.activeCount(), 1);
  assert.equal(h.armed()[0]?.ms, 10);
  await h.fireNext();
  assert.equal(h.pendingStores.has('room-a'), false);
  assert.deepEqual(h.recoveries, ['room-a']);
});

test('a newer state that arrived during a refused store gets its own attempt', async () => {
  const gate = deferred();
  const states = [];
  const h = harness(async (_name, state) => {
    states.push(state[0]);
    if (state[0] === 1) {
      await gate.promise;
      throw tooLarge();
    }
  }, parking);

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();
  h.scheduler.schedule('room-a', new Uint8Array([2]));
  gate.resolve();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(h.armed()[0]?.ms, 10, 'the newer state is armed, not parked');
  await h.fireNext();
  assert.deepEqual(states, [1, 2]);
  assert.equal(h.pendingStores.has('room-a'), false);
});

test('the shutdown flush skips a parked store and logs it instead of failing', async () => {
  let attempts = 0;
  const errors = [];
  const h = harness(async (name) => {
    attempts += 1;
    if (name !== 'room-c') throw tooLarge();
  }, parking);

  h.scheduler.schedule('room-a', new Uint8Array([1, 2, 3]));
  await h.fireNext();
  // room-b first parks during the flush itself.
  h.scheduler.schedule('room-b', new Uint8Array([4]));
  h.scheduler.schedule('room-c', new Uint8Array([5]));
  attempts = 0;

  await h.scheduler.flush({ wait: async () => {}, onError: (...args) => errors.push(args) });

  assert.equal(attempts, 2, 'room-b and room-c are tried once each, room-a not at all');
  assert.deepEqual([...h.pendingStores.keys()], ['room-a', 'room-b']);
  assert.equal(errors.length, 2);
  assert.match(
    errors[0][0],
    /^\[hocuspocus\] shutdown flush skipped doc:[0-9a-f]{10}: its 3-byte state cannot be stored:$/,
  );
  assert.match(
    errors[1][0],
    /^\[hocuspocus\] shutdown flush skipped doc:[0-9a-f]{10}: its 1-byte state cannot be stored:$/,
  );
  assert.equal(errors[0][1].code, 'TOO_LARGE');
});

test('unloading a document drops its parked state', async () => {
  const h = harness(async () => {
    throw tooLarge();
  }, parking);

  h.scheduler.schedule('room-a', new Uint8Array([1]));
  await h.fireNext();
  h.scheduler.documentUnloaded('room-a');

  assert.equal(h.pendingStores.has('room-a'), false);
  assert.equal(h.discards.length, 1);
  assert.deepEqual(h.discards[0].slice(0, 2), ['room-a', [1]]);
  assert.equal(h.discards[0][2].code, 'TOO_LARGE');
});

test('a store still running at unload is dropped if it parks, retried if it fails otherwise', async () => {
  const gates = { 'room-a': deferred(), 'room-b': deferred() };
  const h = harness(async (name) => {
    await gates[name].promise;
    throw name === 'room-a' ? tooLarge() : new Error('database unavailable');
  }, parking);

  h.scheduler.schedule('room-a', new Uint8Array([1]), { immediate: true });
  h.scheduler.schedule('room-b', new Uint8Array([2]), { immediate: true });
  await h.fireNext();
  await h.fireNext();
  h.scheduler.documentUnloaded('room-a');
  h.scheduler.documentUnloaded('room-b');
  gates['room-a'].resolve();
  gates['room-b'].resolve();
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(
    h.discards.map(([name]) => name),
    ['room-a'],
  );
  assert.deepEqual([...h.pendingStores.keys()], ['room-b'], 'other failures keep retrying');
  assert.equal(h.armed().length, 1);
});

test('a document that loads again keeps the state its unloaded session could not store', async () => {
  const gate = deferred();
  const h = harness(async () => {
    await gate.promise;
    throw tooLarge();
  }, parking);

  h.scheduler.schedule('room-a', new Uint8Array([1]), { immediate: true });
  await h.fireNext();
  h.scheduler.documentUnloaded('room-a');
  const settled = h.scheduler.settle('room-a');
  gate.resolve();

  assert.deepEqual([...(await settled)], [1], 'the new session carries it');
  assert.deepEqual(h.discards, []);
  assert.equal(h.pendingStores.has('room-a'), true);
});

test('a newer edit keeps a room already waiting for a write slot in the queue', async () => {
  const first = deferred();
  const writes = [];
  const h = harness(
    async (name, bytes) => {
      writes.push([name, ...bytes]);
      if (name === 'busy') await first.promise;
    },
    { storeConcurrency: 1 },
  );
  h.scheduler.schedule('busy', new Uint8Array([0]));
  await h.fireNext();
  h.scheduler.schedule('editing', new Uint8Array([1]));
  await h.fireNext();
  h.scheduler.schedule('editing', new Uint8Array([2]));
  first.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes, [
    ['busy', 0],
    ['editing', 2],
  ]);
});

test('edits during an outage preserve the longer retry backoff', async () => {
  const states = [];
  const h = harness(async (_name, bytes) => {
    states.push([...bytes]);
    if (states.length < 3) throw new Error('database offline');
  });
  h.scheduler.schedule('room', new Uint8Array([1]));
  await h.fireNext();
  await h.fireNext();
  const retry = h.armed()[0];
  assert.equal(retry.ms, 40);
  h.scheduler.schedule('room', new Uint8Array([2]));
  assert.equal(h.armed()[0], retry);
  await h.fireNext();
  assert.deepEqual(states, [[1], [1], [2]]);
});

test('evict drops a pending debounced write so a deleted document is never flushed back', async () => {
  const writes = [];
  const h = harness(async (name, bytes) => {
    writes.push([name, ...bytes]);
  });
  h.scheduler.schedule('deleted-canvas', new Uint8Array([9, 9]));
  assert.equal(h.pendingStores.has('deleted-canvas'), true);
  h.scheduler.evict('deleted-canvas');
  assert.equal(h.pendingStores.has('deleted-canvas'), false);
  assert.equal(h.armed().length, 0);
  await h.scheduler.flush({ wait: async () => {} });
  assert.deepEqual(writes, []);
});

test('/revoke with evict:true closes pending sockets with 4404 while loadDocument or onAuthenticate is in flight', async () => {
  const serverPath = fileURLToPath(new URL('./server.mjs', import.meta.url));
  const secret = 'evict-race-test-secret';
  const origin = 'https://app.example.test';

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
  const varString = (text) => {
    const bytes = Buffer.from(text);
    return Buffer.concat([varUint(bytes.length), bytes]);
  };
  const authFrame = (doc, token) =>
    Buffer.concat([varString(doc), varUint(2), varUint(0), varString(token)]);
  const mintToken = (doc) => {
    const claims = { v: 1, sub: 'user-1', doc, exp: Math.floor(Date.now() / 1000) + 600 };
    const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
  };

  // 1) Hold Postgres TCP handshake open so Database.fetch inside loadDocument stays in flight.
  const pgSockets = new Set();
  let pgConnectedResolve;
  const pgConnected = new Promise((resolve) => {
    pgConnectedResolve = resolve;
  });
  const fakePg = createTcpServer((sock) => {
    pgSockets.add(sock);
    sock.on('error', () => {});
    pgConnectedResolve();
  });
  await new Promise((resolve) => fakePg.listen(0, '127.0.0.1', resolve));
  const pgPort = fakePg.address().port;

  // 2) Configurable authz server so we can also pause onAuthenticate mid-flight.
  let holdAuthzForDoc = null;
  let heldAuthzRes = null;
  let authzHeldResolve;
  const authzHeld = new Promise((resolve) => {
    authzHeldResolve = resolve;
  });
  const authzServer = createHttpServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      let parsed = {};
      try {
        parsed = JSON.parse(body);
      } catch {
        /* ignore */
      }
      if (holdAuthzForDoc && parsed.document === holdAuthzForDoc) {
        heldAuthzRes = res;
        authzHeldResolve();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ allowed: true }));
    });
  });
  await new Promise((resolve) => authzServer.listen(0, '127.0.0.1', resolve));
  const authzPort = authzServer.address().port;

  const freePortProbe = createTcpServer();
  await new Promise((resolve) => freePortProbe.listen(0, '127.0.0.1', resolve));
  const relayPort = freePortProbe.address().port;
  await new Promise((resolve) => freePortProbe.close(resolve));

  const child = spawn(process.execPath, [serverPath], {
    env: {
      PATH: process.env.PATH,
      HOCUSPOCUS_PORT: String(relayPort),
      HOCUSPOCUS_BIND: '127.0.0.1',
      HOCUSPOCUS_AUTH_SECRET: secret,
      HOCUSPOCUS_ALLOWED_ORIGINS: origin,
      HOCUSPOCUS_AUTHZ_URL: `http://127.0.0.1:${authzPort}/api/collab/authz`,
      DATABASE_URL: `postgres://127.0.0.1:${pgPort}/evict_race_test`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const postRevoke = (docName) =>
    new Promise((resolve, reject) => {
      const payload = JSON.stringify({ document: docName, evict: true });
      const req = httpRequest(
        {
          host: '127.0.0.1',
          port: relayPort,
          method: 'POST',
          path: '/revoke',
          headers: {
            'X-Collab-Secret': secret,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          },
        },
        (res) => {
          res.resume();
          res.once('end', () => resolve(res.statusCode));
        },
      );
      req.once('error', reject);
      req.end(payload);
    });

  const openWs = () =>
    new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${relayPort}`, { headers: { Origin: origin } });
      ws.once('error', reject);
      ws.once('open', () => resolve(ws));
    });

  try {
    let logs = '';
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`relay startup timeout:\n${logs}`)), 8_000);
      const onOut = (chunk) => {
        logs += chunk;
        if (logs.includes('listening on')) {
          clearTimeout(timer);
          resolve();
        }
      };
      child.stdout.on('data', onOut);
      child.stderr.on('data', onOut);
    });

    // Race A: loadDocument (Database.fetch) is suspended in flight when /revoke evict:true lands.
    const docA = 'deleted-during-load';
    const wsA = await openWs();
    const closePromiseA = new Promise((resolve) =>
      wsA.once('close', (code, reason) => resolve({ code, reason: reason.toString() })),
    );
    wsA.send(authFrame(docA, mintToken(docA)));
    await pgConnected;

    assert.equal(await postRevoke(docA), 202);
    const closedA = await closePromiseA;
    assert.equal(closedA.code, 4404);
    assert.equal(closedA.reason, 'document-deleted');

    // Release the hung PG socket so loadDocument teardown finishes cleanly.
    for (const sock of pgSockets) sock.destroy();
    pgSockets.clear();

    // Race B: onAuthenticate (authz.admission) is suspended in flight when /revoke evict:true lands.
    const docB = 'deleted-during-authz';
    holdAuthzForDoc = docB;
    const wsB = await openWs();
    const deniedFrameB = new Promise((resolve) => {
      wsB.on('message', (frame) => {
        const text = frame.toString('latin1');
        if (text.includes('document-deleted') || text.includes('permission')) resolve(text);
      });
    });
    wsB.send(authFrame(docB, mintToken(docB)));
    await authzHeld;

    assert.equal(await postRevoke(docB), 202);
    heldAuthzRes.writeHead(200, { 'Content-Type': 'application/json' });
    heldAuthzRes.end(JSON.stringify({ allowed: true }));

    const deniedText = await deniedFrameB;
    assert.ok(deniedText.length > 0);
    assert.equal(pgSockets.size, 0, 'evicted auth never triggered Database.fetch');
    wsB.terminate();
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    for (const sock of pgSockets) sock.destroy();
    await new Promise((resolve) => fakePg.close(resolve));
    await new Promise((resolve) => authzServer.close(resolve));
  }
});
