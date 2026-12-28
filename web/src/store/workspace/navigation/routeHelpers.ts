import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  browseBreadcrumbForItem,
  getCategoriesForTrack,
  getTrackById,
  type TrackId,
} from '@/content/browse';
import { getLiveCatalog, getLiveCatalogSource } from '@/content/catalogStore';
import {
  catalogAccessVerdict,
  catalogLockVerdict,
  isHardPlanWall,
  type CatalogAccessVerdict,
  type CatalogLockVerdict,
  type CatalogLockViewer,
} from '@/content/catalogLock';
import type { CanvasMode } from '@/core/types';
import {
  pagePath,
  parsePageFromPathname,
  pathnameRest,
  replaceAppUrl,
} from '@/lib/navigation/appRoute';
import { getGamesUrl } from '@/lib/appUrls';
import { confirmPendingRecordingNavigation } from '@/lib/navigation/pendingRecordingGuard';
import {
  readShareFromUrl,
  resolveShareItemId,
  writeShareToUrl,
  type ShareState,
} from '@/store/navigation/shareState';
import type { Profile } from '@linearbits/shared';
import type { PlanId } from '@linearbits/shared/api/types';
import type { AppRoute, HubPage } from '../workspace';

/**
 * Problem opens closer together than this are one burst. Holding ←/→ in the
 * studio opens a neighbour on every key repeat (re-issuing the pending one
 * until its transition commits); warming every item on the way past would
 * start one body request per item skipped.
 */
export const OPEN_BURST_MS = 300;

const PORTABLE_SHARE_KEYS = [
  'theme',
  'palette',
  'themePreset',
  'dir',
] as const satisfies readonly (keyof ShareState)[];

/** False when the learner kept the recording, so callers can undo what they painted. */
export function guardPendingRecordingNavigation<Args extends unknown[]>(
  navigate: (...args: Args) => unknown,
): (...args: Args) => boolean {
  return (...args) => {
    if (!confirmPendingRecordingNavigation()) return false;
    navigate(...args);
    return true;
  };
}

export function sameWorkspaceLocation(previous: string, current: string): boolean {
  try {
    const left = new URL(previous);
    const right = new URL(current);
    return left.pathname === right.pathname && left.search === right.search;
  } catch {
    return previous === current;
  }
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function redirectLegacySplitAppPath(): boolean {
  if (typeof location === 'undefined') return false;
  const parts = pathnameRest(location.pathname).split('/');
  const segment = parts[0] ?? '';
  if (segment !== 'games' && segment !== 'puzzle') return false;
  const hash = location.hash || '';
  const pathRoom = segment === 'games' && parts[1] === 'room' && parts[2] ? parts[2] : undefined;
  const hashRoom = segment === 'games' ? /^#room\/([^/?#]+)/.exec(hash)?.[1] : undefined;
  const target = getGamesUrl(hashRoom ? safeDecode(hashRoom) : null);
  if (!target) {
    const nextHash = pathRoom && !hash ? `#room/${pathRoom}` : hash;
    replaceAppUrl(`${pagePath('dojo')}${location.search || ''}${nextHash}`);
    return false;
  }
  // `/games` is the arcade's own route: only the retired `/puzzle` app and the
  // old `/games#room/<code>` bookmarks need a hop.
  if (segment === 'games' && !hashRoom) return false;
  location.replace(target);
  return true;
}

/**
 * Legacy `/vim#level/{id}` (standalone Vim Dojo app) → nested
 * `/learn/dojo#g/vim/{id}`. Bare `/dojo` is handled generically by
 * `redirectLegacyLearnPath` (LEGACY_LEARN_PATHS); Vim needs its hash body
 * remapped from its own `#level/{id}` scheme to the dojo hub's `#g/vim/{id}`.
 *
 * @internal Exported for tests.
 */
export function redirectLegacyVimPathname(): boolean {
  if (typeof location === 'undefined' || typeof history === 'undefined') return false;
  if ((pathnameRest(location.pathname).split('/')[0] ?? '') !== 'vim') return false;
  const hash = location.hash || '';
  const levelMatch = hash.match(/^#level\/(.+)$/);
  const canonicalHash = levelMatch ? `#g/vim/${levelMatch[1]}` : '#g/vim';
  replaceAppUrl(`${pagePath('dojo')}${location.search || ''}${canonicalHash}`);
  return true;
}

export { redirectLegacyMemoryPathname } from './redirectLegacyMemory';

/**
 * @internal Exported for tests.
 */
export function runLegacyAppRedirects(_profile: Profile | null): boolean {
  return redirectLegacySplitAppPath();
}

export function cleanRouteParam(value: string | undefined): string | undefined {
  const clean = typeof value === 'string' ? value.trim() : '';
  return clean || undefined;
}

export function portableShareState(): ShareState {
  const current = readShareFromUrl();
  if (!current) return {};
  const next: ShareState = {};
  for (const key of PORTABLE_SHARE_KEYS) {
    const value = current[key];
    if (value !== undefined) (next as Record<string, unknown>)[key] = value;
  }
  return next;
}

export function writeProblemWorkspaceUrl(
  itemId: string,
  mode: CanvasMode,
  stage?: string,
  replace = false,
): void {
  const drill = readShareFromUrl()?.drill;
  writeShareToUrl(
    {
      ...portableShareState(),
      item: itemId,
      mode,
      focus: 'problem',
      ...(stage ? { tab: stage } : {}),
      ...(drill && !stage ? { drill } : {}),
    },
    { replace, clearGalleryProblemHash: true },
  );
}

export function writeBrowseWorkspaceUrl(
  trackId: TrackId | null = null,
  categoryId: string | null = null,
  opts?: { replace?: boolean },
): void {
  const reRoot = !trackId && !categoryId;
  writeShareToUrl(
    {
      ...portableShareState(),
      page: 'gallery',
      ...(trackId ? { trackId } : {}),
      ...(categoryId ? { categoryId } : {}),
    },
    {
      replace: opts?.replace ?? false,
      page: 'workspace',
      ...(reRoot ? { clearGalleryProblemHash: true } : {}),
    },
  );
}

export function validBrowseSelection(
  trackId: unknown,
  categoryId: unknown,
): { trackId: TrackId | null; categoryId: string | null } {
  const track = typeof trackId === 'string' ? trackId.trim() : '';
  const validTrackId = track ? (getTrackById(track)?.id ?? null) : null;
  const category = typeof categoryId === 'string' ? categoryId.trim() : '';
  if (!validTrackId || !category) return { trackId: validTrackId, categoryId: null };
  return {
    trackId: validTrackId,
    categoryId: getCategoriesForTrack(validTrackId).some((item) => item.id === category)
      ? category
      : null,
  };
}

export function shareRouteApplies(pathname: string): boolean {
  const page = parsePageFromPathname(pathname);
  if (page) return page === 'workspace' || page === 'interview';
  return !pathnameRest(pathname);
}

export function isCanvasFocus(shared: ShareState | null): boolean {
  return shared?.focus === 'canvas';
}

export function resolveRouteFromLocation(shared: ShareState | null): AppRoute {
  if (typeof location === 'undefined') return 'home';
  if (parsePageFromPathname(location.pathname) === 'interview') return 'interview';
  if (shareRouteApplies(location.pathname)) {
    if (isCanvasFocus(shared)) return 'workspace';
    if (resolveShareItemId(shared)) return 'workspace';
    if (shared?.trackId && getTrackById(shared.trackId as TrackId)) return 'workspace';
  }
  const page = parsePageFromPathname(location.pathname);
  if (page) return page;
  return pathnameRest(location.pathname) ? 'not-found' : 'home';
}

export function initialCanvasVariant(shared: ShareState | null): 'plain' | 'interview' {
  if (typeof location !== 'undefined' && parsePageFromPathname(location.pathname) === 'interview') {
    return 'interview';
  }
  if (!isCanvasFocus(shared)) return 'plain';
  return 'interview';
}

export function resolveBackToBrowseTarget(
  activeItemId: string,
  activeTrackId: TrackId | null,
  activeCategoryId: string | null,
  returnScope?: { trackId: TrackId | null; categoryId: string | null } | null,
  runtime: AppRuntime = currentAppRuntime(),
): { trackId: TrackId | null; categoryId: string | null } {
  if (returnScope) return validBrowseSelection(returnScope.trackId, returnScope.categoryId);
  const activeBrowse = validBrowseSelection(activeTrackId, activeCategoryId);
  if (activeBrowse.trackId) return activeBrowse;

  const crumb = browseBreadcrumbForItem(activeItemId, getLiveCatalog(runtime), runtime);
  if (crumb.category?.id) {
    return {
      trackId: crumb.track?.id ? (crumb.track.id as TrackId) : null,
      categoryId: crumb.category.id,
    };
  }
  if (crumb.track?.id) {
    return { trackId: crumb.track.id as TrackId, categoryId: null };
  }
  return { trackId: null, categoryId: null };
}

export function hubPageForItemKind(kind: string | undefined): HubPage {
  if (kind === 'reading') return 'lesson';
  if (kind === 'quiz') return 'quiz';
  return 'problem';
}

export function resolveActiveHubPage(input: {
  hubPage: HubPage;
  problemFocused: boolean;
  itemKind?: string | undefined;
}): HubPage {
  if (input.problemFocused) return hubPageForItemKind(input.itemKind);
  return input.hubPage;
}

export function initialHubPage(
  route: AppRoute,
  problemFocused: boolean,
  itemId: string,
  shared?: ShareState | null,
  runtime: AppRuntime = currentAppRuntime(),
): HubPage {
  if (problemFocused) {
    const item = getLiveCatalog(runtime).getItem(itemId);
    return hubPageForItemKind(item?.kind);
  }
  const page = shared?.page;
  if (page === 'dashboard' || page === 'gallery' || page === 'plans') return page;
  if (route === 'learn') return 'dashboard';
  if (route === 'plans') return 'plans';
  return 'gallery';
}

export function catalogItemLockVerdict(
  itemId: string,
  viewer: CatalogLockViewer,
  runtime: AppRuntime = currentAppRuntime(),
): CatalogLockVerdict {
  return catalogLockVerdict(getLiveCatalog(runtime), itemId, viewer, getLiveCatalogSource(runtime));
}

export function catalogItemAccessVerdict(
  itemId: string,
  viewer: CatalogLockViewer,
  runtime: AppRuntime = currentAppRuntime(),
): CatalogAccessVerdict {
  return catalogAccessVerdict(
    getLiveCatalog(runtime),
    itemId,
    viewer,
    getLiveCatalogSource(runtime),
  );
}

export { isHardPlanWall };

export function isCatalogItemLocked(
  itemId: string,
  viewerPlan: PlanId = 'free',
  isAnonymous = true,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return catalogItemLockVerdict(itemId, { plan: viewerPlan, isAnonymous }, runtime).locked;
}
