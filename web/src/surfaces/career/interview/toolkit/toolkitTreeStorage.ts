import { isRecord } from '@/lib/utils/isRecord';
import { safeLocal } from '@/lib/persistence/safeStorage';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { ownedStorageKey } from '../board/boardLocalOwner';
import { LOCAL_SELF_ID } from './shared';

export type ToolRole = 'host' | 'player' | 'spectator';

export interface ToolContext {
  fromId: string;
  fromName: string;
  role: ToolRole;
  now: number;
  /** The room server's clock minus this device's; null or missing when unknown. */
  serverOffset?: number | null;
}

export interface ToolDef<S, A> {
  /** Key under `RoomState.tk` and the relay frame discriminator. */
  slot: string;
  initial: () => S;
  isState: (value: unknown) => value is S;
  isAction: (value: unknown) => value is A;
  reduce: (state: S, action: A, ctx: ToolContext) => S;
  /** Normalise a snapshot carried out of a room (drop live clocks, peer-keyed votes…). */
  adopt?: (state: S) => S;
  /** Host-side clock: return a changed state to commit it, null to leave it. Runs when `due` says. */
  tick?: (state: S, now: number) => S | null;
  /** The first time `tick` will change this state, or null while nothing is pending. */
  due?: (state: S) => number | null;
  /**
   * A guest's reading of the host's state on its own clock (`serverOffset` =
   * server − this device): host-clock instants mean another moment on a device
   * whose clock disagrees.
   */
  localize?: (state: S, serverOffset: number | null) => S;
  /**
   * What the room sees of the host's state. Everything a guest must not read
   * yet (an unrevealed score, a blind card, who cast an anonymous vote) is
   * dropped here, because the published tree reaches every member verbatim.
   */
  publish?: (state: S) => S;
  /**
   * A host taking over state it did not write (a guest promoted when the host
   * left, or a host whose own copy no longer matches the room) holds only the
   * `publish` projection. Mark what that projection withheld as unknown, so
   * blanks are not taken for real scores or votes.
   */
  reclaim?: (published: S, now: number) => S;
}

export type AnyToolDef = ToolDef<any, any>;

export interface ToolkitPeer {
  id: string;
  name: string;
  role: ToolRole;
  isSelf: boolean;
}

export interface ToolkitRoomFacts {
  /** No live room — everything runs locally. */
  solo: boolean;
  /** Seated in a live room (socket may be reconnecting). */
  live: boolean;
  isHost: boolean;
  role: ToolRole;
  selfId: string;
  selfName: string;
  peers: ToolkitPeer[];
  roomCode: string | null;
}

export interface ToolkitStoreValue {
  states: Record<string, unknown>;
  dispatch: (slot: string, action: unknown) => void;
  room: ToolkitRoomFacts;
}

export interface ToolkitSlots {
  get: (slot: string) => unknown;
  subscribe: (listener: () => void) => () => void;
  dispatch: (slot: string, action: unknown) => void;
}

export interface ToolHandle<S, A> {
  state: S;
  dispatch: (action: A) => void;
  room: ToolkitRoomFacts;
}

export const NO_TOOLKIT_SLOTS: ToolkitSlots = {
  get: () => undefined,
  subscribe: () => () => undefined,
  dispatch: () => undefined,
};

export const TOOLKIT_STATE_KEY = 'tk';
const STORAGE_KEY = 'linear-pad:session-toolkit';

export function extractTree(shared: unknown): Record<string, unknown> | null {
  if (!isRecord(shared)) return null;
  const tree = shared[TOOLKIT_STATE_KEY];
  return isRecord(tree) ? tree : null;
}

/**
 * A board variant that keeps its own solo state for some tools. The study
 * canvas switches an untouched timer to the study template; with one shared
 * tree, that also changed the timer a plain interview board showed later.
 * Every other tool stays one session across boards.
 */
export interface ToolkitLocalScope {
  /** Names this variant's own storage key. */
  id: string;
  /** The slots this variant keeps to itself. */
  slots: readonly string[];
}

function storageKey(scope: ToolkitLocalScope | null): string {
  return ownedStorageKey(scope ? scopedStorageKey(scope) : STORAGE_KEY);
}

function readJsonTree(key: string): Record<string, unknown> {
  const raw = safeLocal.getItem(key);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Stores holding a debounced write. A board that remounts (a new canvas) reads
 * storage while rendering, before the old store's unmount flush, so a read
 * flushes every pending write first.
 */
const PENDING_FLUSHES_TOKEN = createRuntimeToken<Set<() => void>>('career/toolkit-pending-flushes');

export function pendingFlushesOf(runtime: AppRuntime): Set<() => void> {
  return runtime.get(PENDING_FLUSHES_TOKEN, () => new Set());
}

function scopedStorageKey(scope: ToolkitLocalScope): string {
  return `${STORAGE_KEY}:${scope.id}`;
}

export function readStored(
  defs: Map<string, AnyToolDef>,
  scope: ToolkitLocalScope | null = null,
  /** Filled with each valid slot as stored, before `adopt` (see `mergeTree`). */
  live?: Record<string, unknown>,
  runtime: AppRuntime = currentAppRuntime(),
): Record<string, unknown> {
  if (runtime) {
    for (const flush of [...pendingFlushesOf(runtime)]) flush();
  }
  const tree = readJsonTree(storageKey(null));
  const own = scope ? readJsonTree(storageKey(scope)) : {};
  const out: Record<string, unknown> = {};
  for (const def of defs.values()) {
    const ownValue = scope?.slots.includes(def.slot) ? own[def.slot] : undefined;
    // A variant's first visit starts from the shared value, so a timer that was
    // already running before the split is not lost.
    const candidate = def.isState(ownValue) ? ownValue : tree[def.slot];
    if (live && def.isState(candidate)) live[def.slot] = candidate;
    out[def.slot] = def.isState(candidate)
      ? def.adopt
        ? def.adopt(candidate)
        : candidate
      : def.initial();
  }
  return out;
}

/** How long a burst of commits waits before the tree is written to storage. */
export const PERSIST_MS = 300;

export function writeStored(
  tree: Record<string, unknown>,
  scope: ToolkitLocalScope | null = null,
  slot?: string,
): void {
  if (!scope) {
    safeLocal.setItem(storageKey(null), JSON.stringify(tree));
    return;
  }
  const scopedCommit = slot !== undefined && scope.slots.includes(slot);
  if (slot === undefined || scopedCommit) {
    const own: Record<string, unknown> = {};
    for (const key of scope.slots) if (key in tree) own[key] = tree[key];
    safeLocal.setItem(storageKey(scope), JSON.stringify(own));
  }
  if (scopedCommit) return;
  const stored = readJsonTree(storageKey(null));
  const shared: Record<string, unknown> = { ...tree };
  for (const key of scope.slots) {
    if (key in stored) shared[key] = stored[key];
    else delete shared[key];
  }
  safeLocal.setItem(storageKey(null), JSON.stringify(shared));
}

/** The room's view of a tree: every slot through its tool's `publish` projection. */
export function publishedTree(
  tree: Record<string, unknown>,
  defs: Map<string, AnyToolDef>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...tree };
  for (const def of defs.values()) {
    const value = tree[def.slot];
    if (def.publish && def.isState(value)) out[def.slot] = def.publish(value);
  }
  return out;
}

function sameJson(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Overlay valid slots from a room tree onto the local one. A host taking the
 * room back (a reload) keeps its own full slot when the room only holds that
 * slot's published projection, so the hidden half is not lost.
 */
export function mergeTree(
  local: Record<string, unknown>,
  remote: Record<string, unknown>,
  defs: Map<string, AnyToolDef>,
  asHost = false,
  /** The host's slots as stored before a reload adopted them for solo use. */
  held: Record<string, unknown> | null = null,
  /** How a host takes a slot it did not write (see `adoptAsHost`). */
  adopt: ((def: AnyToolDef, value: unknown) => unknown) | null = null,
): Record<string, unknown> {
  let changed = false;
  const out = { ...local };
  for (const def of defs.values()) {
    const candidate = remote[def.slot];
    const mine = out[def.slot];
    // Unchanged slots skip the validators, which walk every item.
    if (candidate === mine) continue;
    if (asHost && def.publish && def.isState(mine) && sameJson(def.publish(mine), candidate))
      continue;
    // A reload reads the live tree back through `adopt` (calibration drops its
    // scores, polls and pulse their peer-keyed votes), so `mine` no longer
    // projects to what the room holds and the room's projection used to win:
    // every hidden score came back as 0. The slot as stored still does.
    const stored = held?.[def.slot];
    if (asHost && def.publish && def.isState(stored) && sameJson(def.publish(stored), candidate)) {
      out[def.slot] = stored;
      changed = true;
      continue;
    }
    if (def.isState(candidate)) {
      out[def.slot] = asHost && adopt ? adopt(def, candidate) : candidate;
      changed = true;
    }
  }
  return changed ? out : local;
}

/**
 * A slot a host holds without having written it: the room's copy, moved onto
 * this device's clock (it was on the last host's) and with what the
 * projection withheld marked unknown.
 */
export function adoptAsHost(
  def: AnyToolDef,
  value: unknown,
  serverOffset: number | null,
  now: number,
): unknown {
  if (!def.isState(value)) return value;
  const local = def.localize ? def.localize(value, serverOffset) : value;
  return def.reclaim ? def.reclaim(local, now) : local;
}

export function adoptTree(
  tree: Record<string, unknown>,
  defs: Map<string, AnyToolDef>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const def of defs.values()) {
    const value = tree[def.slot];
    const valid = def.isState(value) ? value : def.initial();
    out[def.slot] = def.adopt ? def.adopt(valid) : valid;
  }
  return out;
}

/**
 * Re-key one peer id throughout a tree: object keys (`votes[peerId]`,
 * `checkins[peerId]`…) and string values (`authorId`, `current.id`…). Objects
 * authored by that peer pick up the new display name so a solo "You" becomes
 * the host's real name once the room exists, and vice versa.
 */
export function rekeyPeer(value: unknown, from: string, to: string, name: string): unknown {
  if (from === to) return value;
  if (Array.isArray(value)) return value.map((item) => rekeyPeer(item, from, to, name));
  if (!isRecord(value)) return value === from ? to : value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const nextKey = key === from ? to : key;
    let next = rekeyPeer(item, from, to, name);
    if (key === from && typeof item === 'string' && item.length > 0) next = name;
    if (key === from && isRecord(next) && typeof next.name === 'string' && next.name.length > 0)
      next = { ...next, name };
    out[nextKey] = next;
  }
  if (out.authorId === to && typeof out.authorName === 'string' && out.authorName.length > 0)
    out.authorName = name;
  if (out.byId === to && typeof out.byName === 'string' && out.byName.length > 0) out.byName = name;
  if (out.id === to && typeof out.name === 'string' && out.name.length > 0) out.name = name;
  return out;
}

export function rekeyTree(
  tree: Record<string, unknown>,
  from: string,
  to: string,
  name: string,
): Record<string, unknown> {
  return rekeyPeer(tree, from, to, name) as Record<string, unknown>;
}

export interface RoomPeerLike {
  id: string;
  name: string;
  role?: string;
}

export function buildConnToStableMap(
  self: RoomPeerLike | null,
  players: readonly RoomPeerLike[],
  spectators: readonly RoomPeerLike[],
): Map<string, string> {
  const map = new Map<string, string>();
  if (self) map.set(self.id, peerAuthorId(self));
  for (const peer of players) map.set(peer.id, peerAuthorId(peer));
  for (const peer of spectators) map.set(peer.id, peerAuthorId(peer));
  return map;
}

export function buildToolkitPeers(
  solo: boolean,
  localName: string,
  self: RoomPeerLike | null,
  players: readonly RoomPeerLike[],
  spectators: readonly RoomPeerLike[],
  liveSelfId: string,
): ToolkitPeer[] {
  if (solo) {
    return [{ id: LOCAL_SELF_ID, name: localName || 'You', role: 'host', isSelf: true }];
  }
  const byId = new Map<string, ToolkitPeer>();
  for (const peer of players) {
    const id = peerAuthorId(peer);
    if (byId.has(id) && self && peer.id !== self.id) continue;
    byId.set(id, {
      id,
      name: peer.name,
      role: peer.role === 'host' ? 'host' : 'player',
      isSelf: id === liveSelfId,
    });
  }
  for (const peer of spectators) {
    const id = peerAuthorId(peer);
    if (byId.has(id) && self && peer.id !== self.id) continue;
    byId.set(id, {
      id,
      name: peer.name,
      role: 'spectator',
      isSelf: id === liveSelfId,
    });
  }
  return [...byId.values()];
}

export function buildGuestMirrorTree(
  prev: { tree: Record<string, unknown>; json: Map<string, string> } | null,
  sharedTree: Record<string, unknown> | null,
  defs: Map<string, AnyToolDef>,
  offset: number | null,
): { tree: Record<string, unknown>; json: Map<string, string> } {
  const json = new Map<string, string>();
  const out: Record<string, unknown> = {};
  let changed = !prev;
  for (const def of defs.values()) {
    const candidate = sharedTree?.[def.slot];
    const next = def.isState(candidate) ? candidate : def.initial();
    const sig = JSON.stringify(next) ?? '';
    json.set(def.slot, sig);
    if (prev && prev.json.get(def.slot) === sig && def.slot in prev.tree) {
      out[def.slot] = prev.tree[def.slot];
    } else {
      out[def.slot] = def.localize ? def.localize(next, offset) : next;
      changed = true;
    }
  }
  return { tree: changed || !prev ? out : prev.tree, json };
}
