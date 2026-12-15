import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { CdpSession } from '../lib/browser-smoke.mjs';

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
