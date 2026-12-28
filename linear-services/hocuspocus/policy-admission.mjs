/**
 * Connection policy for the relay: origin admission, what a socket may cost
 * before it has authenticated, live authorization re-checks, and the
 * persistence health that /healthz reports.
 *
 * These live outside server.mjs so every rule is unit-testable without booting
 * a websocket server and a Postgres pool.
 */
import { BlockList, isIP } from 'node:net';

/** `https://Host:443/` and `https://host:443` must compare equal. */
export function normalizeOrigin(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return `${url.protocol}//${url.host}`.toLowerCase();
  } catch {
    return raw.replace(/\/+$/, '').toLowerCase();
  }
}

/** `http://localhost:4321`, `http://127.0.0.1:…`, `http://[::1]:…` — a browser on this machine. */
export function isLoopbackOrigin(value) {
  const origin = normalizeOrigin(value);
  if (!origin) return false;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
}

/**
 * Origin allowlist for the websocket handshake.
 *
 * assertAllowed THROWS to reject. Hocuspocus treats an `onConnect` hook that
 * merely returns a falsy value as success — the return value is merged into the
 * hook context and the socket is admitted anyway — so an allowlist that returns
 * false is a no-op that admits every origin.
 */
/**
 * Whether this relay runs as a hosted deploy, where the origin allowlist is the
 * whole policy and loopback origins are not admitted. Mirrors the pad API
 * (shared/config.IsProduction: APP_ENV/GO_ENV/ENVIRONMENT = production|prod, or
 * a Railway environment id) plus the relay's own historical markers, and the
 * explicit HOCUSPOCUS_HOSTED the API sets on the relay it spawns, so the two
 * sides cannot disagree about one origin.
 */
export function isHostedDeploy(env) {
  const flag = String(env.HOCUSPOCUS_HOSTED ?? '').trim();
  if (flag === '1' || /^true$/i.test(flag)) return true;
  if (String(env.RAILWAY_ENVIRONMENT ?? '').trim()) return true;
  if (String(env.RAILWAY_ENVIRONMENT_ID ?? '').trim()) return true;
  if (/^production$/i.test(String(env.NODE_ENV ?? '').trim())) return true;
  for (const name of ['APP_ENV', 'GO_ENV', 'ENVIRONMENT']) {
    const value = String(env[name] ?? '').trim();
    if (/^(production|prod)$/i.test(value)) return true;
  }
  return false;
}

export function createOriginGuard(origins, { allowAny = false, allowLoopback = false } = {}) {
  const allowed = new Set((origins ?? []).map(normalizeOrigin).filter(Boolean));
  return {
    get size() {
      return allowed.size;
    },
    assertAllowed(originHeader) {
      // Local insecure mode has no allowlist and binds to loopback. Browsers
      // always send Origin, so refusing them would make `make start` unable
      // to open a room. Production never sets allowAny: it refuses to boot
      // without HOCUSPOCUS_ALLOWED_ORIGINS.
      if (allowAny) return;
      const origin = normalizeOrigin(originHeader);
      // The pad API admits every loopback origin outside production, so a Learn
      // dev server on a port the allowlist predates still mints a collab token.
      // The relay has to admit the same origin, or that tab ends up with a
      // token it can never present: the handshake is refused and the room runs
      // "in solo mode" while the API says collaboration is on.
      if (allowLoopback && isLoopbackOrigin(origin)) return;
      // Local/dev without an allowlist still admits Origin-less tooling; once
      // HOCUSPOCUS_ALLOWED_ORIGINS is set (required in production), every
      // browser Origin must match an allowed scheme+host.
      if (allowed.size === 0) {
        if (origin === '') return;
        throw new Error(`origin not allowed: ${origin}`);
      }
      if (!allowed.has(origin)) {
        throw new Error(`origin not allowed: ${origin || '(missing)'}`);
      }
    },
  };
}

const MIB = 1024 * 1024;
/** Room above the document ceiling for the frame around a document-sized update. */
const PAYLOAD_HEADROOM_BYTES = MIB;
/** What a queued frame costs beyond its payload: ~260 bytes measured, rounded up. */
const FRAME_OVERHEAD_BYTES = 512;
const MIN_PAYLOAD_BYTES = 64 * 1024;
/** The largest document ceiling the relay accepts (64 MiB) plus the headroom. */
const MAX_PAYLOAD_BYTES = 64 * MIB + PAYLOAD_HEADROOM_BYTES;
/** What a socket may send before it authenticates (HOCUSPOCUS_PREAUTH_BUDGET_BYTES). */
export const PREAUTH_BUDGET = { fallback: 64 * 1024, min: 4 * 1024, max: 16 * MIB };
const DEFAULT_AUTH_TIMEOUT_MS = 10_000;
const MIN_AUTH_TIMEOUT_MS = 1_000;
const MAX_AUTH_TIMEOUT_MS = 60_000;

/**
 * Largest websocket frame the relay will read.
 *
 * The library hands this straight to `ws`, whose default is 100 MiB, and a frame
 * is held whole in memory before anything looks at it. A legitimate frame is a
 * Yjs update, which carries the content the document ends up holding: a whole
 * canvas written in one transaction, or cleared and rewritten over an existing
 * one, measured the persisted state plus ~60 bytes of framing. The relay
 * refuses to store a document past HOCUSPOCUS_MAX_DOCUMENT_BYTES, so a frame
 * larger than that is not part of a working room; the default is that ceiling
 * plus headroom for the envelope. A blank, non-numeric or tiny override falls
 * back to it, so a typo cannot make every update fail with 1009 and loop the
 * clients through reconnects.
 */
export function resolveMaxPayloadBytes(value, maxDocumentBytes) {
  const fallback = maxDocumentBytes + PAYLOAD_HEADROOM_BYTES;
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  const parsed = Number(text);
  if (!Number.isFinite(parsed) || parsed < MIN_PAYLOAD_BYTES) return fallback;
  return Math.min(Math.floor(parsed), MAX_PAYLOAD_BYTES);
}

/**
 * Integer env setting clamped to [min, max]. Blank or non-numeric counts as
 * unset: Railway can hand a service an empty variable, and `Number('')` is 0,
 * which used to clamp every such setting to its minimum instead of its default.
 */
export function resolveIntSetting(value, { fallback, min, max }) {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

/**
 * The listen port: PORT (Railway), else HOCUSPOCUS_PORT, else `fallback`. A
 * blank variable counts as unset, as in resolveIntSetting: `PORT ?? …` took an
 * empty PORT as the answer, `Number('')` made it 0, and the relay refused to
 * boot instead of using HOCUSPOCUS_PORT. Returns null for a value that is set
 * but is not a port.
 */
export function resolveListenPort(env, fallback = 1234) {
  const raw = [env.PORT, env.HOCUSPOCUS_PORT]
    .map((value) => String(value ?? '').trim())
    .find(Boolean);
  if (raw === undefined) return fallback;
  const port = Number(raw);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

/** How long a socket may stay unauthenticated; blank counts as unset. */
export function resolveAuthTimeoutMs(value) {
  return resolveIntSetting(value, {
    fallback: DEFAULT_AUTH_TIMEOUT_MS,
    min: MIN_AUTH_TIMEOUT_MS,
    max: MAX_AUTH_TIMEOUT_MS,
  });
}

/** Peers that are a proxy in front of the relay, never a browser it can tell apart. */
const PROXY_PEERS = new BlockList();
for (const [network, prefix] of [
  ['127.0.0.0', 8],
  ['10.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['100.64.0.0', 10],
]) {
  PROXY_PEERS.addSubnet(network, prefix, 'ipv4');
}
PROXY_PEERS.addAddress('::1', 'ipv6');
PROXY_PEERS.addSubnet('fc00::', 7, 'ipv6');
PROXY_PEERS.addSubnet('fe80::', 10, 'ipv6');

function unmapIPv4(address) {
  const lower = address.toLowerCase();
  if (!lower.startsWith('::ffff:')) return lower;
  const tail = lower.slice(7);
  if (isIP(tail) === 4) return tail;
  const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
  if (!hex) return lower;
  const hi = parseInt(hex[1], 16);
  const lo = parseInt(hex[2], 16);
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

function isProxyPeer(address, family = isIP(address)) {
  return Boolean(family && PROXY_PEERS.check(address, family === 6 ? 'ipv6' : 'ipv4'));
}

/**
 * The /64 an IPv6 address belongs to, e.g. `2001:db8:1:2::/64`. A subscriber is
 * routinely handed a whole /64 and can open every socket from a fresh address
 * in it, so keying per address gave one host as many per-address budgets as it
 * cared to, and the relay-wide cap was its to fill. The pad API keys its own
 * limits the same way (clientip.LimitKey).
 */
function ipv6Prefix64(address) {
  const [head, tail = ''] = address.split('%')[0].split('::');
  const groups = (part) => (part ? part.split(':') : []);
  const width = (list) => list.reduce((n, group) => n + (group.includes('.') ? 2 : 1), 0);
  const front = groups(head);
  const back = groups(tail);
  const zeros = address.includes('::') ? 8 - width(front) - width(back) : 0;
  const hextets = [...front, ...Array(Math.max(0, zeros)).fill('0'), ...back].slice(0, 4);
  return `${hextets.map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
}

/** An address as a per-client key: IPv4 as is, IPv6 by its /64. */
function addressKey(address) {
  return isIP(address) === 6 ? ipv6Prefix64(address) : address;
}

/**
 * The client address a per-address limit is keyed on, or '' when the relay
 * cannot see one.
 *
 * Every deploy of this relay sits behind exactly one proxy that appends the
 * peer it saw to X-Forwarded-For (Railway's edge), or behind the pad API on
 * loopback, which strips the header. The rightmost valid hop is therefore the
 * one no client can forge. Without a forwarded hop, a loopback or private peer
 * is that proxy, and keying on it would put every browser in one bucket that a
 * single abuser could fill for everyone; those sockets count against the
 * global cap only. IPv6 is keyed by its /64 (see ipv6Prefix64).
 */
export function clientAddress(request, { trustProxyHeaders = false } = {}) {
  const peer = unmapIPv4(String(request?.socket?.remoteAddress ?? '').trim());
  const family = isIP(peer);
  if (!family) return '';
  if (!isProxyPeer(peer, family)) return addressKey(peer);
  if (trustProxyHeaders) {
    const hops = String(request?.headers?.['x-forwarded-for'] ?? '').split(',');
    for (let i = hops.length - 1; i >= 0; i -= 1) {
      const hop = unmapIPv4(hops[i].trim());
      const hopFamily = isIP(hop);
      if (!hopFamily || isProxyPeer(hop, hopFamily)) continue;
      return addressKey(hop);
    }
  }
  return '';
}

/**
 * How many sockets may be unauthenticated at once, across the relay and per
 * client address. Each one may hold its pre-auth budget, so these two numbers
 * times that budget are the most the relay can be made to hold by peers that
 * never present a token.
 *
 * A slot is taken at the upgrade and given back when the socket authenticates
 * or closes, whichever comes first.
 */
export function createPreAuthSlots({
  maxSockets,
  maxPerAddress,
  maxUnknownSockets = Math.min(maxSockets, Math.max(maxPerAddress, Math.floor(maxSockets / 2))),
  addressOf = clientAddress,
}) {
  let open = 0;
  const perAddress = new Map();
  const held = new WeakMap();
  const UNKNOWN_ADDRESS_BUCKET = '__unknown__';
  return {
    /** null when admitted, otherwise the HTTP refusal for the upgrade. */
    acquire(request) {
      if (held.has(request)) return null;
      if (open >= maxSockets) {
        return {
          status: 503,
          statusText: 'Service Unavailable',
          reason: 'too many unauthenticated sockets',
        };
      }
      const rawAddress = addressOf(request);
      const address = rawAddress || UNKNOWN_ADDRESS_BUCKET;
      const limit = rawAddress ? maxPerAddress : maxUnknownSockets;
      if ((perAddress.get(address) ?? 0) >= limit) {
        return {
          status: 429,
          statusText: 'Too Many Requests',
          reason: 'too many unauthenticated sockets from one address',
        };
      }
      open += 1;
      perAddress.set(address, (perAddress.get(address) ?? 0) + 1);
      const socket = request?.socket;
      const release = () => {
        if (held.get(request) !== release) return;
        held.delete(request);
        socket?.off('close', release);
        open -= 1;
        const left = perAddress.get(address) - 1;
        if (left > 0) perAddress.set(address, left);
        else perAddress.delete(address);
      };
      held.set(request, release);
      socket?.once('close', release);
      if (socket?.destroyed) release();
      return null;
    },
    release(request) {
      held.get(request)?.();
    },
    get size() {
      return open;
    },
  };
}

/**
 * Serializes async tasks keyed by an object reference (e.g. a live connection)
 * in strict FIFO order without leaving rejected chains in the map.
 */
export function serializeByKey(queues, key, fn) {
  const prev = queues.get(key) ?? Promise.resolve();
  const result = prev.then(fn, fn);
  const cleanup = () => {
    if (queues.get(key) === tail) queues.delete(key);
  };
  const tail = result.then(cleanup, cleanup);
  queues.set(key, tail);
  return result;
}

/** Answer a websocket upgrade with a bare HTTP refusal and drop the connection. */
function refuseUpgrade(socket, status, reason) {
  // Node stops listening for socket errors once it emits 'upgrade', and ws only
  // starts once it takes the socket over, so a peer that resets while the
  // refusal is in flight would be an uncaught 'error' that takes the relay down.
  socket.on('error', () => socket.destroy());
  socket.once('finish', () => socket.destroy());
  socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

/**
 * `onUpgrade` hook: refuse a disallowed Origin while the connection is still a
 * plain HTTP request.
 *
 * The same allowlist `onConnect` applies, moved ahead of the handshake.
 * `onConnect` only runs once a client has sent an Auth message, so an Origin
 * that was never going to be admitted still got a websocket, and with it the
 * library's unbounded pre-auth queue. A browser on the wrong site now gets a
 * 403 and no socket. Origin is advisory (anything that is not a browser can
 * send any value), so this narrows who can try; createPreAuthGuard bounds what
 * a peer that lies about it can cost. `slots` (createPreAuthSlots) then bounds
 * how many such peers the relay holds at once.
 */
export function createUpgradeAdmission({ originGuard, slots = null, onRefused = () => {} }) {
  return async function onUpgrade({ request, socket }) {
    try {
      originGuard.assertAllowed(request.headers.origin);
    } catch (err) {
      refuseUpgrade(socket, 403, 'Forbidden');
      onRefused(err);
      // Rejecting with nothing is how a Hocuspocus hook says "handled": the chain
      // stops and the socket is not handed to the websocket server. Rejecting with
      // an error would be re-thrown out of the upgrade listener and kill the process.
      return Promise.reject();
    }
    const full = slots?.acquire(request);
    if (full) {
      refuseUpgrade(socket, full.status, full.statusText);
      onRefused(new Error(full.reason));
      return Promise.reject();
    }
  };
}

/**
 * Bound what a websocket can cost before it has authenticated.
 *
 * The library queues every frame that arrives ahead of a document's Auth
 * message, with no limit on their size or number, and never closes a socket
 * that does not authenticate: ping/pong is its only liveness check, and even a
 * rejected token leaves the document marked as authenticating, so every later
 * frame is queued again on a socket that stays open. One anonymous peer could
 * therefore make the relay buffer whatever it cared to send until the process
 * ran out of memory, taking every live room with it.
 *
 * `watch` puts a socket on the clock. It is terminated when it has not
 * authenticated within `deadlineMs`, or once what it has sent without
 * authenticating is charged more than `budgetBytes`. A client sends an Auth
 * frame, its state vector (~7 bytes for every client that ever edited the
 * document), its awareness and whatever it types while the token is minted and
 * checked: a few KB. A document-sized update is not part of a handshake; a
 * client that sends one early is closed, reconnects, and syncs it after
 * authenticating instead.
 *
 * What is read off the socket counts as it arrives, so a frame still being
 * received is charged too: `ws` holds a frame whole until its last byte, and
 * charging only complete frames let every socket hold one frame of the largest
 * legal size however small the budget. Each complete frame is also charged
 * `frameOverheadBytes`, because the queue keeps every frame as an object of its
 * own. Counting payload alone left a flood of tiny frames nearly free: 3-byte
 * frames, nine bytes each on the wire, held about 260 bytes of memory apiece.
 *
 * `authenticated` takes a socket off the clock. That is the moment the token
 * checks out, not the moment the document finishes loading, so a slow database
 * cannot cost a legitimate client its connection. The budget is per socket, not
 * per document; a socket bound to one document that sends a frame for another
 * name is terminated in server.mjs, since the library would queue it unbounded.
 */
export function createPreAuthGuard({
  deadlineMs,
  budgetBytes = PREAUTH_BUDGET.fallback,
  frameOverheadBytes = FRAME_OVERHEAD_BYTES,
  onExpire = () => {},
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  const limit = budgetBytes;
  const watching = new WeakMap();
  return {
    watch(ws, request) {
      watching.get(request)?.();
      const socket = request?.socket;
      let bytes = 0;
      let wireBytes = 0;
      let frames = 0;
      let timer = null;
      const charged = () => Math.max(bytes, wireBytes) + frames * frameOverheadBytes;
      const unwatch = () => {
        clearTimer(timer);
        ws.off('message', onMessage);
        ws.off('close', unwatch);
        socket?.off('data', onData);
        watching.delete(request);
      };
      const expire = (reason) => {
        unwatch();
        ws.terminate();
        onExpire({ reason, bytes: Math.max(bytes, wireBytes), frames, limit });
      };
      const onMessage = (data) => {
        bytes += data?.byteLength ?? 0;
        frames += 1;
        if (charged() > limit) expire('budget');
      };
      const onData = (chunk) => {
        wireBytes += chunk?.length ?? 0;
        if (charged() > limit) expire('budget');
      };
      timer = setTimer(() => expire('deadline'), deadlineMs);
      timer.unref?.();
      ws.on('message', onMessage);
      ws.on('close', unwatch);
      socket?.on('data', onData);
      watching.set(request, unwatch);
    },
    authenticated(request) {
      watching.get(request)?.();
    },
  };
}

