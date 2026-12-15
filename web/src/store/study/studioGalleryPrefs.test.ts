import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { EMPTY_GALLERY_FACETS } from './studioGalleryFacets';
import {
  DEFAULT_LIBRARY_VIEW,
  libraryScopeKey,
  libraryViewForScope,
  parseLibraryViewState,
  readGalleryDensity,
  readGalleryRailCollapsed,
  readLibraryViewState,
  readRecentGalleryQueries,
  rememberGalleryQuery,
  writeGalleryDensity,
  writeGalleryRailCollapsed,
  writeLibraryViewState,
} from './studioGalleryPrefs';

afterEach(() => {
  sessionStorage.removeItem(STORAGE_KEYS.STUDIO_GALLERY_DENSITY);
  sessionStorage.removeItem(STORAGE_KEYS.STUDIO_GALLERY_RAIL_COLLAPSED);
  sessionStorage.removeItem(STORAGE_KEYS.STUDIO_GALLERY_RECENT_QUERIES);
  sessionStorage.removeItem(STORAGE_KEYS.STUDIO_LIBRARY_VIEW);
});

describe('library view state', () => {
  it('round-trips the table view for this tab', () => {
    expect(readLibraryViewState()).toEqual(DEFAULT_LIBRARY_VIEW);
    const view = {
      scope: 'data-structures/arrays',
      facets: { ...EMPTY_GALLERY_FACETS, status: 'solved' as const, game: 'playing' as const },
      sort: { key: 'game' as const, dir: 'desc' as const },
      page: 3,
      query: 'heap',
      lastOpenedId: 'heap-operations',
    };
    writeLibraryViewState(view);
    expect(readLibraryViewState()).toEqual(view);
    const todoView = { ...view, facets: { ...view.facets, status: 'todo' as const } };
    writeLibraryViewState(todoView);
    expect(readLibraryViewState()).toEqual(todoView);
  });

  it('keeps what it can from a stale or hand-edited entry', () => {
    const parsed = parseLibraryViewState(
      JSON.stringify({
        facets: {
          status: 'mastered',
          difficulty: 'Brutal',
          saved: 'yes',
          kind: 'reading',
          game: 'cleared',
          company: '  google ',
        },
        sort: { key: 'popularity', dir: 'desc' },
        page: -2,
        query: 42,
        lastOpenedId: '',
      }),
    );
    expect(parsed).toEqual({
      scope: null,
      facets: {
        status: 'all',
        difficulty: null,
        saved: false,
        kind: 'reading',
        game: 'cleared',
        company: 'google',
      },
      sort: { key: 'default', dir: 'desc' },
      page: 0,
      query: '',
      lastOpenedId: null,
    });
    expect(parseLibraryViewState('{not json')).toEqual(DEFAULT_LIBRARY_VIEW);
    expect(parseLibraryViewState('[1,2]')).toEqual(DEFAULT_LIBRARY_VIEW);
    expect(parseLibraryViewState(null)).toEqual(DEFAULT_LIBRARY_VIEW);
  });

  it('keeps the page, search and place only in the scope they were saved under', () => {
    const scope = libraryScopeKey('data-structures', null);
    expect(scope).toBe('data-structures/');
    expect(libraryScopeKey(null, null)).toBe('/');
    const saved = {
      ...DEFAULT_LIBRARY_VIEW,
      scope,
      facets: { ...EMPTY_GALLERY_FACETS, difficulty: 'Hard' as const },
      page: 4,
      query: 'heap',
      lastOpenedId: 'heap-operations',
    };
    expect(libraryViewForScope(saved, scope)).toBe(saved);
    expect(libraryViewForScope(saved, '/')).toEqual({
      ...saved,
      scope: '/',
      page: 0,
      query: '',
      lastOpenedId: null,
    });
  });
});

describe('studioGalleryPrefs', () => {
  it('defaults to compact and remembers a comfortable toggle', () => {
    expect(readGalleryDensity()).toBe('compact');
    writeGalleryDensity('comfortable');
    expect(readGalleryDensity()).toBe('comfortable');
  });

  it('keeps the five newest distinct queries', () => {
    rememberGalleryQuery('arrays');
    rememberGalleryQuery('trees');
    rememberGalleryQuery('arrays');
    expect(readRecentGalleryQueries()).toEqual(['arrays', 'trees']);
    rememberGalleryQuery('a');
    rememberGalleryQuery('b');
    rememberGalleryQuery('c');
    rememberGalleryQuery('d');
    expect(readRecentGalleryQueries()).toEqual(['d', 'c', 'b', 'a', 'arrays']);
  });

  it('defaults rail collapsed to false and round-trips persistence', () => {
    expect(readGalleryRailCollapsed()).toBe(false);
    writeGalleryRailCollapsed(true);
    expect(readGalleryRailCollapsed()).toBe(true);
    writeGalleryRailCollapsed(false);
    expect(readGalleryRailCollapsed()).toBe(false);
  });
});
