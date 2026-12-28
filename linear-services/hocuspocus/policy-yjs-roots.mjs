/**
 * Denied-root write checks and adoptability analysis for Yjs updates.
 */
import * as Y from 'yjs';
import { hasUnsafeClientBlocksV1 } from './policy-yjs-frames.mjs';

/** The name of the root type a stored item lives in, or undefined. */
export function storedRootName(item, rootNames) {
  let type = item.parent;
  while (type?._item) type = type._item.parent;
  return type ? rootNames.get(type) : undefined;
}

export function rootNamesOf(doc) {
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
export function adoptable(doc, client, deny) {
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
