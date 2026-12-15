import type { SyncResult } from '@/lib/network/syncResult';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';

/**
 * The learner's own adds and removes to a server-held set that the server has
 * not acknowledged yet.
 *
 * A set store used to push its whole local value and the server replaced what
 * it had, so a tab that last pulled hours ago deleted everything saved on other
 * devices since. Pushing these operations instead leaves members this tab never
 * touched alone, and keeps "un-save" working because the removal is explicit.
 *
 * Operations stay queued until a push that carried them is acknowledged, so a
 * failed push simply resends them on the engine's retry. They are idempotent on
 * the server (adding a member twice, removing a missing one), which is what
 * makes resending — and the duplicate keepalive flush on unload — safe.
 *
 * With a `storageKey` the operations are PERSISTED, like pendingDeletes'
 * tombstones: memory-only operations died with the tab, so an un-save made
 * offline was merged back in by the next load's union and the item reappeared.
 * The key is resolved on every access so each profile scope keeps its own queue.
 */
export interface PendingSetDelta {
  add: (key: string) => void;
  /** Queue many adds with one storage read and write. */
  addAll: (keys: Iterable<string>) => void;
  remove: (key: string) => void;
  /** Record whatever differs between two snapshots of the set. */
  record: (before: Iterable<string>, after: Iterable<string>) => void;
  isRemoved: (key: string) => boolean;
  /** Every member with a queued remove, read once for a whole merge pass. */
  removedKeys: () => ReadonlySet<string>;
  /** True when this device has not queued an add or a remove. */
  isEmpty: () => boolean;
  /**
   * The operations to send for the value being pushed. An operation the value
   * no longer agrees with (a queued add whose member is gone) is held back: the
   * value is what the learner sees, and the server should converge on that.
   */
  take: (has: (key: string) => boolean) => SetDelta;
  /** Drop operations a push delivered, unless the learner reversed them since. */
  settle: (sent: SetDelta) => void;
  clear: () => void;
}

export interface SetDelta {
  add: string[];
  remove: string[];
}

export interface PendingSetDeltaOptions {
  /** Persist the queue under this (profile-scoped) key; omitted = memory only. */
  storageKey?: () => string;
}

type SetOp = 'add' | 'remove';

function isOpList(value: unknown): value is [string, SetOp][] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === 'string' &&
        (entry[1] === 'add' || entry[1] === 'remove'),
    )
  );
}

export function createPendingSetDelta(options: PendingSetDeltaOptions = {}): PendingSetDelta {
  const { storageKey } = options;
  const memory = new Map<string, SetOp>();
  // Read through storage on every access: the profile scope can change under
  // this module singleton, and another tab may have settled operations since.
  const load = (): Map<string, SetOp> =>
    storageKey ? new Map(readStorageJson(storageKey(), [], isOpList)) : memory;
  const save = (ops: Map<string, SetOp>): void => {
    if (!storageKey) return;
    const key = storageKey();
    if (ops.size) writeStorageJson(key, [...ops]);
    else removeStorageValue(key);
  };
  const mutate = (change: (ops: Map<string, SetOp>) => void): void => {
    const ops = load();
    change(ops);
    save(ops);
  };
  // Re-inserting moves the key to the end, so `take` lists operations in the
  // order the learner last made them.
  const set = (ops: Map<string, SetOp>, key: string, op: SetOp): void => {
    ops.delete(key);
    ops.set(key, op);
  };
  return {
    add: (key) => mutate((ops) => set(ops, key, 'add')),
    addAll: (keys) =>
      mutate((ops) => {
        for (const key of keys) set(ops, key, 'add');
      }),
    remove: (key) => mutate((ops) => set(ops, key, 'remove')),
    record: (before, after) => {
      const previous = new Set(before);
      const next = new Set(after);
      mutate((ops) => {
        for (const key of next) if (!previous.has(key)) set(ops, key, 'add');
        for (const key of previous) if (!next.has(key)) set(ops, key, 'remove');
      });
    },
    isRemoved: (key) => load().get(key) === 'remove',
    removedKeys: () => {
      const removed = new Set<string>();
      for (const [key, op] of load()) if (op === 'remove') removed.add(key);
      return removed;
    },
    isEmpty: () => load().size === 0,
    take: (has) => {
      const delta: SetDelta = { add: [], remove: [] };
      for (const [key, op] of load()) {
        if (op === 'add' && has(key)) delta.add.push(key);
        else if (op === 'remove' && !has(key)) delta.remove.push(key);
      }
      return delta;
    },
    settle: (sent) =>
      mutate((ops) => {
        for (const key of sent.add) if (ops.get(key) === 'add') ops.delete(key);
        for (const key of sent.remove) if (ops.get(key) === 'remove') ops.delete(key);
      }),
    clear: () => mutate((ops) => ops.clear()),
  };
}

/** Split a delta so no request names more than `maxKeys` members. */
export function splitSetDelta(delta: SetDelta, maxKeys: number): SetDelta[] {
  const batches: SetDelta[] = [];
  const total = delta.remove.length + delta.add.length;
  for (let start = 0; start < total; start += maxKeys) {
    const end = start + maxKeys;
    const removeEnd = delta.remove.length;
    batches.push({
      remove: delta.remove.slice(start, end),
      add: delta.add.slice(Math.max(0, start - removeEnd), Math.max(0, end - removeEnd)),
    });
  }
  return batches;
}

/**
 * Send a delta as one request per batch, in order, settling each batch as it
 * lands. Stops at the first failure and returns it, leaving the rest queued for
 * the retry; otherwise returns the last response, which is the server's whole
 * set after every batch.
 */
export async function pushSetDeltaBatches(
  batches: SetDelta[],
  pending: PendingSetDelta,
  send: (batch: SetDelta) => Promise<SyncResult>,
): Promise<SyncResult> {
  // An empty delta still goes out once: the response is how a store whose
  // value differs from the server only by order learns the server's set.
  const queue = batches.length ? batches : [{ add: [], remove: [] }];
  let last: SyncResult | null = null;
  for (const batch of queue) {
    last = await send(batch);
    if (!last.ok) return last;
    pending.settle(batch);
  }
  return last as SyncResult;
}
