/**
 * Shareable URL state (#86/#92). Workspace selection is encoded as readable query
 * params on `/learn/studio?item=...&tab=...`.
 */
import {
  buildAppUrl,
  getHashBody,
  parsePageFromPathname,
  pushAppUrl,
  replaceAppUrl,
  type AppPage,
} from '@/lib/navigation/appRoute';
import {
  parseSearchString,
  SHARE_QUERY_KEYS,
  shareRewriteKeeps,
} from '@/lib/navigation/shareQuery';
import { DEFAULT_THEME, DEFAULT_THEME_PRESET } from '@/styles/themes/themePresets';
import { PLUGIN_MANIFEST_NUMBERS } from '@/lib/_generated/catalogBoot';
import { resolvePanelKind } from '@/core/panelAliases';
import { getLiveCatalog, getLiveCatalogSource, isLiveCatalogReady } from '@/content/catalogStore';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { canonicalItemId } from '@/lib/content/itemAliases';

type ShareHubPage = 'dashboard' | 'gallery' | 'plans' | 'problem' | 'lesson' | 'quiz';
type ShareCoachTab = 'notes';
type ShareRunFeature = 'type' | 'puzzle';

export interface ShareState {
  item?: string;
  /** Problem number from the manifest, e.g. "1.6". */
  id?: string;
  /** Selected sample input id for the active problem. */
  input?: string;
  /** Selected animation variant id when a problem owns more than one (omitted = its default). */
  animation?: string;
  mode?: string;
  /** `canvas` = standalone freeform canvas; `problem` (or omitted) = problem-focused workspace. */
  focus?: 'problem' | 'canvas';
  /** Hub page when browsing (not problem-focused). */
  page?: ShareHubPage;
  /** Studio spine tab when a problem is focused. */
  tab?: string;
  /** Optional Run workspace; `type` opens guided Type-along, `puzzle` the assemble drills. */
  drill?: ShareRunFeature;
  /** Coach panel section when a problem is focused. */
  coach?: ShareCoachTab;
  theme?: string;
  palette?: string;
  themePreset?: string;
  dir?: string;
  /** Realtime room code — auto-join on load when present. */
  room?: string;
  /** Hint for session kind when joining via invite link. */
  sessionKind?: 'interview' | 'collab';
  /** Standalone canvas layout variant — `interview` restores the interview board on load. */
  variant?: 'interview';
  /** Public interview guest-invite token — resolves the room without a code. */
  guestToken?: string;
  /** Track id — filters the Library table when opening workspace from the landing page. */
  trackId?: string;
  /** Category id — filters the Library table to one topic within a track. */
  categoryId?: string;
}

const HUB_PAGE_IDS = new Set<ShareHubPage>([
  'dashboard',
  'gallery',
  'plans',
  'problem',
  'lesson',
  'quiz',
]);
const COACH_TAB_IDS = new Set<ShareCoachTab>(['notes']);
const RUN_FEATURE_IDS = new Set<ShareRunFeature>(['type', 'puzzle']);

/** Query keys owned by share state (`track`/`category` map to their `*Id` fields). */

function cleanText(value: string | undefined): string | undefined {
  // Not `value?.trim()`: normalization also takes decoded JSON, and a value
  // that is not text must read as absent rather than throw during app boot.
  const text = typeof value === 'string' ? value.trim() : undefined;
  return text || undefined;
}

function cleanUpper(value: string | undefined): string | undefined {
  return cleanText(value)?.toUpperCase();
}

/** Unsigned `?state=` exports must not inject invite capabilities. */
export function stripUnsignedCapabilities(state: ShareState): ShareState {
  if (!state.guestToken) return state;
  const { guestToken: _guestToken, ...rest } = state;
  return rest;
}

function cleanHubPage(value: string | undefined): ShareHubPage | undefined {
  const page = cleanText(value) as ShareHubPage | undefined;
  return page && HUB_PAGE_IDS.has(page) ? page : undefined;
}

function cleanCoachTab(value: string | undefined): ShareCoachTab | undefined {
  const coach = cleanText(value) as ShareCoachTab | undefined;
  return coach && COACH_TAB_IDS.has(coach) ? coach : undefined;
}

function cleanStudioTab(value: string | undefined): string | undefined {
  const tab = cleanText(value);
  if (!tab) return undefined;
  // Legacy Structure/Recall/Practice tabs → current studio stages via panel aliases.
  return resolvePanelKind(tab) || tab;
}

function cleanRunFeature(value: string | undefined): ShareRunFeature | undefined {
  const drill = cleanText(value) as ShareRunFeature | undefined;
  return drill && RUN_FEATURE_IDS.has(drill) ? drill : undefined;
}

/**
 * Trim and validate every share field, dropping values the app cannot route.
 *
 * Item ids pass through unchanged: the imported-canonical migration kept every
 * item id and moved only plugin ids. The identity redirect table that used to
 * sit here was a plain object, so `?item=constructor` resolved to the inherited
 * `Object` function and crashed the workspace navigation render.
 */
export function normalizeShareState(s: ShareState): ShareState {
  const item = cleanText(s.item);
  const id = cleanText(s.id);
  const input = cleanText(s.input);
  const animation = cleanText(s.animation);
  const mode = cleanText(s.mode);
  const page = cleanHubPage(s.page);
  const tab = cleanStudioTab(s.tab);
  const drill = cleanRunFeature(s.drill);
  const coach = cleanCoachTab(s.coach);
  const theme = cleanText(s.theme);
  const palette = cleanText(s.palette);
  const themePreset = cleanText(s.themePreset);
  const dir = cleanText(s.dir);
  const room = cleanUpper(s.room);
  const guestToken = cleanText(s.guestToken);
  const trackId = cleanText(s.trackId);
  const categoryId = cleanText(s.categoryId);
  return {
    ...(item ? { item } : {}),
    ...(id ? { id } : {}),
    ...(input ? { input } : {}),
    ...(animation ? { animation } : {}),
    ...(mode ? { mode } : {}),
    ...(page ? { page } : {}),
    ...(tab ? { tab } : {}),
    ...(drill ? { drill } : {}),
    ...(coach ? { coach } : {}),
    ...(s.focus === 'problem' || s.focus === 'canvas' ? { focus: s.focus } : {}),
    ...(theme ? { theme } : {}),
    ...(palette ? { palette } : {}),
    ...(themePreset ? { themePreset } : {}),
    ...(dir ? { dir } : {}),
    ...(room ? { room } : {}),
    ...(s.sessionKind === 'interview' || s.sessionKind === 'collab'
      ? { sessionKind: s.sessionKind }
      : {}),
    ...(s.variant === 'interview' ? { variant: s.variant } : {}),
    ...(guestToken ? { guestToken } : {}),
    ...(trackId ? { trackId } : {}),
    ...(categoryId ? { categoryId } : {}),
  };
}

/** Same id normalization as core/pluginMetaLookup. */
function normalizePluginId(id: string): string {
  return id.trim().toLowerCase();
}

function hasPluginSummary(id: string): boolean {
  return hasOwn(PLUGIN_MANIFEST_NUMBERS, normalizePluginId(id));
}

function pluginNumberFor(id: string): string | undefined {
  const key = normalizePluginId(id);
  return hasOwn(PLUGIN_MANIFEST_NUMBERS, key)
    ? (PLUGIN_MANIFEST_NUMBERS[key] ?? undefined)
    : undefined;
}

function hasAuthoritativeCatalog(runtime: AppRuntime = currentAppRuntime()): boolean {
  return (
    isLiveCatalogReady(runtime) &&
    getLiveCatalogSource(runtime) === 'api' &&
    getLiveCatalog(runtime).items.length > 0
  );
}

const itemIdByNumber = new Map<string, string>(
  Object.entries(PLUGIN_MANIFEST_NUMBERS).flatMap(([id, number]) =>
    number ? [[number, id] as const] : [],
  ),
);

/** Resolve the catalog item id from share state (`item` slug or manifest `id` number). */
export function resolveShareItemId(
  shared: ShareState | null | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): string | undefined {
  if (!shared) return undefined;
  const normalized = normalizeShareState(shared);
  const authoritative = hasAuthoritativeCatalog(runtime);
  if (normalized.item) {
    const item = canonicalItemId(normalized.item);
    if (authoritative) {
      return getLiveCatalog(runtime).getItem(item) ? item : undefined;
    }
    if (hasPluginSummary(item)) return item;
    // The bundled fallback deliberately contains the public problem subset and
    // omits published lessons/quizzes; rejecting against it would erase valid
    // deep links before the populated API catalog lands.
    if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item)) {
      // Boot path before catalog install — keep accepting plausible slugs.
      return item;
    }
  }
  if (normalized.id) {
    const pluginId = itemIdByNumber.get(normalized.id);
    const itemId = pluginId && canonicalItemId(pluginId);
    if (itemId && (!authoritative || getLiveCatalog(runtime).getItem(itemId))) return itemId;
  }
  return undefined;
}

/**
 * True when the authoritative API catalog has been installed and has never
 * heard of this id — a `?item=` that named nothing.
 *
 * {@link resolveShareItemId} deliberately takes a slug on shape alone before
 * an authoritative catalog is installed, so a cold deep-link does not lose the
 * race. That leniency expires only after the API catalog lands: the populated
 * static fallback is intentionally partial and cannot prove that a lesson or
 * quiz id is unknown. An empty API catalog is also not evidence of absence.
 */
export function isUnknownCatalogItem(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  if (!itemId.trim()) return true;
  if (!hasAuthoritativeCatalog(runtime)) return false;
  return !resolveShareItemId({ item: itemId }, runtime);
}

function getHashParam(hash: string, key: string): string | null {
  if (!hash) return null;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const prefix = `${key}=`;
  for (const part of raw.split('&')) {
    if (part.startsWith(prefix)) return part.slice(prefix.length);
  }
  return null;
}

function shareQueryKeyToStateKey(key: (typeof SHARE_QUERY_KEYS)[number]): keyof ShareState {
  if (key === 'track') return 'trackId';
  if (key === 'category') return 'categoryId';
  return key;
}

/** Drop query keys that match boot defaults so bookmarks stay short. */
function shouldOmitShareQueryParam(
  key: (typeof SHARE_QUERY_KEYS)[number],
  value: string,
  state: ShareState,
): boolean {
  if (key === 'tab' && value === 'overview') return true;
  if (key === 'coach' && value === 'notes') return true;
  if (key === 'theme' && value === DEFAULT_THEME) return true;
  if (key === 'palette' && value === 'default') return true;
  if (key === 'themePreset' && value === DEFAULT_THEME_PRESET) return true;
  if (key === 'dir' && value === 'LR') return true;
  if (key === 'id' && state.item) return true;
  if (key === 'mode' && value === 'learn' && (state.item || state.trackId)) return true;
  if (key === 'focus' && value === 'problem' && (state.item || state.trackId)) return true;
  return false;
}

/** Build query params from share state (omits defaults for shorter bookmarks). */
function shareStateToSearchParams(s: ShareState): URLSearchParams {
  const normalized = normalizeShareState(s);
  const params = new URLSearchParams();
  for (const key of SHARE_QUERY_KEYS) {
    // Never rewrite guest tokens into the query string — invite links carry them
    // in the hash fragment, and portable navigations must not persist them.
    if (key === 'guestToken') continue;
    const stateKey = shareQueryKeyToStateKey(key);
    const value = normalized[stateKey];
    if (typeof value !== 'string' || !value) continue;
    if (shouldOmitShareQueryParam(key, value, normalized)) continue;
    params.set(key, value);
  }
  return params;
}

export function shareStateToSearchString(s: ShareState): string {
  const params = shareStateToSearchParams(s);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Parse share state from query params; null when no known share keys are present. */
export function shareStateFromSearchParams(search: string): ShareState | null {
  const params = parseSearchString(search);
  let hasShareKey = false;
  const raw: ShareState = {};
  for (const key of SHARE_QUERY_KEYS) {
    const value = params.get(key);
    if (!value) continue;
    hasShareKey = true;
    const stateKey = shareQueryKeyToStateKey(key);
    (raw as Record<string, string>)[stateKey] = value;
  }
  if (!hasShareKey) return null;
  return normalizeShareState(raw);
}

function preservedSearchParams(
  search: string,
  samePage: boolean,
  page: string,
  galleryOpen: boolean,
): URLSearchParams {
  const params = parseSearchString(search);
  const kept = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (shareRewriteKeeps(key, samePage, page, galleryOpen)) {
      kept.set(key, value);
    }
  }
  return kept;
}

function mergeShareIntoSearch(
  search: string,
  s: ShareState,
  samePage: boolean,
  page: string,
): string {
  const galleryOpen = !s.item && !s.id && s.focus !== 'canvas' && s.mode !== 'visualize';
  const merged = preservedSearchParams(search, samePage, page, galleryOpen);
  for (const [key, value] of shareStateToSearchParams(s).entries()) {
    merged.set(key, value);
  }
  const qs = merged.toString();
  return qs ? `?${qs}` : '';
}

function guestTokenFromHash(hash: string): string | undefined {
  const raw = getHashParam(hash, 'guestToken');
  if (!raw) return undefined;
  try {
    return cleanText(decodeURIComponent(raw));
  } catch {
    return cleanText(raw);
  }
}

export function readShareFromUrl(): ShareState | null {
  if (typeof location === 'undefined') return null;
  const hashToken = guestTokenFromHash(location.hash);
  const fromSearch = shareStateFromSearchParams(location.search);
  if (fromSearch) {
    return hashToken && !fromSearch.guestToken
      ? { ...fromSearch, guestToken: hashToken }
      : fromSearch;
  }
  // Invite links may carry only `#guestToken=` alongside query room/sessionKind.
  return hashToken ? { guestToken: hashToken } : null;
}

export function buildShareUrl(
  s: ShareState,
  page: 'workspace' | 'interview' = 'workspace',
): string {
  const origin = typeof location === 'undefined' ? '' : location.origin;
  return `${origin}${buildAppUrl(page, '', shareStateToSearchString(s))}`;
}

/**
 * Build a standalone workspace entry URL for opening in a new tab.
 * - canvas: pass no itemId and no trackId → standalone freeform canvas
 * - problem: pass itemId (+ optional mode, defaults to 'learn')
 * - track browse: pass trackId and optional categoryId (no itemId) → filtered Library table
 */
export function buildWorkspaceEntryUrl(input: {
  theme?: string;
  palette?: string;
  themePreset?: string;
  dir?: string;
  itemId?: string;
  mode?: string;
  trackId?: string;
  categoryId?: string;
}): string {
  const { theme, palette, themePreset, dir, itemId, mode, trackId, categoryId } = input;
  const cleanTheme = cleanText(theme);
  const cleanPalette = cleanText(palette);
  const cleanThemePreset = cleanText(themePreset);
  const cleanDir = cleanText(dir);
  const base: ShareState = {
    ...(cleanTheme ? { theme: cleanTheme } : {}),
    ...(cleanPalette ? { palette: cleanPalette } : {}),
    ...(cleanThemePreset ? { themePreset: cleanThemePreset } : {}),
    ...(cleanDir ? { dir: cleanDir } : {}),
  };
  const cleanItemId = cleanText(itemId);
  const cleanTrackId = cleanText(trackId);
  const cleanCategoryId = cleanText(categoryId);
  if (cleanItemId) {
    const id = pluginNumberFor(cleanItemId);
    return buildShareUrl({
      ...base,
      item: cleanItemId,
      ...(id ? { id } : {}),
      mode: cleanText(mode) ?? 'learn',
      focus: 'problem',
    });
  }
  if (cleanTrackId) {
    return buildShareUrl({
      ...base,
      trackId: cleanTrackId,
      ...(cleanCategoryId ? { categoryId: cleanCategoryId } : {}),
      focus: 'problem',
    });
  }
  return buildShareUrl({ ...base, mode: 'visualize', focus: 'canvas' });
}

/** Invite link for a live collab/interview room (includes workspace context + room code). */
export function buildInviteUrl(
  s: ShareState,
  room: string,
  page: 'workspace' | 'interview' = 'workspace',
): string {
  const roomCode = cleanUpper(room);
  const base = buildShareUrl(
    {
      ...s,
      ...(roomCode ? { room: roomCode } : {}),
      focus: s.focus ?? 'canvas',
      mode: s.mode ?? 'visualize',
    },
    page,
  );
  return base;
}

/** Guest-invite link for a durable interview: carries the room + public token + interview variant. */
export function buildInterviewInviteUrl(s: ShareState, room: string, guestToken?: string): string {
  const token = cleanText(guestToken);
  // Put the token in the hash so portable query rewrites never persist it.
  // The candidate lands on the standalone /interview page — the board without
  // the learner sidebar and tab strip — not the studio workspace. Older
  // /learn/studio invite links keep working through StudioRoute.
  const base = buildInviteUrl(
    {
      ...s,
      sessionKind: 'interview',
      variant: 'interview',
    },
    room,
    'interview',
  );
  if (!token) return base;
  const fragment = `guestToken=${encodeURIComponent(token)}`;
  return base.includes('#') ? `${base}&${fragment}` : `${base}#${fragment}`;
}

export function readRoomFromUrl(): string | null {
  if (typeof location === 'undefined') return null;
  const fromSearch = cleanUpper(parseSearchString(location.search).get('room') ?? undefined);
  if (fromSearch) return fromSearch;
  const fromHash = getHashParam(location.hash, 'room');
  if (fromHash) return cleanUpper(fromHash) ?? null;
  const share = readShareFromUrl();
  return cleanUpper(share?.room) ?? null;
}

export function readGuestTokenFromUrl(): string | null {
  if (typeof location !== 'undefined') {
    const fromHash = guestTokenFromHash(location.hash);
    if (fromHash) return fromHash;
  }
  const share = readShareFromUrl();
  return share?.guestToken?.trim() || null;
}

/** Strip a live invite token from the address bar after the first successful read. */
export function consumeGuestTokenFromUrl(): string | null {
  const token = readGuestTokenFromUrl();
  if (!token || typeof history === 'undefined' || typeof location === 'undefined') return token;
  const hashBody = getHashBody(location.hash)
    .split('&')
    .filter((part) => part && !part.startsWith('guestToken='))
    .join('&');
  // Legacy invites carry the token in the query: strip that copy too, or it
  // stays in the address bar and the next URL sync promotes it back into the hash.
  const params = parseSearchString(location.search);
  params.delete('guestToken');
  const query = params.toString();
  replaceAppUrl(`${location.pathname}${query ? `?${query}` : ''}${hashBody ? `#${hashBody}` : ''}`);
  return token;
}

/**
 * Keep the URL in sync with workspace state (refresh restores the same view).
 * Defaults to replace for in-place sync (theme/input). Pass `{ replace: false }`
 * for navigations (open problem, enter canvas) so they stack in browser history.
 * Pass `{ clearGuestTokenHash: true }` when leaving a session so invite tokens
 * are not left in the address bar (hash tokens are preserved on ordinary writes
 * so the guest gate can still read them during join).
 * Pass `{ clearGalleryProblemHash: true }` when leaving a room or returning to
 * the library so a leftover `#p/{id}` peek does not reopen the last topic.
 */
export function writeShareToUrl(
  s: ShareState,
  opts?: {
    replace?: boolean;
    clearGuestTokenHash?: boolean;
    clearGalleryProblemHash?: boolean;
    page?: AppPage;
  },
): void {
  if (typeof location === 'undefined') return;
  // Legacy invites put the token in the query; promote to hash before the rewrite
  // drops it from search params so the guest gate can still read it.
  const queryToken = shareStateFromSearchParams(location.search)?.guestToken;
  let hashBody = getHashBody(location.hash);
  if (opts?.clearGalleryProblemHash) {
    hashBody = hashBody
      .split('&')
      .filter((part) => part && !part.startsWith('p/'))
      .join('&');
  }
  if (opts?.clearGuestTokenHash) {
    hashBody = hashBody
      .split('&')
      .filter((part) => part && !part.startsWith('guestToken='))
      .join('&');
  } else if (queryToken && !guestTokenFromHash(`#${hashBody}`)) {
    const frag = `guestToken=${encodeURIComponent(queryToken)}`;
    hashBody = hashBody ? `${hashBody}&${frag}` : frag;
  }
  // A navigation (`replace: false` — open problem, enter canvas) always lands on the
  // studio. An in-place sync must stay on the page it is syncing: hardcoding
  // 'workspace' here meant the theme/palette/dir sync that runs on mount rewrote
  // /learn and /learn/plans to /learn/studio, so the canonical dashboard and plans
  // URLs never survived a load and a refresh showed a different screen than the URL.
  const navigating = opts?.replace === false;
  const current = parsePageFromPathname(location.pathname);
  // In-place syncs stay on the page they are syncing (see comment above);
  // `interview` additionally hosts live-session room writes that must not
  // relocate the standalone canvas onto the studio path.
  // An explicit `page` is a relocation that happens to replace rather than push
  // — the guest bounce off /learn lands on the Library, and without this the
  // in-place rule below pinned it to /learn, leaving the address bar on the
  // dashboard path while the gallery painted (and re-running the bounce on
  // every refresh).
  const page =
    opts?.page ??
    (!navigating && (current === 'learn' || current === 'plans' || current === 'interview')
      ? current
      : 'workspace');
  const search = mergeShareIntoSearch(location.search, s, page === current, page);
  const next = buildAppUrl(page, hashBody, search);
  if (navigating) pushAppUrl(next);
  else replaceAppUrl(next);
}
