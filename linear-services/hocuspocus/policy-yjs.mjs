/**
 * Yjs frame inspection, denied-root write checks, document size guards, and
 * per-connection/per-address token-bucket rate limiters.
 */
import * as Y from 'yjs';

import { clientAddress } from './policy-admission.mjs';

/** Hocuspocus `MessageType.BroadcastStateless`; the provider never sends it. */
const MESSAGE_BROADCAST_STATELESS = 6;

/** A lib0 varUint at `offset`: [value, next offset], or [undefined] when cut short or unsafe. */
function readVarUint(bytes, offset) {
  let value = 0;
  let multiplier = 1;
  for (let pos = offset; pos < bytes.length && multiplier <= 2 ** 49; pos += 1) {
    const byte = bytes[pos];
    value += (byte & 0x7f) * multiplier;
    if (value > Number.MAX_SAFE_INTEGER) return [undefined, bytes.length];
    if (byte < 0x80) return [value, pos + 1];
    multiplier *= 128;
  }
  return [undefined, bytes.length];
}

/**
 * The Hocuspocus message type of a client frame (document name, then type), or
 * undefined when the frame is too short to say.
 *
 * @param {Uint8Array} frame
 * @returns {number | undefined}
 */
export function messageTypeOf(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return undefined;
  return readVarUint(frame, afterLength + nameLength)[0];
}

// Decodes as lib0's readVarString does: a leading BOM is kept and invalid UTF-8
// throws. The default decoder dropped the BOM, so "﻿" + the bound name read
// as the bound name here and as another document to the library.
const frameNameDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Returns true if the frame's lib0 document-name bytes match `expectedBytes`
 * exactly without allocating a UTF-8 JS string on every WebSocket message.
 *
 * @param {Uint8Array} frame
 * @param {Uint8Array} expectedBytes
 * @returns {boolean}
 */
export function frameMatchesDocumentBytes(frame, expectedBytes) {
  const [nameLength, start] = readVarUint(frame, 0);
  if (nameLength === undefined || nameLength !== expectedBytes.length) return false;
  if (start + nameLength > frame.length) return false;
  for (let i = 0; i < nameLength; i += 1) {
    if (frame[start + i] !== expectedBytes[i]) return false;
  }
  return true;
}

/**
 * The document name a client frame is addressed to, or undefined when the
 * frame is too short to hold one or the name is not valid UTF-8.
 *
 * @param {Uint8Array} frame
 * @returns {string | undefined}
 */
export function documentNameOf(frame) {
  const [nameLength, start] = readVarUint(frame, 0);
  if (nameLength === undefined || start + nameLength > frame.length) return undefined;
  try {
    return frameNameDecoder.decode(frame.subarray(start, start + nameLength));
  } catch {
    return undefined;
  }
}

/**
 * Refuses a frame no client may send (run from beforeHandleMessage; throwing
 * closes the connection).
 *
 * BroadcastStateless is how the server fans a stateless message out to every
 * connection of a document, and Hocuspocus also accepts it FROM a client and
 * relays it verbatim to the whole room. Any participant — a read-only one
 * included — could therefore send everyone the relay's own
 * `persistence-recovered` signal and clear the "your edits are not being saved"
 * warning while stores were failing, or raise a false one. The provider has no
 * way to send it, so only a hand-built client ever does.
 *
 * @param {Uint8Array} frame
 */
export function assertClientMessage(frame) {
  if (messageTypeOf(frame) === MESSAGE_BROADCAST_STATELESS) {
    throw new Error('clients may not broadcast stateless messages');
  }
}

/** Hocuspocus `MessageType.Sync`, `Awareness` and `SyncReply`. */
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_SYNC_REPLY = 4;
/** y-protocols sync step 2 and update: the two that carry document content. */
const SYNC_STEP_2 = 1;
const SYNC_UPDATE = 2;

const awarenessJsonDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Scans a Yjs V1 update's client struct blocks to detect duplicate `client`
 * headers (including trailing `numberOfStructs === 0` blocks), empty blocks,
 * or non-monotonic/overlapping clocks within a block. Yjs's `decodeUpdate`
 * flattens duplicate blocks while `applyUpdate`'s `readClientsStructRefs`
 * overwrites earlier blocks via `clientRefs.set(client, ...)`, which would
 * otherwise let a restricted guest pass `writtenDeniedRoots` and plant a
 * `pendingDs` tombstone.
 */
export function hasUnsafeClientBlocksV1(update) {
  let pos = 0;
  const u8 = () => {
    if (pos >= update.length) throw new Error('eof');
    return update[pos++];
  };
  const skip = (n) => {
    if (!Number.isSafeInteger(n) || n < 0 || pos + n > update.length) throw new Error('eof');
    pos += n;
  };
  const rVarUint = () => {
    const [val, next] = readVarUint(update, pos);
    if (val === undefined) throw new Error('varuint');
    pos = next;
    return val;
  };
  const rVarInt = () => {
    let seen = 0;
    while (seen < 10) {
      const b = u8();
      seen += 1;
      if ((b & 0x80) === 0) return;
    }
    throw new Error('varint');
  };
  const rVarBytes = () => skip(rVarUint());
  const rID = () => {
    rVarUint(); // client
    rVarUint(); // clock
  };
  const skipAny = (depth = 0) => {
    if (depth > 128) throw new Error('depth');
    const tag = u8();
    switch (tag) {
      case 127:
      case 126:
      case 121:
      case 120:
        return;
      case 125:
        return rVarInt();
      case 124:
        return skip(4);
      case 123:
      case 122:
        return skip(8);
      case 119:
      case 116:
        return rVarBytes();
      case 118: {
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) {
          rVarBytes();
          skipAny(depth + 1);
        }
        return;
      }
      case 117: {
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) skipAny(depth + 1);
        return;
      }
      default:
        throw new Error('any-tag');
    }
  };
  const skipContent = (info) => {
    switch (info & 0x1f) {
      case 1: // Deleted
        rVarUint();
        return;
      case 2: { // JSON
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) rVarBytes();
        return;
      }
      case 3: // Binary
      case 4: // String
      case 5: // Embed (JSON string)
        rVarBytes();
        return;
      case 6: // Format (key + JSON string)
        rVarBytes();
        rVarBytes();
        return;
      case 7: { // Type
        const ref = rVarUint();
        if (ref === 3 || ref === 5) rVarBytes(); // YXmlElement / YXmlHook nodeName
        else if (ref > 6) throw new Error('type-ref');
        return;
      }
      case 8: { // Any
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) skipAny(0);
        return;
      }
      case 9: // Doc (guid + opts)
        rVarBytes();
        skipAny(0);
        return;
      default:
        throw new Error('content-tag');
    }
  };

  try {
    const numStateUpdates = rVarUint();
    const seenClients = new Set();
    for (let i = 0; i < numStateUpdates; i += 1) {
      const numStructs = rVarUint();
      const client = rVarUint();
      let clock = rVarUint();
      if (numStructs === 0 || seenClients.has(client)) return true;
      seenClients.add(client);
      for (let j = 0; j < numStructs; j += 1) {
        const info = u8();
        const kind = info & 0x1f;
        if (kind === 0) { // GC
          const len = rVarUint();
          if (len === 0) return true;
          clock += len;
        } else if (kind === 10) { // Skip
          const len = rVarUint();
          if (len === 0) return true;
          clock += len;
        } else {
          const cantCopyParentInfo = (info & 0xc0) === 0;
          if (info & 0x80) rID(); // origin
          if (info & 0x40) rID(); // rightOrigin
          if (cantCopyParentInfo) {
            const hasParentYKey = u8() === 1;
            if (hasParentYKey) rVarBytes();
            else rID();
          }
          if (cantCopyParentInfo && (info & 0x20)) rVarBytes(); // parentSub
          skipContent(info);
          clock += 1;
        }
        if (!Number.isSafeInteger(clock)) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Decodes `[clientID, clock, nonNullState]` entries from a client Awareness
 * frame, `'too-many'` when the frame declares more than `maxEntries` clients,
 * or `null` when malformed/truncated. Returns `undefined` when not awareness.
 */
function awarenessClientsOf(frame, maxEntries = 32) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return null;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_AWARENESS) return undefined;
  const [payloadLength, payloadStart] = readVarUint(frame, afterType);
  if (payloadLength === undefined || payloadStart + payloadLength > frame.length) return null;
  const payload = frame.subarray(payloadStart, payloadStart + payloadLength);
  const [count, afterCount] = readVarUint(payload, 0);
  if (count === undefined) return null;
  if (count > maxEntries) return 'too-many';
  let pos = afterCount;
  const clients = [];
  for (let i = 0; i < count; i += 1) {
    const [clientID, afterClient] = readVarUint(payload, pos);
    if (clientID === undefined) return null;
    const [clock, afterClock] = readVarUint(payload, afterClient);
    if (clock === undefined) return null;
    const [stateLen, stateStart] = readVarUint(payload, afterClock);
    if (stateLen === undefined || stateStart + stateLen > payload.length) return null;
    pos = stateStart + stateLen;
    let parsed;
    try {
      parsed = JSON.parse(awarenessJsonDecoder.decode(payload.subarray(stateStart, pos)));
    } catch {
      return null;
    }
    clients.push({ clientID, clock, nonNull: parsed !== null });
  }
  return clients;
}

/** An error whose `reason` Hocuspocus sends the client in the Close message. */
function refusal(reason) {
  return Object.assign(new Error(reason), { reason });
}

/**
 * Bytes of document content a client frame asks the relay to apply: the Yjs
 * update in a sync step 2 or update message, 0 for anything else.
 *
 * @param {Uint8Array} frame
 */
export function documentUpdateBytes(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return 0;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_SYNC && type !== MESSAGE_SYNC_REPLY) return 0;
  const [step, afterStep] = readVarUint(frame, afterType);
  if (step !== SYNC_STEP_2 && step !== SYNC_UPDATE) return 0;
  return readVarUint(frame, afterStep)[0] ?? 0;
}

/**
 * The Yjs update a client frame asks the relay to apply (a sync step 2 or an
 * update message), or null for any other frame.
 *
 * @param {Uint8Array} frame
 * @returns {Uint8Array | null}
 */
export function documentUpdateOf(frame) {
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

/**
 * Whether a client frame is a sync update: the sender's own new edit, as
 * opposed to a sync step 2, which replays its whole view of the document.
 *
 * @param {Uint8Array} frame
 */
export function isLiveUpdate(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return false;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_SYNC && type !== MESSAGE_SYNC_REPLY) return false;
  return readVarUint(frame, afterType)[0] === SYNC_UPDATE;
}

/** The name of the root type a stored item lives in, or undefined. */
function storedRootName(item, rootNames) {
  let type = item.parent;
  while (type?._item) type = type._item.parent;
  return type ? rootNames.get(type) : undefined;
}

function rootNamesOf(doc) {
  const rootNames = new Map();
  for (const [name, type] of doc.share) rootNames.set(type, name);
  return rootNames;
}

/**
 * Whether a Yjs update writes any of `roots` — inserts into one, or deletes
 * something in one — judged against `doc`, the document it would apply to.
 *
 * A guest the host has not let move panels gets a token that denies the
 * canvas graph's root types (internal/domains/collab/collab roomAccess). The relay used to
 * see only that a connection was writable, so a modified client rewrote nodes
 * and edges straight into the document. An update names the parent of each
 * new item only when it has no neighbour; otherwise the parent is its
 * neighbour's, which lives in this update or already in the document. An
 * item this cannot place counts as a write to a denied root: refusing an
 * honest update costs a resync, accepting a forged one costs the board.
 *
 * @param {Y.Doc} doc
 * @param {Uint8Array} update
 * @param {ReadonlySet<string>} roots
 */
/**
 * Returns the subset of `roots` written by `update` against `doc` (or `Set(['*'])`
 * when `update` cannot be decoded or contains an unplaceable item).
 *
 * @param {Y.Doc} doc
 * @param {Uint8Array} update
 * @param {ReadonlySet<string>} roots
 * @returns {Set<string>}
 */
export function writtenDeniedRoots(doc, update, roots, preDecoded = null) {
  const violated = new Set();
  if (roots.size === 0) return violated;
  if (hasUnsafeClientBlocksV1(update)) {
    violated.add('*');
    return violated;
  }
  let decoded = preDecoded;
  if (!decoded) {
    try {
      decoded = Y.decodeUpdate(update);
    } catch {
      violated.add('*');
      return violated;
    }
  }
  const rootNames = rootNamesOf(doc);
  // Yjs skips a struct whose clocks the document already holds and resolves
  // every reference below a client's stored state to the STORED item. Judging
  // such a struct, or resolving through it, let a decoy reusing a stored id
  // (parented to an allowed root) stand in for the node a forged overwrite
  // really lands next to.
  /** @type {Map<number, any[]>} */
  const own = new Map();
  /** Clock ranges this update inserts (Items and GCs), for the delete check below. */
  /** @type {Map<number, Array<[number, number]>>} */
  const inserted = new Map();
  for (const struct of decoded.structs) {
    if (!(struct instanceof Y.Item) && !(struct instanceof Y.GC)) continue;
    const { client, clock } = struct.id;
    if (clock + struct.length <= Y.getState(doc.store, client)) continue;
    const ranges = inserted.get(client);
    if (ranges) ranges.push([clock, clock + struct.length]);
    else inserted.set(client, [[clock, clock + struct.length]]);
    if (!(struct instanceof Y.Item)) continue;
    const list = own.get(client);
    if (list) list.push(struct);
    else own.set(client, [struct]);
  }
  for (const list of own.values()) {
    if (list.length > 1) list.sort((a, b) => a.id.clock - b.id.clock);
  }
  for (const ranges of inserted.values()) {
    if (ranges.length > 1) ranges.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < ranges.length; i += 1) {
      if (ranges[i][0] < ranges[i - 1][1]) {
        violated.add('*');
        return violated;
      }
    }
  }
  /** Whether this update's own structs insert every clock of [from, to). */
  const insertsAll = (client, from, to) => {
    let next = from;
    for (const [start, end] of inserted.get(client) ?? []) {
      if (start > next) break;
      if (end > next) next = end;
      if (next >= to) return true;
    }
    return next >= to;
  };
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
  const storedRoot = (item) => storedRootName(item, rootNames);
  /** @type {Map<any, string | null>} */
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
      if (ref.clock >= Y.getState(doc.store, ref.client)) {
        const pending = ownItem(ref);
        if (pending && pending !== cur) {
          cur = pending;
          continue;
        }
        resolved = undefined;
        break;
      }
      const stored = storedItem(ref);
      resolved = stored ? storedRoot(stored) : undefined;
      break;
    }
    for (const node of trail) memo.set(node, resolved ?? null);
    return resolved;
  };
  const recordIfDenied = (name) => {
    if (name === undefined) violated.add('*');
    else if (roots.has(name)) violated.add(name);
  };

  for (const list of own.values()) {
    for (const item of list) {
      recordIfDenied(decodedRoot(item));
    }
  }
  for (const [client, deletes] of decoded.ds.clients) {
    const state = Y.getState(doc.store, client);
    const structs = doc.store.clients.get(client);
    for (const { clock, len } of deletes) {
      // A delete past the stored state is only this update deleting what it
      // inserts. Anything else Yjs parks as a pending delete set, persists, and
      // applies to whatever later arrives at those clocks: a node the host
      // adds next would be deleted on arrival.
      if (clock + len > state && !insertsAll(client, Math.max(clock, state), clock + len)) {
        violated.add('*');
      }
      if (!structs || clock >= state) continue;
      for (let i = Y.findIndexSS(structs, clock); i < structs.length; i += 1) {
        const struct = structs[i];
        if (struct.id.clock >= clock + len) break;
        if (struct instanceof Y.Item && !struct.deleted) recordIfDenied(storedRoot(struct));
      }
    }
  }
  return violated;
}

export function updateWritesRoots(doc, update, roots) {
  return writtenDeniedRoots(doc, update, roots).size > 0;
}

export async function settledWrittenDeniedRoots(doc, update, roots, preDecoded = null) {
  const violated = writtenDeniedRoots(doc, update, roots, preDecoded);
  if (!violated.has('*')) return violated;
  // An earlier asynchronous message hook may still be applying the parent.
  await new Promise((resolve) => setImmediate(resolve));
  return writtenDeniedRoots(doc, update, roots, preDecoded);
}

/**
 * The client ids an update would insert structs under: those with a struct
 * past what `doc` holds for that client (Yjs skips the rest). Null when the
 * update cannot be decoded.
 *
 * @param {Y.Doc} doc
 * @param {Uint8Array} update
 * @param {ReturnType<typeof Y.decodeUpdate> | null} [preDecoded]
 * @returns {Set<number> | null}
 */
export function insertedClients(doc, update, preDecoded = null) {
  let decoded = preDecoded;
  if (!decoded) {
    try {
      decoded = Y.decodeUpdate(update);
    } catch {
      return null;
    }
  }
  const clients = new Set();
  for (const struct of decoded.structs) {
    if (!(struct instanceof Y.Item) && !(struct instanceof Y.GC)) continue;
    const { client, clock } = struct.id;
    if (clock + struct.length > Y.getState(doc.store, client)) clients.add(client);
  }
  return clients;
}

/**
 * Whether a user denied `deny` may adopt `client`, a client id nobody owns:
 * the document holds nothing under it, or every item it holds under it lies in
 * a root outside `deny`. Garbage-collected structs keep no parent and are not
 * counted; an item whose root cannot be named is.
 */
function adoptable(doc, client, deny) {
  const structs = doc.store.clients.get(client);
  if (!structs?.length) return true;
  const rootNames = rootNamesOf(doc);
  for (const struct of structs) {
    if (!(struct instanceof Y.Item)) continue;
    const root = storedRootName(struct, rootNames);
    if (root === undefined || deny.has(root)) return false;
  }
  return true;
}

/**
 * Which user each Yjs client id of a document belongs to, so a restricted
 * connection (one whose token denies root types) inserts structs only under
 * client ids of its own.
 *
 * Yjs takes a struct's id on trust. A guest sent structs under the host's
 * client id at or past the host's next clock, parented to a root the guest may
 * write; writtenDeniedRoots passed them, and the host's real item at that clock
 * then arrived as one the document already held and was dropped — an edit to
 * the canvas graph included.
 *
 * - Claiming: the user whose live update (isLiveUpdate) first inserts under an
 *   unowned client id owns it. Every writable connection claims, so a host's id
 *   is the host's from its first edit. A sync step 2 never claims: it replays
 *   the sender's whole view of the document, other clients' structs included,
 *   and says nothing about who wrote them. Ids are random, so nobody can know
 *   one before its writer's first edit reaches the relay.
 * - Enforcing, for restricted users only: every client id an update inserts
 *   under must be the user's own, or unowned and adoptable (new to the
 *   document, or with history only in roots the user may write). Anything else
 *   refuses the whole update. A sync step 2 in which an honest guest replays
 *   the host's structs the relay lost is refused too; holding the connection
 *   costs it a resync, and the step goes through once the host has restored
 *   them (or the guest reloads).
 * - Unloads and restarts: owners outlive a document's unload for `retainMs`,
 *   within `maxRetainedClients` ids, so a reconnect that reloads the document
 *   keeps them. A restart loses them. An honest guest keeps its client id
 *   across one, and its history lies in roots it may write, so it adopts its id
 *   again on its next edit; a host's id that has written the canvas graph cannot
 *   be adopted by a guest denied it.
 */
export function createClientOwnership({
  retainMs = 24 * 60 * 60 * 1000,
  maxRetainedClients = 100_000,
  maxClientsPerOwner = 32,
  maxAwarenessEntries = 32,
  maxRetainedPerDocument = 256,
  releaseIdleMs = 60_000,
  now = Date.now,
} = {}) {
  /**
   * Loaded documents: name → { owners: Map<clientID, owner>, byOwner: Map<owner, Map<clientID, lastSeen>> }.
   * Each owner's map is in least-recently-used order: a claim past
   * `maxClientsPerOwner` releases that owner's stalest id rather than refusing,
   * since every page load brings a fresh random id and a hard cap locked users
   * out of a document after enough reloads. Only an id unseen for
   * `releaseIdleMs` is released — an open tab renews its awareness every 15s —
   * so a tab still in use never loses its id to a guest who adopts it; with
   * none idle, the claim is refused as before. A released id is unowned, as
   * after a restart, and `adoptable` still keeps a guest off one with denied history.
   */
  /** @type {Map<string, { owners: Map<number, string>, byOwner: Map<string, Map<number, number>> }>} */
  const live = new Map();
  /** Unloaded documents, oldest unload first. */
  /** @type {Map<string, { owners: Map<number, string>, at: number }>} */
  const retained = new Map();
  /** Bounded awareness-only clientIDs tracked for read-only spectators (never ownership claims). */
  /** @type {Map<string, Map<string, Map<number, number>>>} */
  const readOnlyAwareness = new Map();
  let retainedClients = 0;

  const buildByOwner = (owners) => {
    const byOwner = new Map();
    for (const [client, owner] of owners) {
      let clients = byOwner.get(owner);
      if (!clients) byOwner.set(owner, (clients = new Map()));
      // Reloaded from an unload: no connection was holding it.
      clients.set(client, 0);
    }
    return byOwner;
  };
  const prune = () => {
    const t = now();
    for (const [name, entry] of retained) {
      if (t - entry.at < retainMs && retainedClients <= maxRetainedClients) break;
      retained.delete(name);
      retainedClients -= entry.owners.size;
    }
  };
  /** A document's state, back among the loaded ones; undefined when it has none. */
  const docStateOf = (name) => {
    const existing = live.get(name);
    if (existing) return existing;
    const entry = retained.get(name);
    if (!entry) return undefined;
    retained.delete(name);
    retainedClients -= entry.owners.size;
    const state = { owners: entry.owners, byOwner: buildByOwner(entry.owners) };
    live.set(name, state);
    return state;
  };
  const ensureDocState = (name) => {
    const existing = docStateOf(name);
    if (existing) return existing;
    const state = { owners: new Map(), byOwner: new Map() };
    live.set(name, state);
    return state;
  };
  const claimForOwner = (state, client, owner) => {
    state.owners.set(client, owner);
    let clients = state.byOwner.get(owner);
    if (!clients) state.byOwner.set(owner, (clients = new Map()));
    clients.set(client, now());
    for (const stale of clients.keys()) {
      if (clients.size <= maxClientsPerOwner) break;
      clients.delete(stale);
      state.owners.delete(stale);
    }
  };
  const touch = (state, client, owner) => {
    const clients = state?.byOwner.get(owner);
    if (!clients?.delete(client)) return;
    clients.set(client, now());
  };
  /** How many new ids `owner` may claim: free slots plus its ids idle long enough to release. */
  const room = (state, owner) => {
    const clients = state?.byOwner.get(owner);
    if (!clients) return maxClientsPerOwner;
    let free = maxClientsPerOwner - clients.size;
    const t = now();
    for (const seen of clients.values()) {
      if (t - seen < releaseIdleMs) break;
      free += 1;
    }
    return free;
  };
  const trimForRetention = (state) => {
    const cap = Math.min(maxRetainedPerDocument, maxRetainedClients);
    if (cap <= 0) return new Map();
    if (state.owners.size <= cap) return state.owners;
    // Keep the most recently active client IDs rather than oldest insertion order.
    const ranked = [];
    for (const [client, owner] of state.owners) {
      const seen = state.byOwner.get(owner)?.get(client) ?? 0;
      ranked.push([client, owner, seen]);
    }
    ranked.sort((a, b) => b[2] - a[2]);
    const trimmed = new Map();
    for (let i = 0; i < cap && i < ranked.length; i += 1) {
      trimmed.set(ranked[i][0], ranked[i][1]);
    }
    return trimmed;
  };

  return {
    /**
     * Judges an update a writable connection sent, before it is applied, and
     * records the client ids it claims. Returns the scope violation to hold the
     * connection for (holdConnectionForScope): `'*'` when a restricted user
     * inserts under a client id it may not write, nothing otherwise.
     *
     * @param {Y.Doc & { name: string }} document
     * @param {Uint8Array} update
     * @param {{ owner?: string, deny: ReadonlySet<string>, claim: boolean }} writer
     *   `claim`: the update is a live one (isLiveUpdate).
     * @returns {Set<string>}
     */
    admit(document, update, { owner, deny, claim, decoded = null }) {
      const violated = new Set();
      const restricted = deny.size > 0;
      const claiming = claim && Boolean(owner);
      if (!restricted && !claiming) return violated;
      prune();
      const clients = insertedClients(document, update, decoded);
      if (clients === null) {
        if (restricted) violated.add('*');
        return violated;
      }
      let state = docStateOf(document.name);
      const owners = state?.owners;
      const claims = [];
      for (const client of clients) {
        const current = owners?.get(client);
        if (current !== undefined && current === owner) {
          touch(state, client, owner);
          continue;
        }
        if (restricted && (current !== undefined || !adoptable(document, client, deny))) {
          violated.add('*');
          return violated;
        }
        if (current === undefined && claiming) claims.push(client);
      }
      if (claims.length === 0) return violated;
      const allowed = room(state, owner);
      if (claims.length > allowed) {
        if (restricted) {
          violated.add('*');
          return violated;
        }
        claims.length = allowed;
        if (allowed === 0) return violated;
      }
      if (!state) state = ensureDocState(document.name);
      for (const client of claims) claimForOwner(state, client, owner);
      return violated;
    },
    /**
     * Binds unowned non-null Awareness clientIDs to `owner` before any Yjs edit
     * lands, blocks peers (including read-only spectators) from spoofing
     * another owner's clientID or poisoning clocks, and caps clientIDs claimed
     * per owner so `document.awareness.meta` cannot grow unboundedly.
     */
    recordAwareness(document, frame, { owner, deny = new Set(), readOnly = false } = {}) {
      const clients = awarenessClientsOf(frame, maxAwarenessEntries);
      if (clients === undefined) return;
      if (clients === 'too-many') throw refusal('awareness-too-many-clients');
      const restricted = Boolean(readOnly || deny.size > 0);
      if (clients === null) {
        if (restricted || owner) throw refusal('invalid-awareness');
        return;
      }
      const MAX_AWARENESS_CLOCK = 1_000_000_000;
      prune();
      let state = docStateOf(document.name);
      const owners = state?.owners;
      const claims = new Set();
      for (const { clientID, clock, nonNull } of clients) {
        if (clock > MAX_AWARENESS_CLOCK) {
          throw refusal('invalid-awareness-clock');
        }
        const current = owners?.get(clientID);
        if (current !== undefined && current !== owner) {
          if (restricted || owner) throw refusal('awareness-client-mismatch');
          continue;
        }
        if (current !== undefined) {
          touch(state, clientID, owner);
          continue;
        }
        // Read-only peers may only emit non-null presence under bounded
        // per-owner clientIDs (tracked separately so ownerOf stays undefined)
        // and may not emit null tombstones for unowned IDs.
        if (readOnly) {
          let byOwner = readOnlyAwareness.get(document.name);
          let seen = owner ? byOwner?.get(owner) : undefined;
          if (!nonNull) {
            if (!seen?.has(clientID)) throw refusal('awareness-client-mismatch');
            seen.delete(clientID);
            if (seen.size === 0) byOwner.delete(owner);
            continue;
          }
          if (owner) {
            if (!byOwner) readOnlyAwareness.set(document.name, (byOwner = new Map()));
            if (!seen) byOwner.set(owner, (seen = new Map()));
            if (seen.has(clientID)) {
              seen.delete(clientID);
              seen.set(clientID, now());
            } else {
              const t = now();
              for (const [id, last] of seen) {
                if (seen.size < maxClientsPerOwner || t - last < releaseIdleMs) break;
                seen.delete(id);
              }
              if (seen.size >= maxClientsPerOwner) throw refusal('awareness-client-limit');
              seen.set(clientID, t);
            }
          }
          continue;
        }
        if (nonNull && owner) {
          if (deny.size > 0 && !adoptable(document, clientID, deny)) {
            throw refusal('awareness-client-mismatch');
          }
          claims.add(clientID);
        }
      }
      if (claims.size === 0) return;
      if (claims.size > room(state, owner)) throw refusal('awareness-client-limit');
      if (!state) state = ensureDocState(document.name);
      for (const clientID of claims) claimForOwner(state, clientID, owner);
    },
    /** The document was unloaded: keep a bounded slice of its owners for a reload. */
    unloaded(name) {
      const state = docStateOf(name);
      live.delete(name);
      readOnlyAwareness.delete(name);
      if (state?.owners.size) {
        const kept = trimForRetention(state);
        if (kept.size) {
          retained.set(name, { owners: kept, at: now() });
          retainedClients += kept.size;
        }
      }
      prune();
    },
    /** The user owning `client` in document `name`, if any (for tests). */
    ownerOf(name, client) {
      return (live.get(name)?.owners ?? retained.get(name)?.owners)?.get(client);
    },
  };
}

/**
 * Refuses an update that would take a document past `maxDocumentBytes` before
 * it is applied (run from beforeHandleMessage; throwing closes the sender's
 * connection and nothing reaches the room).
 *
 * The ceiling used to be enforced only when the debounced store ran, after the
 * update had merged and gone out to every peer: one writer pasting a large
 * payload left a document that could never be stored again, so every later
 * edit by anyone in the room was lost.
 *
 * Encoding a whole document per keystroke is too costly, so each document
 * carries an estimate: its encoded size when last measured (or stored) plus the
 * length of every update admitted since, which is about what each one adds.
 * The document is measured again whenever that estimate would cross the
 * ceiling, so a refusal is always decided on the real size.
 */
export function createDocumentSizeGuard({ maxDocumentBytes, measure }) {
  /** @type {Map<string, number>} */
  const estimates = new Map();
  return {
    /** @param {{ name: string }} document @param {Uint8Array} frame */
    admit(document, frame) {
      const bytes = documentUpdateBytes(frame);
      if (bytes === 0) return;
      if (bytes > maxDocumentBytes) throw refusal('document-too-large');
      let estimate = estimates.get(document.name);
      if (estimate === undefined || estimate + bytes > maxDocumentBytes) {
        estimate = measure(document);
      }
      if (estimate + bytes > maxDocumentBytes) {
        estimates.set(document.name, estimate);
        throw refusal('document-too-large');
      }
      estimates.set(document.name, estimate + bytes);
    },
    /** The encoded size a store just produced, which replaces the estimate. */
    measured(documentName, bytes) {
      estimates.set(documentName, bytes);
    },
    forget(documentName) {
      estimates.delete(documentName);
    },
  };
}

function createTokenBucket(capacity, perSecond, now) {
  let tokens = capacity;
  let at = now();
  return (cost) => {
    const t = now();
    // A wall clock stepped backwards must not drain the bucket into debt.
    tokens = Math.min(capacity, tokens + (Math.max(0, t - at) / 1000) * perSecond);
    at = t;
    if (cost > tokens) return false;
    tokens -= cost;
    return true;
  };
}

/**
 * Per-socket token buckets on what an authenticated peer sends (run from
 * beforeHandleMessage; throwing closes the sender's connection).
 *
 * Every update and awareness frame is re-broadcast to each peer of the
 * document, so one peer looping large frames — a read-only spectator's
 * awareness included, which the library applies whatever the connection's
 * access — used to cost the relay its CPU and egress and froze every browser
 * in the room. Bytes refill at `bytesPerSecond` up to `burstBytes` (sized so one
 * frame of the largest legal size always fits), frames at `framesPerSecond` up
 * to `burstFrames`, and awareness has a small budget of its own, which also
 * caps a single awareness frame at `awarenessBurstBytes`.
 *
 * Keyed by the socket's upgrade request, so a peer that is closed and
 * authenticates again on the same socket does not start from a full bucket.
 */
export function createMessageRateLimit({
  bytesPerSecond,
  burstBytes,
  framesPerSecond,
  burstFrames,
  awarenessBytesPerSecond,
  awarenessBurstBytes,
  now = Date.now,
}) {
  const buckets = new WeakMap();
  return {
    /** @param {object} key @param {Uint8Array} frame */
    charge(key, frame) {
      let entry = buckets.get(key);
      if (!entry) {
        entry = {
          frames: createTokenBucket(burstFrames, framesPerSecond, now),
          bytes: createTokenBucket(burstBytes, bytesPerSecond, now),
          awareness: createTokenBucket(awarenessBurstBytes, awarenessBytesPerSecond, now),
        };
        buckets.set(key, entry);
      }
      const size = frame.byteLength;
      if (!entry.frames(1) || !entry.bytes(size)) throw refusal('rate-limited');
      if (messageTypeOf(frame) === MESSAGE_AWARENESS && !entry.awareness(size)) {
        throw refusal('awareness-rate-limited');
      }
    },
  };
}

/**
 * Paces authentication per socket and per client address (run first thing in
 * onAuthenticate; throwing refuses the attempt).
 *
 * Every accepted token costs a live authorization call to the pad API, and a
 * socket that has authenticated can close its document (a Close message) and
 * authenticate it again at once, as often as it likes: the pre-auth clock and
 * slots only bound sockets that have not authenticated yet. One valid token
 * driven in that loop spent the API's authz budget for the relay's address
 * (one bucket for every room), every re-check then came back unanswered, and
 * after AUTHZ_UNKNOWN_DENY_AFTER sweeps the relay closed every live connection
 * it held. An honest client authenticates a document about once per socket it
 * opens; an address gets a classroom's worth at once.
 */
export function createAuthRateLimit({
  socketBurst = 4,
  socketPerSecond = 0.2,
  addressBurst = 64,
  addressPerSecond = 10,
  maxAddresses = 10_000,
  addressOf = clientAddress,
  now = Date.now,
}) {
  const sockets = new WeakMap();
  /** @type {Map<string, { take: (cost: number) => boolean, at: number }>} */
  const addresses = new Map();
  const UNKNOWN_ADDRESS_KEY = '__unknown__';
  const refillMs = (addressBurst / addressPerSecond) * 1000;
  const prune = () => {
    const t = now();
    for (const [address, entry] of addresses) {
      if (t - entry.at >= refillMs) addresses.delete(address);
    }
    for (const address of addresses.keys()) {
      if (addresses.size < maxAddresses) break;
      addresses.delete(address);
    }
  };
  return {
    /** @param {object | undefined} request the socket's upgrade request */
    charge(request) {
      if (request) {
        let take = sockets.get(request);
        if (!take) {
          take = createTokenBucket(socketBurst, socketPerSecond, now);
          sockets.set(request, take);
        }
        if (!take(1)) throw refusal('rate-limited');
      }
      const rawAddress = addressOf(request);
      const address = rawAddress || UNKNOWN_ADDRESS_KEY;
      let entry = addresses.get(address);
      if (!entry) {
        if (addresses.size >= maxAddresses) prune();
        const burst = rawAddress ? addressBurst : addressBurst * 4;
        const rate = rawAddress ? addressPerSecond : addressPerSecond * 4;
        entry = { take: createTokenBucket(burst, rate, now), at: 0 };
      } else {
        // Refresh insertion order for true LRU eviction.
        addresses.delete(address);
      }
      entry.at = now();
      addresses.set(address, entry);
      if (!entry.take(1)) throw refusal('rate-limited');
    },
    get addressCount() {
      return addresses.size;
    },
  };
}

/**
 * Removes expired entries from Yjs Awareness's `meta` map (Yjs deletes stale
 * clients from `states` after 30s, never from `meta`), preventing unbounded
 * memory growth on long-lived rooms.
 */
export function pruneAwarenessMeta(document, { maxEntries = 256, maxIdleMs = 5 * 60_000, now = Date.now } = {}) {
  const awareness = document?.awareness;
  if (!awareness?.meta || !awareness?.states || awareness.meta.size <= maxEntries) return 0;
  const cutoff = now() - maxIdleMs;
  let removed = 0;
  for (const [clientID, meta] of awareness.meta) {
    if (awareness.states.has(clientID)) continue;
    if ((meta?.lastUpdated ?? 0) < cutoff) {
      awareness.meta.delete(clientID);
      removed += 1;
    }
  }
  return removed;
}
