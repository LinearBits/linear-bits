import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import { roomCountFromHealth, runRecoveryProbe } from './probes.mjs';

test('room recovery telemetry requires a nonnegative integer', () => {
  assert.equal(roomCountFromHealth({ rooms: 0 }), 0);
  assert.equal(roomCountFromHealth({ rooms: 3 }), 3);
  assert.equal(roomCountFromHealth({}), null);
  assert.equal(roomCountFromHealth({ rooms: -1 }), null);
  assert.equal(roomCountFromHealth({ rooms: '0' }), null);
});

test('recovery requires database readiness and reads room telemetry from liveness', async (t) => {
  const paths = [];
  const server = http.createServer((req, res) => {
    assert.equal(req.headers['x-forwarded-for'], undefined);
    paths.push(req.url);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(req.url === '/readyz' ? { ok: true, database: 'ok' } : { ok: true, rooms: 0 }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const result = await runRecoveryProbe({ baseUrl: `http://127.0.0.1:${server.address().port}` }, 1);
  assert.equal(result.successRate, 1);
  assert.equal(result.roomsAfter, 0);
  assert.deepEqual(paths, ['/readyz', '/healthz']);
});
