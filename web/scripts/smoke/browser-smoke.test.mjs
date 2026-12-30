import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { CdpSession, PlaywrightCdpSession } from '../lib/browser-smoke.mjs';

function sessionWith(send) {
  const socket = new EventEmitter();
  socket.send = (raw) => send(socket, JSON.parse(raw));
  return new CdpSession(socket);
}

test('navigation reports a missing load event while the command is still pending', async () => {
  const session = sessionWith(() => {});
  await assert.rejects(session.navigate('about:blank', 10), /Chrome event Page.loadEventFired/);
  await delay(20);
});

test('navigation command failure also handles the later missing load event', async () => {
  const session = sessionWith((socket, { id }) => {
    queueMicrotask(() =>
      socket.emit('message', JSON.stringify({ id, result: { errorText: 'net::ERR_ABORTED' } })),
    );
  });
  await assert.rejects(session.navigate('about:blank', 10), /Navigation failed: net::ERR_ABORTED/);
  await delay(20);
});

test('navigation accepts a load event arriving before its command response', async () => {
  const session = sessionWith((socket, { id }) => {
    socket.emit('message', JSON.stringify({ method: 'Page.loadEventFired', params: {} }));
    socket.emit('message', JSON.stringify({ id, result: {} }));
  });
  await session.navigate('about:blank', 100);
});

test('PlaywrightCdpSession bridges direct listeners map access and commands', async () => {
  const fakeCdp = new EventEmitter();
  const sent = [];
  fakeCdp.send = async (method, params) => {
    sent.push({ method, params });
    if (method === 'Page.navigate') {
      queueMicrotask(() => fakeCdp.emit('Page.loadEventFired', {}));
      return {};
    }
    if (method === 'Runtime.evaluate') {
      return { result: { value: 42 } };
    }
    return {};
  };
  fakeCdp.detach = async () => {};

  const session = new PlaywrightCdpSession(fakeCdp);
  const consoleMessages = [];
  const listeners = session.listeners.get('Runtime.consoleAPICalled') ?? new Set();
  listeners.add((params) => consoleMessages.push(params.type));
  session.listeners.set('Runtime.consoleAPICalled', listeners);

  fakeCdp.emit('Runtime.consoleAPICalled', { type: 'error' });
  await session.navigate('https://example.test', 100);
  const evaluated = await session.evaluate('6 * 7');
  await session.close();

  assert.deepEqual(consoleMessages, ['error']);
  assert.equal(evaluated, 42);
  assert.equal(sent[0].method, 'Page.navigate');
});

test('PlaywrightCdpSession times out stalled CDP commands', async () => {
  const fakeCdp = new EventEmitter();
  fakeCdp.send = () => new Promise(() => {});
  const session = new PlaywrightCdpSession(fakeCdp);
  await assert.rejects(
    session.send('Runtime.evaluate', {}, 15),
    /Timed out waiting for Chrome command Runtime\.evaluate/,
  );
});
