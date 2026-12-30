import assert from 'node:assert/strict';
import net from 'node:net';
import test from 'node:test';
import {
  createRedisClient,
  encodeRespCommand,
  parseRedisUrl,
  parseRespFrame,
} from './redisClient.mjs';

test('parseRedisUrl handles empty, auth, tls, and db index', () => {
  assert.equal(parseRedisUrl(''), null);
  assert.equal(parseRedisUrl('   '), null);
  assert.deepEqual(parseRedisUrl('redis://:secret%21@garnet.internal:6379/2'), {
    tls: false,
    host: 'garnet.internal',
    port: 6379,
    username: '',
    password: 'secret!',
    db: 2,
  });
  assert.equal(parseRedisUrl('rediss://cache.example.com').tls, true);
  assert.throws(() => parseRedisUrl('http://localhost:6379'));
});

test('encodeRespCommand and parseRespFrame round-trip RESP2 types', () => {
  assert.equal(
    encodeRespCommand(['SET', 'k', 'v']).toString('utf8'),
    '*3\r\n$3\r\nSET\r\n$1\r\nk\r\n$1\r\nv\r\n',
  );
  assert.deepEqual(parseRespFrame(Buffer.from('+OK\r\n')), { value: 'OK', rest: 5 });
  assert.deepEqual(parseRespFrame(Buffer.from(':42\r\n')), { value: 42, rest: 5 });
  assert.deepEqual(parseRespFrame(Buffer.from('$-1\r\n')), { value: null, rest: 5 });
  assert.deepEqual(parseRespFrame(Buffer.from('$5\r\nhello\r\n')), { value: 'hello', rest: 11 });
  assert.equal(parseRespFrame(Buffer.from('$5\r\nhel')), null);
  const errFrame = parseRespFrame(Buffer.from('-ERR nope\r\n'));
  assert.equal(errFrame.error.message, 'ERR nope');
});

test('createRedisClient authenticates and executes SET NX PX + INCR against RESP2 server', async () => {
  const seen = [];
  const kv = new Map();
  const server = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length > 0) {
        const parsed = parseRespFrame(buf, 0);
        if (!parsed) break;
        buf = buf.subarray(parsed.rest);
        const cmd = parsed.value;
        seen.push(cmd);
        const op = String(cmd[0]).toUpperCase();
        if (op === 'AUTH') {
          sock.write(cmd[1] === 'pw' ? '+OK\r\n' : '-ERR invalid\r\n');
        } else if (op === 'SET') {
          if (cmd.includes('NX') && kv.has(cmd[1])) {
            sock.write('$-1\r\n');
          } else {
            kv.set(cmd[1], cmd[2]);
            sock.write('+OK\r\n');
          }
        } else if (op === 'INCR') {
          const next = Number(kv.get(cmd[1]) || 0) + 1;
          kv.set(cmd[1], String(next));
          sock.write(`:${next}\r\n`);
        } else {
          sock.write('-ERR unknown\r\n');
        }
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const client = createRedisClient(`redis://:pw@127.0.0.1:${port}/0`);
  try {
    assert.equal(await client.command('SET', 'tok:1', '1', 'NX', 'PX', '5000'), 'OK');
    assert.equal(await client.command('SET', 'tok:1', '1', 'NX', 'PX', '5000'), null);
    assert.equal(await client.command('INCR', 'daily:2026-12-30'), 1);
    assert.equal(await client.command('INCR', 'daily:2026-12-30'), 2);
    assert.deepEqual(seen[0], ['AUTH', 'pw']);
  } finally {
    await client.close();
    await new Promise((r) => server.close(r));
  }
});
