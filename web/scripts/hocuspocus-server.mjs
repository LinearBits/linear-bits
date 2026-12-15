#!/usr/bin/env node
/**
 * Minimal self-hosted Hocuspocus server for Yjs canvas shadow mode.
 *
 *   npm run hocuspocus
 *   VITE_HOCUSPOCUS_URL=ws://localhost:1234 VITE_YJS_SHADOW=true npm run dev
 *
 * Set HOCUSPOCUS_AUTH_SECRET (same value as pad API) to require document tokens.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Server } from '@hocuspocus/server';
import * as Y from 'yjs';

const DEFAULT_PORT = 1234;
const MESSAGE_SYNC = 0;
const MESSAGE_SYNC_REPLY = 4;
const MESSAGE_BROADCAST_STATELESS = 6;
const SYNC_STEP_2 = 1;
const SYNC_UPDATE = 2;

export function parsePort(value) {
  const port = Number(value ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`[hocuspocus] invalid HOCUSPOCUS_PORT: ${value}`);
  }
  return port;
}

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

export function assertAllowedOrigin(
  originHeader,
  { allowAny = false, allowLoopback = false, allowedOrigins = [] } = {},
) {
  if (allowAny) return;
  const allowed = new Set(allowedOrigins.map(normalizeOrigin).filter(Boolean));
  const origin = normalizeOrigin(originHeader);
  if (allowLoopback && isLoopbackOrigin(origin)) return;
  if (allowed.size === 0) {
    if (origin === '') return;
    throw new Error(`origin not allowed: ${origin}`);
  }
  if (!allowed.has(origin)) {
    throw new Error(`origin not allowed: ${origin || '(missing)'}`);
  }
}

/**
 * Mirrors linear-services/hocuspocus/auth.mjs (the production relay) check for
 * check, so a token the dev relay accepts is one production accepts;
 * hocuspocus-server.test.mjs runs both over the same tokens. Returns `ro` and a
 * capped `deny`, as production's onAuthenticate derives them.
 */
export function verifyCollabToken(secret, token, documentName) {
  const trimmedSecret = String(secret ?? '').trim();
  const trimmedToken = String(token ?? '').trim();
  if (!trimmedSecret) throw new Error('secret unset');
  if (!trimmedToken || !String(documentName ?? '').trim()) {
    throw new Error('missing token or document');
  }
  const parts = trimmedToken.split('.');
  if (parts.length !== 2) throw new Error('malformed token');
  const [body, sig] = parts;
  const expected = createHmac('sha256', trimmedSecret).update(body).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error('bad signature');
  let claims;
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw new Error('malformed claims');
  }
  if (
    claims?.v !== 1 ||
    typeof claims.sub !== 'string' ||
    !claims.sub ||
    typeof claims.doc !== 'string' ||
    !claims.doc ||
    (claims.gth !== undefined && typeof claims.gth !== 'string') ||
    (claims.ro !== undefined && typeof claims.ro !== 'boolean') ||
    (claims.deny !== undefined &&
      (!Array.isArray(claims.deny) || !claims.deny.every((root) => typeof root === 'string')))
  ) {
    throw new Error('invalid claims');
  }
  const exp = Number(claims.exp);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) throw new Error('expired');
  // Exact, untrimmed: Hocuspocus opens the name as sent, so a token for `X` must not open ` X`.
  if (claims.doc !== String(documentName)) throw new Error('document mismatch');
  const deny = (claims.deny ?? []).filter(Boolean).slice(0, 32);
  return { ...claims, ro: claims.ro === true, deny };
}

function readVarUint(bytes, offset) {
  let value = 0;
  let multiplier = 1;
  for (let pos = offset; pos < bytes.length && multiplier <= 2 ** 49; pos += 1) {
    const byte = bytes[pos];
    value += (byte & 0x7f) * multiplier;
    if (byte < 0x80) return [value, pos + 1];
    multiplier *= 128;
  }
  return [undefined, bytes.length];
}

export function assertClientFrame(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return;
  const [type] = readVarUint(frame, afterLength + nameLength);
  if (type === MESSAGE_BROADCAST_STATELESS) {
    throw new Error('clients may not broadcast stateless messages');
  }
}

function extractDocumentUpdate(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return null;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_SYNC && type !== MESSAGE_SYNC_REPLY) return null;
  const [step, afterStep] = readVarUint(frame, afterType);
  if (step !== SYNC_STEP_2 && step !== SYNC_UPDATE) return null;
  const [length, start] = readVarUint(frame, afterStep);
  if (length === undefined || start + length > frame.length) return null;
  return frame.subarray(start, start + length);
}

export function updateTouchesDeniedRoots(doc, update, deniedRoots) {
  if (deniedRoots.size === 0) return false;
  let decoded;
  try {
    decoded = Y.decodeUpdate(update);
  } catch {
    return true;
  }
  const rootNames = new Map();
  for (const [name, type] of doc.share) rootNames.set(type, name);
  const own = new Map();
  for (const struct of decoded.structs) {
    if (!(struct instanceof Y.Item)) continue;
    const list = own.get(struct.id.client);
    if (list) list.push(struct);
    else own.set(struct.id.client, [struct]);
  }
  for (const list of own.values()) {
    if (list.length > 1) list.sort((a, b) => a.id.clock - b.id.clock);
  }
  const ownItem = (id) => {
    const list = own.get(id.client);
    if (!list || list.length === 0) return undefined;
    let lo = 0;
    let hi = list.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const item = list[mid];
      if (id.clock < item.id.clock) hi = mid - 1;
      else if (id.clock >= item.id.clock + item.length) lo = mid + 1;
      else return item;
    }
    return undefined;
  };
  const storedItem = (id) => {
    if (id.clock >= Y.getState(doc.store, id.client)) return undefined;
    const structs = doc.store.clients.get(id.client);
    const struct = structs?.[Y.findIndexSS(structs, id.clock)];
    return struct instanceof Y.Item ? struct : undefined;
  };
  const storedRoot = (item) => {
    let type = item.parent;
    while (type?._item) type = type._item.parent;
    return type ? rootNames.get(type) : undefined;
  };
  const memo = new Map();
  const decodedRoot = (start) => {
    if (memo.has(start)) return memo.get(start) ?? undefined;
    const trail = [];
    const seen = new Set();
    let cur = start;
    let resolved;
    while (cur) {
      if (memo.has(cur)) {
        resolved = memo.get(cur) ?? undefined;
        break;
      }
      if (typeof cur.parent === 'string') {
        resolved = cur.parent;
        break;
      }
      if (seen.has(cur)) {
        resolved = undefined;
        break;
      }
      seen.add(cur);
      trail.push(cur);
      const ref = cur.parent ?? cur.origin ?? cur.rightOrigin;
      if (!ref) {
        resolved = undefined;
        break;
      }
      const pending = ownItem(ref);
      if (pending && pending !== cur) {
        cur = pending;
        continue;
      }
      const stored = storedItem(ref);
      resolved = stored ? storedRoot(stored) : undefined;
      break;
    }
    for (const node of trail) memo.set(node, resolved ?? null);
    return resolved;
  };
  const denied = (name) => name === undefined || deniedRoots.has(name);
  for (const list of own.values()) {
    for (const item of list) {
      if (denied(decodedRoot(item))) return true;
    }
  }
  for (const [client, deletes] of decoded.ds.clients) {
    const state = Y.getState(doc.store, client);
    const structs = doc.store.clients.get(client);
    for (const { clock, len } of deletes) {
      if (!structs || clock >= state) continue;
      for (let i = Y.findIndexSS(structs, clock); i < structs.length; i += 1) {
        const struct = structs[i];
        if (struct.id.clock >= clock + len) break;
        if (struct instanceof Y.Item && !struct.deleted && denied(storedRoot(struct))) return true;
      }
    }
  }
  return false;
}

export function createSelfHostedServerOptions(env = process.env) {
  const port = parsePort(env.HOCUSPOCUS_PORT);
  const authSecret = String(env.HOCUSPOCUS_AUTH_SECRET ?? '').trim();
  const allowInsecure = env.HOCUSPOCUS_ALLOW_INSECURE === 'true';
  const bindAddress =
    String(env.HOCUSPOCUS_BIND ?? '').trim() || (authSecret ? '0.0.0.0' : '127.0.0.1');
  const allowedOrigins = String(env.HOCUSPOCUS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isProd =
    String(env.NODE_ENV ?? '').trim() === 'production' ||
    /^(production|prod)$/i.test(String(env.APP_ENV ?? env.ENVIRONMENT ?? '').trim());
  const isLoopbackBind =
    bindAddress === '127.0.0.1' || bindAddress === 'localhost' || bindAddress === '::1';

  return {
    port,
    address: bindAddress,
    authSecret,
    allowInsecure,
    async onConnect({ request }) {
      assertAllowedOrigin(request?.headers?.origin, {
        allowAny: !authSecret && allowInsecure && isLoopbackBind && allowedOrigins.length === 0,
        allowLoopback: !isProd,
        allowedOrigins,
      });
      return true;
    },
    async onAuthenticate({ token, documentName, connectionConfig }) {
      if (!authSecret) return { user: { id: 'dev', ro: false, deny: [] } };
      const claims = verifyCollabToken(authSecret, token, documentName);
      if (claims.ro && connectionConfig) {
        connectionConfig.readOnly = true;
      }
      return { user: { id: claims.sub, ro: claims.ro, deny: claims.deny } };
    },
    async beforeHandleMessage({ update, connection, document, context }) {
      assertClientFrame(update);
      const deny = context?.user?.deny;
      if (!connection.readOnly && deny?.length) {
        const docUpdate = extractDocumentUpdate(update);
        if (docUpdate && updateTouchesDeniedRoots(document, docUpdate, new Set(deny))) {
          connection.readOnly = true;
        }
      }
    },
  };
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  let options;
  try {
    options = createSelfHostedServerOptions(process.env);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  // Without a secret every peer can read and write every document, so refuse to
  // boot unless the operator opted in explicitly. A missing env var in a deployed
  // environment would otherwise silently open every collaborative canvas.
  if (!options.authSecret && !options.allowInsecure) {
    console.error(
      '[hocuspocus] HOCUSPOCUS_AUTH_SECRET is not set — every peer could read and write every document.',
    );
    console.error(
      '[hocuspocus] Set HOCUSPOCUS_AUTH_SECRET (same value as the pad API), or set HOCUSPOCUS_ALLOW_INSECURE=true for local-only development.',
    );
    process.exit(1);
  }

  const server = new Server(options);
  await server.listen();
  console.log(`[hocuspocus] listening on ws://${options.address}:${options.port}`);
  if (options.authSecret) console.log('[hocuspocus] document token auth enabled');
  else console.warn('[hocuspocus] INSECURE MODE — no token auth, bound to 127.0.0.1 only');
}
