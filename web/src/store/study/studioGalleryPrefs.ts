import { isRecord } from '@/lib/utils/isRecord';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  EMPTY_GALLERY_FACETS,
  GALLERY_DIFFICULTY_FACETS,
  GALLERY_GAME_FACETS,
  GALLERY_KIND_FACETS,
  GALLERY_STATUS_FACETS,
  type GalleryFacets,
} from './studioGalleryFacets';
import { LIBRARY_SORT_KEYS, type LibrarySortDir, type LibrarySortKey } from './studioLibraryRows';

export type GalleryDensity = 'compact' | 'comfortable';
export type GalleryViewMode = 'flat' | 'grouped';

const VIEW_MODE_KEY = 'linear-pad:studio-gallery-view-mode';
const BLIND_MODE_KEY = 'linear-pad:studio-gallery-blind-mode';

export function readGalleryViewMode(): GalleryViewMode {
  try {
    return sessionStore()?.getItem(VIEW_MODE_KEY) === 'grouped' ? 'grouped' : 'flat';
  } catch {
    return 'flat';
  }
}

export function writeGalleryViewMode(mode: GalleryViewMode): void {
  try {
    sessionStore()?.setItem(VIEW_MODE_KEY, mode);
  } catch {
    /* private mode */
  }
}

export function readGalleryBlindMode(): boolean {
  try {
    return sessionStore()?.getItem(BLIND_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeGalleryBlindMode(blind: boolean): void {
  try {
    sessionStore()?.setItem(BLIND_MODE_KEY, blind ? 'true' : 'false');
  } catch {
    /* private mode */
  }
}

const MAX_RECENT = 5;
const MAX_QUERY_LENGTH = 200;

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function readGalleryDensity(): GalleryDensity {
  const raw = sessionStore()?.getItem(STORAGE_KEYS.STUDIO_GALLERY_DENSITY);
  return raw === 'comfortable' ? 'comfortable' : 'compact';
}

export function writeGalleryDensity(density: GalleryDensity): void {
  try {
    sessionStore()?.setItem(STORAGE_KEYS.STUDIO_GALLERY_DENSITY, density);
  } catch {
    /* private mode */
  }
}

export function readGalleryRailCollapsed(): boolean {
  try {
    return sessionStore()?.getItem(STORAGE_KEYS.STUDIO_GALLERY_RAIL_COLLAPSED) === 'true';
  } catch {
    return false;
  }
}

export function writeGalleryRailCollapsed(collapsed: boolean): void {
  try {
    sessionStore()?.setItem(
      STORAGE_KEYS.STUDIO_GALLERY_RAIL_COLLAPSED,
      collapsed ? 'true' : 'false',
    );
  } catch {
    /* private mode */
  }
}

export function readRecentGalleryQueries(): string[] {
  const raw = sessionStore()?.getItem(STORAGE_KEYS.STUDIO_GALLERY_RECENT_QUERIES);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function rememberGalleryQuery(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return readRecentGalleryQueries();
  const next = [trimmed, ...readRecentGalleryQueries().filter((entry) => entry !== trimmed)].slice(
    0,
    MAX_RECENT,
  );
  try {
    sessionStore()?.setItem(STORAGE_KEYS.STUDIO_GALLERY_RECENT_QUERIES, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  return next;
}

export interface LibrarySort {
  key: LibrarySortKey;
  dir: LibrarySortDir;
}

/** Everything a return trip from a problem needs to land where it left. */
export interface LibraryViewState {
  /** The course/topic the view was saved under — see {@link libraryScopeKey}. */
  scope: string | null;
  facets: GalleryFacets;
  sort: LibrarySort;
  page: number;
  query: string;
  /** The row last opened from the table, marked and scrolled to on return. */
  lastOpenedId: string | null;
}

export const DEFAULT_LIBRARY_SORT: LibrarySort = { key: 'default', dir: 'asc' };

export const DEFAULT_LIBRARY_VIEW: LibraryViewState = {
  scope: null,
  facets: EMPTY_GALLERY_FACETS,
  sort: DEFAULT_LIBRARY_SORT,
  page: 0,
  query: '',
  lastOpenedId: null,
};

export function libraryScopeKey(trackId: string | null, categoryId: string | null): string {
  return `${trackId ?? ''}/${categoryId ?? ''}`;
}

/**
 * The view to open with. One saved under another course or topic keeps its
 * filter chips and sort, but not its page, search or place in the list: those
 * belong to the list they were made in.
 */
export function libraryViewForScope(view: LibraryViewState, scope: string): LibraryViewState {
  if (view.scope === scope) return view;
  return { ...view, scope, page: 0, query: '', lastOpenedId: null };
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

const STATUS_VALUES = ['all', ...GALLERY_STATUS_FACETS.map((entry) => entry.id)] as const;
const GAME_VALUES = ['all', ...GALLERY_GAME_FACETS.map((entry) => entry.id)] as const;
const KIND_VALUES = GALLERY_KIND_FACETS.map((entry) => entry.id);

/** Tolerant reader: anything unknown or malformed falls back field by field. */
export function parseLibraryViewState(raw: string | null | undefined): LibraryViewState {
  if (!raw) return DEFAULT_LIBRARY_VIEW;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_LIBRARY_VIEW;
  }
  if (!isRecord(parsed)) return DEFAULT_LIBRARY_VIEW;
  const facets = isRecord(parsed.facets) ? parsed.facets : {};
  const sort = isRecord(parsed.sort) ? parsed.sort : {};
  const company = typeof facets.company === 'string' ? facets.company.trim() : '';
  const pattern = typeof facets.pattern === 'string' ? facets.pattern.trim() : '';
  const sheet = typeof facets.sheet === 'string' ? facets.sheet.trim() : '';
  const listId = typeof facets.listId === 'string' ? facets.listId.trim() : '';
  const tag = typeof facets.tag === 'string' ? facets.tag.trim() : '';
  const access = facets.access === 'free' || facets.access === 'pro' ? facets.access : undefined;
  return {
    scope: typeof parsed.scope === 'string' ? parsed.scope : null,
    facets: {
      status: oneOf(facets.status, STATUS_VALUES, 'all'),
      difficulty: GALLERY_DIFFICULTY_FACETS.find((entry) => entry === facets.difficulty) ?? null,
      saved: facets.saved === true,
      kind: oneOf(facets.kind, KIND_VALUES, EMPTY_GALLERY_FACETS.kind),
      game: oneOf(facets.game, GAME_VALUES, 'all'),
      company: company || null,
      ...(access ? { access } : {}),
      ...(pattern ? { pattern } : {}),
      ...(sheet ? { sheet } : {}),
      ...(listId ? { listId } : {}),
      ...(tag ? { tag } : {}),
    },
    sort: {
      key: oneOf(sort.key, LIBRARY_SORT_KEYS, DEFAULT_LIBRARY_SORT.key),
      dir: sort.dir === 'desc' ? 'desc' : 'asc',
    },
    page:
      typeof parsed.page === 'number' && Number.isInteger(parsed.page) && parsed.page > 0
        ? parsed.page
        : 0,
    query: typeof parsed.query === 'string' ? parsed.query.slice(0, MAX_QUERY_LENGTH) : '',
    lastOpenedId:
      typeof parsed.lastOpenedId === 'string' && parsed.lastOpenedId ? parsed.lastOpenedId : null,
  };
}

export function readLibraryViewState(): LibraryViewState {
  try {
    return parseLibraryViewState(sessionStore()?.getItem(STORAGE_KEYS.STUDIO_LIBRARY_VIEW));
  } catch {
    return DEFAULT_LIBRARY_VIEW;
  }
}

export function writeLibraryViewState(view: LibraryViewState): void {
  try {
    sessionStore()?.setItem(STORAGE_KEYS.STUDIO_LIBRARY_VIEW, JSON.stringify(view));
  } catch {
    /* private mode */
  }
}
