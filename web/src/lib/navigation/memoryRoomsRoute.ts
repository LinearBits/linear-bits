import {
  decodeRoutePart,
  getAppBasePath,
  getHashBody,
  pushAppUrl,
  readCurrentPage,
  replaceAppUrl,
} from './appRoute';
import { isMemoryRoomsPath } from './memoryHubRoute';
import { searchForAppPage } from './shareQuery';
import { canonicalItemId } from '@/lib/content/itemAliases';

/**
 * The slice of the house the pager walks.
 *
 * Defined here rather than beside the page because it is part of the route
 * grammar and `lib/` may not reach up into `shell/`. The predicates that decide
 * whether a DOOR falls in a scope live next to the walk, in
 * `shell/learn/memory-rooms/walkScope.ts`, which imports this type.
 */
export type WalkScope =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'course'; id: string }>
  | Readonly<{ kind: 'topic'; id: string }>
  | Readonly<{ kind: 'difficulty'; id: string }>;

const SCOPED_KINDS = new Set(['course', 'topic', 'difficulty']);

/**
 * Hash segments for a scope — `[]` for the whole house.
 *
 * A PREFIX segment, like `due`: the tail of the grammar (`p/{id}/vs/{other}`)
 * is a destination, and where you are heading should not change shape because
 * of how you are walking.
 */
function walkScopeSegments(scope: WalkScope): readonly string[] {
  if (scope.kind === 'none') return [];
  return ['w', scope.kind, scope.id];
}

/**
 * Read a scope off the head of a parsed hash body, or `null` when the segments
 * do not open with one. An unknown kind reads as no scope rather than as an
 * error: a mangled deep link should still land in the house.
 */
function parseWalkScopeSegments(parts: readonly string[]): WalkScope | null {
  if (parts[0] !== 'w') return null;
  const kind = parts[1];
  const id = parts[2];
  if (!kind || !id || !SCOPED_KINDS.has(kind)) return null;
  return { kind, id } as WalkScope;
}

/** What the Memory Rooms page is showing, parsed from the URL hash. */
export interface MemoryRoomsHashTarget {
  /** Which problem's room is open; absent on the foyer or a chosen walk's start. */
  problemId?: string | undefined;
  /** The second room or solution held beside it, when comparing. */
  compareId?: string | undefined;
  /** `room` compares paintings; `code` compares the two solutions. */
  view: 'room' | 'code';
  /** Walking only the rooms due for recall review — the Leitner queue. */
  due?: boolean | undefined;
  /** Walking one wing, one floor, or one difficulty instead of the house. */
  scope?: WalkScope | undefined;
  /** Which painting hangs on this door — a transient pin, not the saved pick. */
  roomId?: string | undefined;
}

/**
 * A bare visit: no door, no due queue, no scoped walk. The foyer, not a room.
 * `#due` and `#w/{kind}/{id}` are chosen destinations and stay off the foyer.
 */
export function isMemoryRoomsFoyerTarget(target: MemoryRoomsHashTarget): boolean {
  return !target.problemId && !target.due && (!target.scope || target.scope.kind === 'none');
}

/**
 * A page other than `/learn/memory-rooms` that shows one room at its own URL.
 *
 * `/learn/problems/{id}` is that problem's indexable page; for a curated
 * problem it renders the walkable room in place instead of redirecting to
 * `#p/{id}` here (which booted the app a second time and collapsed every
 * problem URL into the Memory House for search engines). While it is mounted
 * it binds itself here: the walk reads its door from that path, and every
 * write the walk makes goes through the host, which keeps a plain room on a
 * problem path and hands anything richer (a comparison, a scoped or due walk)
 * to the Memory House route.
 */
export interface MemoryRoomsUrlHost {
  /** The room the current URL names, or null once the URL is not the host's. */
  read(): MemoryRoomsHashTarget | null;
  write(target: MemoryRoomsHashTarget, opts: { replace: boolean }): void;
}

const MEMORY_ROOMS_HOST_CHECK_EVENT = 'linearbits:memory-rooms-host-check';
const MEMORY_ROOMS_HOST_READ_EVENT = 'linearbits:memory-rooms-host-read';
const MEMORY_ROOMS_HOST_WRITE_EVENT = 'linearbits:memory-rooms-host-write';

type HostCheckDetail = { bound: boolean };
type HostReadDetail = { handled: boolean; target: MemoryRoomsHashTarget | null };
type HostWriteDetail = {
  target: MemoryRoomsHashTarget;
  opts: { replace: boolean };
  handled: boolean;
};

/** Bind the host page; the returned function unbinds it (only if still bound). */
export function bindMemoryRoomsUrlHost(host: MemoryRoomsUrlHost): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCheck = (event: Event) => {
    const detail = (event as CustomEvent<HostCheckDetail>).detail;
    if (detail) detail.bound = true;
  };
  const onRead = (event: Event) => {
    const detail = (event as CustomEvent<HostReadDetail>).detail;
    if (!detail || detail.handled) return;
    detail.handled = true;
    detail.target = host.read();
  };
  const onWrite = (event: Event) => {
    const detail = (event as CustomEvent<HostWriteDetail>).detail;
    if (!detail || detail.handled) return;
    detail.handled = true;
    host.write(detail.target, detail.opts);
  };
  window.addEventListener(MEMORY_ROOMS_HOST_CHECK_EVENT, onCheck);
  window.addEventListener(MEMORY_ROOMS_HOST_READ_EVENT, onRead);
  window.addEventListener(MEMORY_ROOMS_HOST_WRITE_EVENT, onWrite);
  return () => {
    window.removeEventListener(MEMORY_ROOMS_HOST_CHECK_EVENT, onCheck);
    window.removeEventListener(MEMORY_ROOMS_HOST_READ_EVENT, onRead);
    window.removeEventListener(MEMORY_ROOMS_HOST_WRITE_EVENT, onWrite);
  };
}

function hasMemoryRoomsUrlHost(): boolean {
  if (typeof window === 'undefined') return false;
  const detail: HostCheckDetail = { bound: false };
  window.dispatchEvent(new CustomEvent<HostCheckDetail>(MEMORY_ROOMS_HOST_CHECK_EVENT, { detail }));
  return detail.bound;
}

/** True while a non-Memory-Rooms page (e.g. Studio or hosted route) owns the address bar. */
export function memoryRoomsUrlIsHosted(): boolean {
  return (
    hasMemoryRoomsUrlHost() &&
    typeof location !== 'undefined' &&
    !isMemoryRoomsPath(location.pathname)
  );
}

/** The host's target when it is bound and `pathname` is the address bar's. */
function hostTarget(pathname?: string): MemoryRoomsHashTarget | null {
  if (typeof window === 'undefined' || typeof location === 'undefined') return null;
  if (pathname !== undefined && pathname !== location.pathname) return null;
  const detail: HostReadDetail = { handled: false, target: null };
  window.dispatchEvent(new CustomEvent<HostReadDetail>(MEMORY_ROOMS_HOST_READ_EVENT, { detail }));
  return detail.handled ? detail.target : null;
}

function writeViaMemoryRoomsUrlHost(
  target: MemoryRoomsHashTarget,
  opts: { replace: boolean },
): void {
  if (typeof window === 'undefined') return;
  const detail: HostWriteDetail = { target, opts, handled: false };
  window.dispatchEvent(new CustomEvent<HostWriteDetail>(MEMORY_ROOMS_HOST_WRITE_EVENT, { detail }));
}

/** True when `target` is one room and nothing else — the shape a problem path can carry. */
export function isPlainMemoryRoomTarget(target: MemoryRoomsHashTarget): boolean {
  return Boolean(
    target.problemId?.trim() &&
    target.view === 'room' &&
    !target.compareId &&
    !target.due &&
    (!target.scope || target.scope.kind === 'none') &&
    !target.roomId,
  );
}

function memoryRoomsRouteBody(hash: string, pathname?: string): string | null {
  const path = pathname ?? (typeof location !== 'undefined' ? location.pathname : '');
  if (!isMemoryRoomsPath(path)) return null;
  return getHashBody(hash);
}

/** True when the current URL is the Memory Rooms route. */
export function isMemoryRoomsHash(hash: string, pathname?: string): boolean {
  return memoryRoomsRouteBody(hash, pathname) !== null;
}

/**
 * Parse Memory Rooms hash routes on `/learn/memory-rooms`:
 * - `#`                          — the foyer (Memory House landing)
 * - `#p/{id}`                    — that problem's room
 * - `#p/{id}/plate/{room}`       — that problem's room on a specific plate
 * - `#p/{id}/vs/{other}`         — its room beside another room
 * - `#p/{id}/code`               — its solution
 * - `#p/{id}/code/{other}`       — its solution beside another solution
 * - `#due`, `#due/p/{id}`, …     — any of the above, walking only due rooms
 * - `#w/{kind}/{id}/p/{id}`, …   — any of the above, walking one slice
 *
 * The two flags are PREFIX segments and stack in that order (`#due/w/…/p/…`):
 * how you are walking goes in front, where you are heading stays the tail, so
 * the destination grammar never changes shape.
 *
 * A bare hash (no door, no due flag, no scope) is the foyer. Anything
 * unrecognised degrades to that same empty target rather than 404ing: this is
 * a browsing surface, and a mangled deep link should still land somewhere
 * useful. `#due` and `#w/{kind}/{id}` without a door still enter the walk —
 * those are chosen destinations, not a bare visit.
 */
export function parseMemoryRoomsHash(
  hash: string,
  pathname?: string,
): MemoryRoomsHashTarget | null {
  const rest = memoryRoomsRouteBody(hash, pathname);
  if (rest === null) return hostTarget(pathname);
  if (!rest) return { view: 'room' };

  const parts = rest.split('/').map(decodeRoutePart).filter(Boolean);
  const due = parts[0] === 'due' ? { due: true as const } : {};
  const afterDue = parts[0] === 'due' ? parts.slice(1) : parts;
  const parsedScope = parseWalkScopeSegments(afterDue);
  const scope = parsedScope ? { scope: parsedScope } : {};
  // Only step past `w/kind/id` when it actually PARSED as a scope — an
  // unrecognised kind must not eat the three segments that follow it.
  const tail = parsedScope ? afterDue.slice(3) : afterDue;
  const flags = { ...due, ...scope };
  if (tail[0] !== 'p' || !tail[1]) return { ...flags, view: 'room' };

  const problemId = canonicalItemId(tail[1]);
  let afterProblem = tail.slice(2);
  let roomId: string | undefined;
  if (afterProblem[0] === 'plate' && afterProblem[1]) {
    roomId = afterProblem[1];
    afterProblem = afterProblem.slice(2);
  }
  const compareId = afterProblem[1] ? canonicalItemId(afterProblem[1]) : undefined;
  if (afterProblem[0] === 'vs' && compareId) {
    return { ...flags, problemId, ...(roomId ? { roomId } : {}), compareId, view: 'room' };
  }
  if (afterProblem[0] === 'code') {
    return compareId
      ? { ...flags, problemId, ...(roomId ? { roomId } : {}), compareId, view: 'code' }
      : { ...flags, problemId, ...(roomId ? { roomId } : {}), view: 'code' };
  }
  return { ...flags, problemId, ...(roomId ? { roomId } : {}), view: 'room' };
}

/** Hash body for a Memory Rooms target — the inverse of {@link parseMemoryRoomsHash}. */
export function memoryRoomsHashBody(target: MemoryRoomsHashTarget): string {
  const prefix = [
    ...(target.due ? ['due'] : []),
    ...(target.scope ? walkScopeSegments(target.scope) : []),
  ]
    .map((part) => encodeURIComponent(part))
    .join('/');
  const problemId = target.problemId?.trim();
  if (!problemId) return prefix;
  const plateId = target.roomId?.trim();
  const plate = plateId ? `/plate/${encodeURIComponent(plateId)}` : '';
  const head = `${prefix ? `${prefix}/` : ''}p/${encodeURIComponent(problemId)}${plate}`;
  const compareId = target.compareId?.trim();
  if (target.view === 'code') {
    return compareId ? `${head}/code/${encodeURIComponent(compareId)}` : `${head}/code`;
  }
  return compareId ? `${head}/vs/${encodeURIComponent(compareId)}` : head;
}

/**
 * Write the Memory Rooms route without a reload.
 *
 * Replaces by default so walking the house does not stack a history entry per
 * door; pass `{ replace: false }` for a deliberate jump (opening a comparison,
 * arriving from a problem surface) that back should undo.
 */
export function writeMemoryRoomsHash(
  target: MemoryRoomsHashTarget,
  opts?: { replace?: boolean },
): void {
  if (typeof location === 'undefined') return;
  if (!isMemoryRoomsPath(location.pathname)) {
    writeViaMemoryRoomsUrlHost(target, { replace: opts?.replace !== false });
    return;
  }
  const body = memoryRoomsHashBody(target);
  const search = searchForAppPage(location.search, 'learn-memory', readCurrentPage());
  const url = `${getAppBasePath()}/learn/memory/rooms${search}${body ? `#${body}` : ''}`;
  if (opts?.replace === false) pushAppUrl(url);
  else replaceAppUrl(url);
}
