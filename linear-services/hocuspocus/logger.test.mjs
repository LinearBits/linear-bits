import assert from 'node:assert/strict';
import test from 'node:test';
import { createRelayLogger } from './logger.mjs';
import { createLogThrottle } from './policy.mjs';

function captureStream() {
  const lines = [];
  return {
    lines,
    write(chunk) {
      lines.push(String(chunk));
    },
  };
}

test('emits single-line JSON logs with ts, level, service, msg, and normalized error fields', () => {
  const out = captureStream();
  const err = captureStream();
  const log = createRelayLogger({ service: 'hocuspocus', format: 'json', out, err });

  log.info('listening on 127.0.0.1:1234', { port: 1234 });
  log.warn('authorization re-check indeterminate', { reason: 'timeout' });
  const boom = Object.assign(new Error('pg reset'), { code: 'ECONNRESET' });
  log.error('idle Postgres client error', boom, { doc: 'abc123' });

  assert.equal(out.lines.length, 1);
  const infoEntry = JSON.parse(out.lines[0]);
  assert.equal(infoEntry.level, 'info');
  assert.equal(infoEntry.service, 'hocuspocus');
  assert.equal(infoEntry.msg, 'listening on 127.0.0.1:1234');
  assert.equal(infoEntry.port, 1234);
  assert.match(infoEntry.ts, /^\d{4}-\d{2}-\d{2}T/);

  assert.equal(err.lines.length, 2);
  const warnEntry = JSON.parse(err.lines[0]);
  assert.equal(warnEntry.level, 'warn');
  assert.equal(warnEntry.reason, 'timeout');

  const errorEntry = JSON.parse(err.lines[1]);
  assert.equal(errorEntry.level, 'error');
  assert.equal(errorEntry.error, 'pg reset');
  assert.equal(errorEntry.error_code, 'ECONNRESET');
  assert.equal(errorEntry.doc, 'abc123');
});

test('supports text format, errorCallback stripping, and createLogThrottle integration', () => {
  const out = captureStream();
  const err = captureStream();
  const log = createRelayLogger({ service: 'hocuspocus', format: 'text', out, err });
  log.info('listening on 127.0.0.1:9999');
  log.errorCallback('[hocuspocus] server shutdown failed:', new Error('boom'));
  assert.match(out.lines[0], /^\[hocuspocus\] INFO listening on 127\.0\.0\.1:9999\n$/);
  assert.match(err.lines[0], /^\[hocuspocus\] ERROR server shutdown failed \{"error":"boom"\}\n$/);

  const jsonErr = captureStream();
  const jsonLog = createRelayLogger({ service: 'hocuspocus', format: 'json', out, err: jsonErr });
  const throttled = createLogThrottle((message) => jsonLog.warn(message), { intervalMs: 60_000 });
  throttled('refusing websocket upgrade');
  throttled('refusing websocket upgrade');
  assert.equal(jsonErr.lines.length, 1);
  assert.equal(JSON.parse(jsonErr.lines[0]).msg, 'refusing websocket upgrade');
});

test('sanitizes Date, URL, Buffer, DAGs, real cycles, nested Errors, and throwing getters without dropping entries', () => {
  const out = captureStream();
  const err = captureStream();
  const log = createRelayLogger({ service: 'hocuspocus', format: 'json', out, err });

  const shared = { ok: true };
  const cyclic = { name: 'node' };
  cyclic.self = cyclic;
  const withBadGetter = {};
  Object.defineProperty(withBadGetter, 'bad', {
    enumerable: true,
    get() {
      throw new Error('getter boom');
    },
  });
  const ts = new Date('2026-12-28T00:00:00.000Z');
  const url = new URL('https://example.com/collab');
  const buf = Buffer.from('hi');

  log.info('complex', {
    tsVal: ts,
    urlVal: url,
    bufVal: buf,
    a: shared,
    b: shared,
    cyclic,
    nestedErr: new Error('inner'),
    badGetter: withBadGetter,
    big: 42n,
  });

  const entry = JSON.parse(out.lines[0]);
  assert.equal(entry.tsVal, '2026-12-28T00:00:00.000Z');
  assert.equal(entry.urlVal, 'https://example.com/collab');
  assert.deepEqual(entry.bufVal, { type: 'Buffer', data: [104, 105] });
  assert.deepEqual(entry.a, { ok: true });
  assert.deepEqual(entry.b, { ok: true });
  assert.equal(entry.cyclic.self, '[Circular]');
  assert.deepEqual(entry.nestedErr, { error: 'inner' });
  assert.equal(entry.badGetter.bad, '[Unserializable]');
  assert.equal(entry.big, '42');
});
