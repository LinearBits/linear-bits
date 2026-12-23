/**
 * Change-only writes into Yjs maps, shared by the canvas and panel sub-doc
 * bindings. Y.Map.set always creates a new item, so re-setting an unchanged
 * value still ships it to every peer and leaves a tombstone behind.
 */
import type * as Y from 'yjs';

function sameJson(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v) as unknown;
  return proto === Object.prototype || proto === null;
}

/**
 * JSON equality, compared key by key with shared references skipped. A node's
 * `data.subDoc` carries its panel's whole payload (hundreds of KB for a late
 * whiteboard), React Flow's `{...n, selected}` spreads keep that reference, and
 * Y.Map.get returns the very object this client set — so an unchanged payload
 * is never stringified. An undefined value still equals a missing key.
 */
function sameFields(
  current: Record<string, unknown>,
  next: Record<string, unknown>,
  depth: number,
): boolean {
  const keys = new Set([...Object.keys(current), ...Object.keys(next)]);
  for (const k of keys) {
    const a = current[k];
    const b = next[k];
    if (a === b) continue;
    if (depth > 0 && isPlainObject(a) && isPlainObject(b)) {
      if (!sameFields(a, b, depth - 1)) return false;
    } else if (!sameJson(a, b)) {
      return false;
    }
  }
  return true;
}

export function sameEntity<T>(current: T | undefined, next: T): boolean {
  if (current === next) return true;
  if (current === undefined) return false;
  if (isPlainObject(current) && isPlainObject(next)) return sameFields(current, next, 1);
  return sameJson(current, next);
}

/**
 * The entities this client last wrote into each map, as it wrote them. A local
 * list can lag the document (a peer's update lands before React re-renders),
 * so making the map equal to it deleted peers' new entities and reverted their
 * edits for everyone. Writes are deltas against this instead.
 *
 * Stored directly on each `Y.Map` under a non-enumerable symbol so it is
 * invisible to enumeration/serialization and shares the map's lifetime without
 * any module-level collection.
 */
const WRITTEN_ENTITIES_KEY = Symbol('yjs.writtenEntities');

type WithWrittenEntities = object & {
  [WRITTEN_ENTITIES_KEY]?: ReadonlyMap<string, unknown>;
};

const NOTHING_WRITTEN: ReadonlyMap<string, unknown> = new Map<string, unknown>([]);

export function writtenEntities<V>(map: Y.Map<V>): ReadonlyMap<string, unknown> {
  return (map as WithWrittenEntities)[WRITTEN_ENTITIES_KEY] ?? NOTHING_WRITTEN;
}

export function rememberWrittenEntities<V, T extends { id: string }>(
  map: Y.Map<V>,
  next: readonly T[],
): void {
  const snapshot = new Map<string, unknown>(next.map((entity) => [entity.id, entity]));
  Object.defineProperty(map, WRITTEN_ENTITIES_KEY, {
    value: snapshot,
    configurable: true,
    writable: true,
    enumerable: false,
  });
}

/** After a hard replace the map no longer holds what this client wrote. */
export function forgetWrittenEntities<V>(map: Y.Map<V>): void {
  delete (map as WithWrittenEntities)[WRITTEN_ENTITIES_KEY];
}

/**
 * Write what the local list changed since this client's last write: entities
 * it held then and has dropped are deleted, new or edited ones are set. An id
 * the map holds but the list does not — a peer's entity the list has not
 * caught up with — is left alone, as is an entity the list still holds
 * unchanged (a peer may have edited or deleted it meanwhile).
 */
export function syncEntities<T extends { id: string }>(map: Y.Map<T>, next: readonly T[]): void {
  const written = writtenEntities(map);
  const nextIds = new Set(next.map((entity) => entity.id));
  for (const id of written.keys()) {
    if (!nextIds.has(id) && map.has(id)) map.delete(id);
  }
  for (const entity of next) {
    const before = written.get(entity.id);
    if (before !== undefined && sameEntity(before, entity)) continue;
    if (!sameEntity(map.get(entity.id), entity)) map.set(entity.id, entity);
  }
  rememberWrittenEntities(map, next);
}
