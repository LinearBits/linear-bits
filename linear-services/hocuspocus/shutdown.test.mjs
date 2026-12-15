import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createStoreScheduler } from './store-scheduler.mjs';
import { completeShutdown, installShutdownSignals } from './shutdown.mjs';

test('completeShutdown flushes while the server stops, again after it, and still closes the pool after failure', async () => {
  const calls = [];
  const errors = [];
  const exitCode = await completeShutdown({
    flushPending: async () => {
      calls.push('flush');
      throw new Error('store failed');
    },
    destroyServer: async () => calls.push('server'),
    closePool: async () => calls.push('pool'),
    onError: (...args) => errors.push(args),
  });

  assert.equal(exitCode, 1);
  assert.deepEqual(calls, ['flush', 'server', 'flush', 'pool']);
  assert.equal(errors.length, 1);
  assert.match(errors[0][0], /pending store flush/);
});

test('completeShutdown reports cleanup failures and attempts every phase', async () => {
  const calls = [];
  const exitCode = await completeShutdown({
    flushPending: async () => calls.push('flush'),
    destroyServer: async () => {
      calls.push('server');
      throw new Error('destroy failed');
    },
    closePool: async () => {
      calls.push('pool');
      throw new Error('pool failed');
    },
    onError: () => {},
  });

  assert.equal(exitCode, 1);
  assert.deepEqual(calls, ['flush', 'server', 'flush', 'pool']);
});

test('completeShutdown returns success only when every configured phase succeeds', async () => {
  const calls = [];
  const exitCode = await completeShutdown({
    flushPending: async () => calls.push('flush'),
    destroyServer: async () => calls.push('server'),
    closePool: null,
    onError: () => assert.fail('no error expected'),
  });

  assert.equal(exitCode, 0);
  assert.deepEqual(calls, ['flush', 'server', 'flush']);
});

test('completeShutdown closes Postgres only after the scheduler drains the newest state', async () => {
  let releaseFirst;
  const firstWrite = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  let fireStore;
  const pendingStores = new Map();
  const states = [];
  const scheduler = createStoreScheduler({
    pendingStores,
    debounceMs: 10,
    setTimer(fn) {
      fireStore = fn;
      return { id: 1 };
    },
    clearTimer() {},
    async runStore(_documentName, state) {
      states.push([...state]);
      if (state[0] === 1) await firstWrite;
    },
  });

  scheduler.schedule('room-a', new Uint8Array([1]));
  fireStore();
  await new Promise((resolve) => setImmediate(resolve));
  scheduler.schedule('room-a', new Uint8Array([2]));

  const calls = [];
  const shuttingDown = completeShutdown({
    destroyServer: async () => calls.push('server'),
    flushPending: () => scheduler.flush({ wait: async () => {} }),
    closePool: async () => calls.push('pool'),
    onError: () => assert.fail('shutdown must succeed'),
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['server']);

  releaseFirst();
  assert.equal(await shuttingDown, 0);
  assert.deepEqual(states, [[1], [2]]);
  assert.deepEqual(calls, ['server', 'pool']);
});

test('completeShutdown bounds a stuck phase, reports failure, and still attempts cleanup', async () => {
  const calls = [];
  const errors = [];
  const exitCode = await completeShutdown({
    destroyServer: () => new Promise(() => {}),
    flushPending: async () => calls.push('flush'),
    closePool: async () => calls.push('pool'),
    onError: (...args) => errors.push(args),
    timeoutMs: 50,
    phaseTimeoutMs: 10,
  });

  assert.equal(exitCode, 1);
  // The flush does not wait for a stuck destroy to time out.
  assert.deepEqual(calls, ['flush', 'flush', 'pool']);
  assert.match(errors[0][1].message, /server shutdown timed out/);
});

test('a second shutdown signal reaches the handler instead of killing the relay mid-flush', () => {
  const target = new EventEmitter();
  const calls = [];
  installShutdownSignals((signal) => calls.push(signal), { target });

  target.emit('SIGINT');
  // With no listener left, Node applies the default action and the process dies.
  assert.equal(target.listenerCount('SIGINT'), 1);
  assert.equal(target.listenerCount('SIGTERM'), 1);
  target.emit('SIGINT');
  target.emit('SIGTERM');
  assert.deepEqual(calls, ['SIGINT', 'SIGINT', 'SIGTERM']);

  const server = readFileSync(new URL('./server.mjs', import.meta.url), 'utf8');
  assert.match(server, /installShutdownSignals\(shutdown\)/);
  assert.doesNotMatch(server, /process\.once\('SIG/);
});
