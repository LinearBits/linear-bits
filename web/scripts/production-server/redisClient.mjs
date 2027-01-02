// Minimal zero-dependency RESP2 client for optional Microsoft Garnet / Redis
// backing of the production-server run-token replay guard, daily run counter,
// and rate limiters. Falls back cleanly to in-memory state when REDIS_URL is
// unset or unreachable.
import net from 'node:net';
import tls from 'node:tls';

export function parseRedisUrl(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  const parsed = URL.parse(value);
  if (!parsed || (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:')) {
    throw new Error('REDIS_URL must use redis:// or rediss://');
  }
  const port = parsed.port ? Number.parseInt(parsed.port, 10) : 6379;
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('REDIS_URL port is invalid');
  }
  const dbPath = parsed.pathname.replace(/^\//, '');
  const db = dbPath ? Number.parseInt(dbPath, 10) : 0;
  return {
    tls: parsed.protocol === 'rediss:',
    host: parsed.hostname,
    port,
    username: parsed.username ? decodeURIComponent(parsed.username) : '',
    password: parsed.password ? decodeURIComponent(parsed.password) : '',
    db: Number.isInteger(db) && db >= 0 ? db : 0,
  };
}

export function encodeRespCommand(parts) {
  const chunks = [Buffer.from(`*${parts.length}\r\n`, 'utf8')];
  for (const part of parts) {
    const buf = Buffer.isBuffer(part) ? part : Buffer.from(String(part), 'utf8');
    chunks.push(Buffer.from(`$${buf.length}\r\n`, 'utf8'), buf, Buffer.from('\r\n', 'utf8'));
  }
  return Buffer.concat(chunks);
}

/**
 * Parses one complete RESP2 frame from `buf` starting at offset `0`.
 * Returns `{ value, rest }` when complete, or `null` if more bytes are needed.
 */
export function parseRespFrame(buf, offset = 0) {
  if (offset >= buf.length) return null;
  const prefix = buf[offset];
  const lineEnd = buf.indexOf('\r\n', offset + 1);
  if (lineEnd === -1) return null;
  const line = buf.subarray(offset + 1, lineEnd).toString('utf8');

  if (prefix === 43 /* + */) {
    return { value: line, rest: lineEnd + 2 };
  }
  if (prefix === 58 /* : */) {
    return { value: Number.parseInt(line, 10), rest: lineEnd + 2 };
  }
  if (prefix === 45 /* - */) {
    const err = new Error(line);
    err.name = 'RespError';
    return { error: err, rest: lineEnd + 2 };
  }
  if (prefix === 36 /* $ */) {
    const len = Number.parseInt(line, 10);
    if (len === -1) return { value: null, rest: lineEnd + 2 };
    const end = lineEnd + 2 + len;
    if (buf.length < end + 2) return null;
    return { value: buf.subarray(lineEnd + 2, end).toString('utf8'), rest: end + 2 };
  }
  if (prefix === 42 /* * */) {
    const count = Number.parseInt(line, 10);
    if (count === -1) return { value: null, rest: lineEnd + 2 };
    let cursor = lineEnd + 2;
    const out = [];
    for (let i = 0; i < count; i += 1) {
      const item = parseRespFrame(buf, cursor);
      if (!item) return null;
      if (item.error) return { error: item.error, rest: item.rest };
      out.push(item.value);
      cursor = item.rest;
    }
    return { value: out, rest: cursor };
  }
  throw new Error(`Unsupported RESP2 prefix byte: ${prefix}`);
}

export function createRedisClient(redisUrl, { timeoutMs = 1500 } = {}) {
  const cfg = parseRedisUrl(redisUrl);
  if (!cfg) return null;

  let socket = null;
  let connecting = null;
  let buffer = Buffer.alloc(0);
  const waiters = [];

  function rejectAll(err) {
    while (waiters.length > 0) {
      const w = waiters.shift();
      clearTimeout(w.timer);
      w.reject(err);
    }
  }

  function destroySocket(err) {
    if (socket) {
      const old = socket;
      socket = null;
      old.removeAllListeners();
      old.destroy();
    }
    buffer = Buffer.alloc(0);
    if (err) rejectAll(err);
  }

  function onData(chunk) {
    buffer = buffer.length === 0 ? chunk : Buffer.concat([buffer, chunk]);
    while (waiters.length > 0) {
      let frame;
      try {
        frame = parseRespFrame(buffer, 0);
      } catch (err) {
        destroySocket(err);
        return;
      }
      if (!frame) return;
      buffer = buffer.subarray(frame.rest);
      const w = waiters.shift();
      clearTimeout(w.timer);
      if (frame.error) w.reject(frame.error);
      else w.resolve(frame.value);
    }
  }

  function sendRaw(parts) {
    return new Promise((resolve, reject) => {
      if (!socket || socket.destroyed) {
        reject(new Error('RESP socket is closed'));
        return;
      }
      const timer = setTimeout(() => {
        destroySocket(new Error('RESP command timed out'));
      }, timeoutMs);
      timer.unref?.();
      waiters.push({ resolve, reject, timer });
      socket.write(encodeRespCommand(parts), (err) => {
        if (err) destroySocket(err);
      });
    });
  }

  async function ensureConnected() {
    if (socket && !socket.destroyed) return;
    if (connecting) return connecting;
    connecting = (async () => {
      const conn = cfg.tls
        ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host })
        : net.createConnection({ host: cfg.host, port: cfg.port });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          conn.destroy();
          reject(new Error('RESP connect timed out'));
        }, timeoutMs);
        timer.unref?.();
        const onErr = (err) => {
          clearTimeout(timer);
          reject(err);
        };
        conn.once('error', onErr);
        conn.once(cfg.tls ? 'secureConnect' : 'connect', () => {
          clearTimeout(timer);
          conn.removeListener('error', onErr);
          resolve();
        });
      });
      socket = conn;
      socket.on('data', onData);
      socket.on('error', (err) => destroySocket(err));
      socket.on('close', () => destroySocket(new Error('RESP connection closed')));
      try {
        if (cfg.password) {
          const authArgs = cfg.username
            ? ['AUTH', cfg.username, cfg.password]
            : ['AUTH', cfg.password];
          await sendRaw(authArgs);
        }
        if (cfg.db > 0) {
          await sendRaw(['SELECT', String(cfg.db)]);
        }
      } catch (err) {
        destroySocket(err);
        throw err;
      }
    })();
    try {
      await connecting;
    } finally {
      connecting = null;
    }
  }

  return {
    async command(...parts) {
      await ensureConnected();
      return sendRaw(parts);
    },
    async close() {
      destroySocket(new Error('RESP client closed'));
    },
  };
}
