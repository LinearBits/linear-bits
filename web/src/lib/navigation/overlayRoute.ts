/**
 * URL-backed overlays: dialogs and drawers whose open state lives in the query
 * (`?anim=two-sum`, `?scratch=new`, `?game=chess`) so a refresh or a shared
 * link reopens them, and browser Back closes the top one before leaving the page.
 *
 * Opening pushes one history entry carrying a marker; closing that same overlay
 * strips its keys in place and then pops the now-duplicate entry, so Back after
 * a close does not "do nothing". Swaps within an open overlay (another tab,
 * another plate) replace, so Back still closes in one step.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { hasOwn } from '@/lib/runtime/hasOwn';
import {
  currentAppHistoryState,
  currentAppHref,
  pushAppUrl,
  replaceAppUrl,
  subscribeAppUrl,
} from './appRoute';
import {
  GLOBAL_OVERLAY_KEYS,
  OVERLAY_QUERY_KEYS,
  parseSearchString,
  type OverlayKey,
} from './shareQuery';
import { subscribeAppLocation } from './useAppLocation';

export type { OverlayKey } from './shareQuery';

export type OverlayPatch = Partial<Record<OverlayKey, string | null>>;

/**
 * Secondary keys that describe an overlay's inside and go away with it. A
 * room's `quiz` is the City Decoder its Spatial control opened over it.
 */
const OVERLAY_COMPANIONS: Partial<Record<OverlayKey, readonly OverlayKey[]>> = {
  anim: ['animv'],
  memroom: ['plate', 'quiz'],
  game: ['level'],
};

const MARKER = 'linearOverlay';

interface OverlayMarker {
  key: OverlayKey;
  /** The URL the overlay opened over — what Back must land on. */
  base: string;
  /** Outer overlay marker when a companion overlay pushed over an open parent. */
  parent?: OverlayMarker;
}

function companionsCleared(key: OverlayKey): OverlayPatch {
  const patch: OverlayPatch = {};
  for (const companion of OVERLAY_COMPANIONS[key] ?? []) patch[companion] = null;
  return patch;
}

function paramName(part: string): string {
  const eq = part.indexOf('=');
  const raw = eq === -1 ? part : part.slice(0, eq);
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw;
  }
}

function encodeOverlayValue(value: string): string {
  return encodeURIComponent(value).replace(/%3A/gi, ':');
}

function encodeParamName(name: string): string {
  return encodeURIComponent(name);
}

/**
 * Apply `patch` (null/empty removes) to a search string. Every other param
 * keeps its exact bytes, so closing an overlay restores the URL it opened over
 * character for character.
 */
export function searchWithParams(
  search: string,
  patch: Readonly<Record<string, string | null | undefined>>,
): string {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const parts: string[] = [];
  const written = new Set<string>();
  for (const part of raw ? raw.split('&') : []) {
    if (!part) continue;
    const name = paramName(part);
    if (!hasOwn(patch, name)) {
      parts.push(part);
      continue;
    }
    if (written.has(name)) continue;
    written.add(name);
    const value = patch[name];
    if (value) parts.push(`${encodeParamName(name)}=${encodeOverlayValue(value)}`);
  }
  for (const [name, value] of Object.entries(patch)) {
    if (!written.has(name) && value) {
      parts.push(`${encodeParamName(name)}=${encodeOverlayValue(value)}`);
    }
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

export function searchWithOverlay(search: string, patch: OverlayPatch): string {
  return searchWithParams(search, patch);
}

function hrefWithOverlay(patch: OverlayPatch): string {
  return `${location.pathname}${searchWithOverlay(location.search, patch)}${location.hash}`;
}

function splitHref(href: string): { path: string; search: string; hash: string } {
  const hashAt = href.indexOf('#');
  const beforeHash = hashAt === -1 ? href : href.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : href.slice(hashAt);
  const queryAt = beforeHash.indexOf('?');
  const path = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const search = queryAt === -1 ? '' : beforeHash.slice(queryAt);
  return { path, search, hash };
}

/** `href` with every overlay key removed — the page the overlays sit on. */
export function hrefWithoutOverlays(href: string): string {
  const { path, search, hash } = splitHref(href);
  const cleared: OverlayPatch = {};
  for (const key of OVERLAY_QUERY_KEYS) cleared[key] = null;
  return `${path}${searchWithOverlay(search, cleared)}${hash}`;
}

const COMPANION_KEYS = new Set<OverlayKey>(
  Object.values(OVERLAY_COMPANIONS).flatMap((keys) => keys ?? []),
);

/**
 * `href` with the chrome overlays open now (Quick Scratch, a game, Settings)
 * carried onto it, as `writeAppUrl` does for every page hop. A key the target
 * already names wins, with its inside keys.
 */
export function hrefWithGlobalOverlays(href: string): string {
  if (typeof location === 'undefined') return href;
  const { path, search, hash } = splitHref(href);
  const target = parseSearchString(search);
  const current = parseSearchString(location.search);
  const patch: OverlayPatch = {};
  for (const key of GLOBAL_OVERLAY_KEYS) {
    if (COMPANION_KEYS.has(key)) continue;
    // Only carry an overlay's companion keys (e.g. `game` -> `level`) when the
    // overlay itself is actually open — prevents `/learn/plans?company=google&level=mid`
    // from carrying `level=mid` onto unrelated routes.
    if (!current.get(key)) continue;
    const group: OverlayKey[] = [key, ...(OVERLAY_COMPANIONS[key] ?? [])];
    if (group.some((name) => target.has(name))) continue;
    for (const name of group) {
      const value = current.get(name);
      if (value) patch[name] = value;
    }
  }
  return `${path}${searchWithOverlay(search, patch)}${hash}`;
}

export function readOverlayParam(key: OverlayKey): string | null {
  if (typeof location === 'undefined') return null;
  return parseSearchString(location.search).get(key) || null;
}

/** The overlay value in the address bar, re-read on every app URL change. */
export function useOverlayParam(key: OverlayKey): string | null {
  return useSyncExternalStore(
    subscribeAppLocation,
    () => readOverlayParam(key),
    () => null,
  );
}

function overlayMarker(state: unknown): OverlayMarker | null {
  if (!state || typeof state !== 'object') return null;
  const parseRaw = (raw: unknown): OverlayMarker | null => {
    if (!raw || typeof raw !== 'object') return null;
    const { key, base, parent } = raw as { key?: unknown; base?: unknown; parent?: unknown };
    if (typeof key !== 'string' || typeof base !== 'string') return null;
    const parsedParent = parseRaw(parent);
    return parsedParent
      ? { key: key as OverlayKey, base, parent: parsedParent }
      : { key: key as OverlayKey, base };
  };
  return parseRaw((state as Record<string, unknown>)[MARKER]);
}

function stateWithMarker(state: unknown, marker: OverlayMarker | null): unknown {
  if (!marker) return stateWithoutMarker(state);
  return state && typeof state === 'object'
    ? { ...(state as Record<string, unknown>), [MARKER]: marker }
    : { [MARKER]: marker };
}

function stateWithoutMarker(state: unknown): unknown {
  if (!state || typeof state !== 'object' || !hasOwn(state, MARKER)) return state ?? null;
  const rest = { ...(state as Record<string, unknown>) };
  delete rest[MARKER];
  return Object.keys(rest).length > 0 ? rest : null;
}

const OVERLAY_DUP_CHECK_EVENT = 'linearbits:overlay-dup-check';
const OVERLAY_DUP_CONSUME_EVENT = 'linearbits:overlay-dup-consume';
const OVERLAY_CLAIMS_EVENT = 'linearbits:overlay-claims';
const OVERLAY_CLAIMS_QUERY_EVENT = 'linearbits:overlay-claims-query';

function consumePendingDuplicateHref(expected: string): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { expected, matched: false };
  window.dispatchEvent(new CustomEvent(OVERLAY_DUP_CONSUME_EVENT, { detail }));
  return detail.matched;
}

/**
 * Open `key=value` (plus `extra` inside keys). A closed overlay pushes, so Back
 * closes it; an open one is swapped in place.
 */
export function openOverlay(key: OverlayKey, value: string, extra: OverlayPatch = {}): void {
  if (typeof location === 'undefined' || !value) return;
  const next = hrefWithOverlay({ ...companionsCleared(key), ...extra, [key]: value });
  if (next === currentAppHref()) return;
  if (readOverlayParam(key) !== null) {
    replaceAppUrl(next);
    return;
  }
  const baseHref = currentAppHref();
  const currentState = currentAppHistoryState();
  const priorMarker = overlayMarker(currentState);
  const marker: OverlayMarker = priorMarker
    ? { key, base: baseHref, parent: priorMarker }
    : { key, base: baseHref };
  const nextState = stateWithMarker(currentState, marker);
  if (consumePendingDuplicateHref(baseHref)) {
    replaceAppUrl(next, nextState);
    return;
  }
  pushAppUrl(next, nextState);
}

/** Rewrite keys of an open overlay (tab, plate, level) without a history entry. */
export function updateOverlay(patch: OverlayPatch): void {
  if (typeof location === 'undefined') return;
  replaceAppUrl(hrefWithOverlay(patch));
}

/**
 * Pop the entry behind a closed overlay once nothing else has moved: a close
 * that is immediately followed by a navigation (Pin to Canvas, "play the game")
 * keeps that navigation instead of Back-ing it away.
 */
function popDuplicateEntry(expected: string, steps = 1): void {
  if (typeof window === 'undefined') return;
  let active = true;
  let moved = false;
  const onCheck = (event: Event) => {
    const detail = (event as CustomEvent<{ expected: string; matched: boolean }>).detail;
    if (active && detail?.expected === expected) detail.matched = true;
  };
  const onConsume = (event: Event) => {
    const detail = (event as CustomEvent<{ expected: string; matched: boolean }>).detail;
    if (active && detail?.expected === expected) {
      detail.matched = true;
      active = false;
      cleanupPending();
    }
  };
  const markMoved = () => {
    moved = true;
    active = false;
    cleanupPending();
  };
  const cleanupPending = () => {
    window.removeEventListener(OVERLAY_DUP_CHECK_EVENT, onCheck);
    window.removeEventListener(OVERLAY_DUP_CONSUME_EVENT, onConsume);
  };
  window.addEventListener(OVERLAY_DUP_CHECK_EVENT, onCheck);
  window.addEventListener(OVERLAY_DUP_CONSUME_EVENT, onConsume);
  const stopUrl = subscribeAppUrl(markMoved);
  window.addEventListener('popstate', markMoved);
  window.setTimeout(() => {
    const stillActive = active;
    active = false;
    cleanupPending();
    stopUrl();
    window.removeEventListener('popstate', markMoved);
    if (!stillActive || moved || currentAppHref() !== expected) return;
    // The entry behind has the same URL, so the app has nothing to resync:
    // swallow the traversal before page listeners (and their guards) see it.
    const swallow = (event: PopStateEvent) => {
      window.removeEventListener('popstate', swallow, true);
      window.clearTimeout(expiry);
      if (currentAppHref() === expected) event.stopImmediatePropagation();
    };
    const expiry = window.setTimeout(
      () => window.removeEventListener('popstate', swallow, true),
      1000,
    );
    window.addEventListener('popstate', swallow, true);
    if (steps > 1) history.go(-steps);
    else history.back();
  }, 0);
}

/**
 * Close `key` and its inside keys. True when the entry the overlay pushed is
 * now a duplicate of the one behind it: a navigation made in the same tick
 * should replace it rather than push past it.
 */
export function closeOverlay(key: OverlayKey): boolean {
  if (typeof location === 'undefined' || readOverlayParam(key) === null) return false;
  const next = hrefWithOverlay({ [key]: null, ...companionsCleared(key) });
  const currentState = currentAppHistoryState();
  const marker = overlayMarker(currentState);
  if (marker?.key === key && marker.base === next) {
    replaceAppUrl(next, stateWithMarker(currentState, marker.parent ?? null));
    popDuplicateEntry(next, 1);
    return true;
  }
  const companions = new Set<OverlayKey>(OVERLAY_COMPANIONS[key] ?? []);
  if (marker && companions.size > 0) {
    let cursor: OverlayMarker | undefined = marker;
    let steps = 0;
    while (cursor && companions.has(cursor.key)) {
      steps += 1;
      cursor = cursor.parent;
    }
    if (cursor?.key === key && cursor.base === next) {
      replaceAppUrl(next, stateWithMarker(currentState, cursor.parent ?? null));
      popDuplicateEntry(next, steps + 1);
      return true;
    }
  }
  // Deep link, refresh, or the page moved underneath: Back would land somewhere
  // else, so only rewrite this entry and drop any stale overlay marker.
  replaceAppUrl(next, stateWithoutMarker(currentState));
  return false;
}

interface OverlayClaim {
  key: OverlayKey;
  id: string;
  token: object;
}

function emitClaimsChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(OVERLAY_CLAIMS_EVENT));
}

function subscribeClaims(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(OVERLAY_CLAIMS_EVENT, handler);
  return () => {
    window.removeEventListener(OVERLAY_CLAIMS_EVENT, handler);
  };
}

function registerClaim(claim: OverlayClaim): () => void {
  if (typeof window === 'undefined') return () => {};
  const onQuery = (event: Event) => {
    const detail = (event as CustomEvent<{ claims: OverlayClaim[] }>).detail;
    detail?.claims.push(claim);
  };
  window.addEventListener(OVERLAY_CLAIMS_QUERY_EVENT, onQuery);
  emitClaimsChanged();
  return () => {
    window.removeEventListener(OVERLAY_CLAIMS_QUERY_EVENT, onQuery);
    emitClaimsChanged();
  };
}

function claimHolder(key: OverlayKey, id: string): object | null {
  if (typeof window === 'undefined') return null;
  const detail: { claims: OverlayClaim[] } = { claims: [] };
  window.dispatchEvent(new CustomEvent(OVERLAY_CLAIMS_QUERY_EVENT, { detail }));
  for (let index = detail.claims.length - 1; index >= 0; index -= 1) {
    const claim = detail.claims[index]!;
    if (claim.key === key && claim.id === id) return claim.token;
  }
  return null;
}

/**
 * Bind one overlay owner (a replay button, a room chip) to its URL key: true
 * while the URL names `id` and this is the most recently mounted owner of it.
 * The newest owner is the innermost surface — a room's own replay launcher over
 * the masthead behind it — so one URL never opens two dialogs.
 *
 * When `id` changes under an overlay this owner shows, `follow` decides: true
 * (or a predicate true for the new id) moves the URL to it — paging the studio
 * with the room open; otherwise the overlay closes with the id it was for.
 */
export function useOverlayClaim(
  key: OverlayKey,
  id: string | null,
  options?: { follow?: boolean | ((nextId: string) => boolean) },
): boolean {
  const [token] = useState(() => ({}));
  const param = useOverlayParam(key);
  const holder = useSyncExternalStore(
    subscribeClaims,
    () => (id !== null && param === id ? claimHolder(key, id) : null),
    () => null,
  );
  const follow = options?.follow;
  const followRef = useRef(follow);
  followRef.current = follow;
  const lastIdRef = useRef(id);
  const shownIdRef = useRef<string | null>(null);
  const held = holder === token;
  const follows = (nextId: string): boolean =>
    typeof follow === 'function' ? follow(nextId) : follow === true;
  // The render between the id change and the URL catching up keeps the
  // overlay mounted, so paging does not drop and reload the dialog.
  const following =
    id !== null &&
    lastIdRef.current !== id &&
    param !== null &&
    param === shownIdRef.current &&
    follows(id);

  useLayoutEffect(() => {
    const previous = lastIdRef.current;
    lastIdRef.current = id;
    if (previous === null || previous === id) return;
    if (shownIdRef.current !== previous || readOverlayParam(key) !== previous) return;
    const rule = followRef.current;
    const moves = id !== null && (typeof rule === 'function' ? rule(id) : rule === true);
    if (moves) updateOverlay({ ...companionsCleared(key), [key]: id });
    else closeOverlay(key);
  }, [id, key]);

  const shown = held || following;
  useLayoutEffect(() => {
    shownIdRef.current = shown ? id : null;
  }, [id, shown]);

  // Passive, not layout: a subtree Suspense hides keeps its claim.
  useEffect(() => (id === null ? undefined : registerClaim({ key, id, token })), [id, key, token]);

  return shown;
}
